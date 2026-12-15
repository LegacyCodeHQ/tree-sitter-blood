// Starts blood-language-server for Blood files.
//
// The server comes from the `blood.server.path` setting, or else from PATH. Downloading or
// bundling it, as the Zed extension does, is a later step.

import { workspace, type ExtensionContext } from "vscode";
import { LanguageClient, type LanguageClientOptions, type ServerOptions } from "vscode-languageclient/node";

let client: LanguageClient | undefined;

export async function activate(context: ExtensionContext): Promise<void> {
  const configured = workspace.getConfiguration("blood").get<string>("server.path");
  const command = configured || "blood-language-server";
  const serverOptions: ServerOptions = { command };
  const clientOptions: LanguageClientOptions = {
    documentSelector: [{ language: "blood" }],
  };
  client = new LanguageClient("blood", "Blood Language Server", serverOptions, clientOptions);
  context.subscriptions.push(client);
  await client.start();
}

export async function deactivate(): Promise<void> {
  await client?.stop();
}
