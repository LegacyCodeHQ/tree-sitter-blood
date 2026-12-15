// Starts blood-language-server for Blood files.
//
// The server comes from the `blood.server.path` setting, else from PATH, else from the GitHub
// release this extension pins, downloaded once into the extension's storage.

import { ProgressLocation, window, workspace, type ExtensionContext } from "vscode";
import { LanguageClient, type LanguageClientOptions, type ServerOptions } from "vscode-languageclient/node";
import { findOnPath, installServer, releaseUrl, SERVER_VERSION, target } from "./server";

let client: LanguageClient | undefined;

async function serverCommand(context: ExtensionContext): Promise<string> {
  const configured = workspace.getConfiguration("blood").get<string>("server.path");
  if (configured) return configured;
  const onPath = findOnPath(process.env.PATH, process.platform);
  if (onPath) return onPath;

  const platform = target(process.platform, process.arch);
  if (!platform) {
    throw new Error(`blood-language-server has no release for ${process.platform}-${process.arch}; `
      + "install it with `cargo install blood-language-server` or set blood.server.path");
  }
  return window.withProgress(
    { location: ProgressLocation.Notification, title: `Downloading blood-language-server ${SERVER_VERSION}` },
    () => installServer(context.globalStorageUri.fsPath, SERVER_VERSION, releaseUrl(SERVER_VERSION, platform), process.platform),
  );
}

export async function activate(context: ExtensionContext): Promise<void> {
  let command: string;
  try {
    command = await serverCommand(context);
  } catch (error) {
    window.showErrorMessage(`Blood: ${error instanceof Error ? error.message : error}`);
    return;
  }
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
