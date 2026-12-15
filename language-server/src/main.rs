//! A language server for Blood, built on the Tree-sitter grammar.

mod analysis;

use std::error::Error;
use std::path::PathBuf;
use std::str::FromStr;

use lsp_server::{Connection, Message, Notification, Request, Response};
use lsp_types::notification::{DidChangeTextDocument, DidCloseTextDocument, DidOpenTextDocument, Notification as _};
use lsp_types::request::{GotoDefinition, Request as _};
use lsp_types::{
    GotoDefinitionParams, GotoDefinitionResponse, InitializeParams, Location, OneOf, Position, Range, ServerCapabilities,
    TextDocumentSyncCapability, TextDocumentSyncKind, Uri,
};

use analysis::Workspace;

fn main() -> Result<(), Box<dyn Error + Sync + Send>> {
    let (connection, io_threads) = Connection::stdio();
    serve(connection)?;
    io_threads.join()?;
    Ok(())
}

pub fn capabilities() -> ServerCapabilities {
    ServerCapabilities {
        text_document_sync: Some(TextDocumentSyncCapability::Kind(TextDocumentSyncKind::FULL)),
        definition_provider: Some(OneOf::Left(true)),
        ..ServerCapabilities::default()
    }
}

/// Runs the server on `connection` until the client asks it to shut down.
pub fn serve(connection: Connection) -> Result<(), Box<dyn Error + Sync + Send>> {
    let capabilities = serde_json::to_value(capabilities())?;
    let params: InitializeParams = serde_json::from_value(connection.initialize(capabilities)?)?;

    let mut workspace = Workspace::new();
    for root in workspace_roots(&params) {
        workspace.load_dir(&root);
    }

    for message in &connection.receiver {
        match message {
            Message::Request(request) => {
                if connection.handle_shutdown(&request)? {
                    return Ok(());
                }
                let response = handle_request(&workspace, request);
                connection.sender.send(Message::Response(response))?;
            }
            Message::Notification(notification) => handle_notification(&mut workspace, notification),
            Message::Response(_) => {}
        }
    }
    Ok(())
}

fn workspace_roots(params: &InitializeParams) -> Vec<PathBuf> {
    let mut roots: Vec<PathBuf> = params
        .workspace_folders
        .iter()
        .flatten()
        .filter_map(|folder| path_of(&folder.uri))
        .collect();
    #[allow(deprecated)]
    if roots.is_empty() {
        roots.extend(params.root_uri.as_ref().and_then(path_of));
    }
    roots
}

fn path_of(uri: &Uri) -> Option<PathBuf> {
    url::Url::parse(uri.as_str()).ok()?.to_file_path().ok()
}

fn uri_of(path: &std::path::Path) -> Option<Uri> {
    Uri::from_str(url::Url::from_file_path(path).ok()?.as_str()).ok()
}

fn handle_request(workspace: &Workspace, request: Request) -> Response {
    match request.method.as_str() {
        GotoDefinition::METHOD => {
            let result = serde_json::from_value::<GotoDefinitionParams>(request.params)
                .ok()
                .and_then(|params| definition(workspace, params));
            Response::new_ok(request.id, result)
        }
        _ => Response::new_err(request.id, lsp_server::ErrorCode::MethodNotFound as i32, format!("unsupported request {}", request.method)),
    }
}

fn definition(workspace: &Workspace, params: GotoDefinitionParams) -> Option<GotoDefinitionResponse> {
    let position = params.text_document_position_params;
    let path = path_of(&position.text_document.uri)?;
    let document = workspace.document(&path)?;
    let offset = document.offset(position.position.line, position.position.character);
    let locations: Vec<Location> = workspace
        .definition(&path, offset)
        .into_iter()
        .filter_map(|target| {
            let document = workspace.document(&target.path)?;
            let (start_line, start_char) = document.position(target.start);
            let (end_line, end_char) = document.position(target.end);
            Some(Location::new(
                uri_of(&target.path)?,
                Range::new(Position::new(start_line, start_char), Position::new(end_line, end_char)),
            ))
        })
        .collect();
    (!locations.is_empty()).then_some(GotoDefinitionResponse::Array(locations))
}

fn handle_notification(workspace: &mut Workspace, notification: Notification) {
    match notification.method.as_str() {
        DidOpenTextDocument::METHOD => {
            if let Ok(params) = serde_json::from_value::<lsp_types::DidOpenTextDocumentParams>(notification.params) {
                if let Some(path) = path_of(&params.text_document.uri) {
                    workspace.set(path, params.text_document.text);
                }
            }
        }
        DidChangeTextDocument::METHOD => {
            if let Ok(params) = serde_json::from_value::<lsp_types::DidChangeTextDocumentParams>(notification.params) {
                // Full sync: the last change holds the whole text.
                if let (Some(path), Some(change)) = (path_of(&params.text_document.uri), params.content_changes.into_iter().last()) {
                    workspace.set(path, change.text);
                }
            }
        }
        DidCloseTextDocument::METHOD => {
            if let Ok(params) = serde_json::from_value::<lsp_types::DidCloseTextDocumentParams>(notification.params) {
                // Unsaved edits are dropped; the file on disk is the source again.
                if let Some(path) = path_of(&params.text_document.uri) {
                    if let Ok(text) = std::fs::read_to_string(&path) {
                        workspace.set(path, text);
                    }
                }
            }
        }
        _ => {}
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn request(id: i32, method: &str, params: serde_json::Value) -> Message {
        Message::Request(Request::new(id.into(), method.to_string(), params))
    }

    fn notify(method: &str, params: serde_json::Value) -> Message {
        Message::Notification(Notification::new(method.to_string(), params))
    }

    /// Drives the server in memory: initialize, open two files, ask for a definition, shut down.
    #[test]
    fn answers_definition_requests_over_the_protocol() {
        let (server, client) = Connection::memory();
        let thread = std::thread::spawn(move || serve(server).unwrap());

        client.sender.send(request(1, "initialize", json!({ "capabilities": {} }))).unwrap();
        let Message::Response(init) = client.receiver.recv().unwrap() else { panic!("expected a response") };
        assert_eq!(init.response_result.unwrap()["capabilities"]["definitionProvider"], json!(true));
        client.sender.send(notify("initialized", json!({}))).unwrap();

        let native = "file:///work/native.blood";
        let main = "file:///work/main.blood";
        client.sender.send(notify("textDocument/didOpen", json!({ "textDocument": {
            "uri": native, "languageId": "blood", "version": 1,
            "text": "namespace thorn;\nfn ok(rc: i32) needs { Sys } fails { Problem } {}\n" } }))).unwrap();
        client.sender.send(notify("textDocument/didOpen", json!({ "textDocument": {
            "uri": main, "languageId": "blood", "version": 1,
            "text": "namespace thorn;\nfn main() {\n    ok(fd)?\n}\n" } }))).unwrap();

        client.sender.send(request(2, "textDocument/definition", json!({
            "textDocument": { "uri": main }, "position": { "line": 2, "character": 5 } }))).unwrap();
        let Message::Response(found) = client.receiver.recv().unwrap() else { panic!("expected a response") };
        assert_eq!(found.response_result.unwrap(), json!([{ "uri": native,
            "range": { "start": { "line": 1, "character": 3 }, "end": { "line": 1, "character": 5 } } }]));

        client.sender.send(request(3, "shutdown", json!(null))).unwrap();
        client.receiver.recv().unwrap();
        client.sender.send(notify("exit", json!(null))).unwrap();
        thread.join().unwrap();
    }
}
