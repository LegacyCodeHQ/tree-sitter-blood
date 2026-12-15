//! Starts the Blood language server for Zed.

use zed_extension_api::{self as zed, LanguageServerId, Result, Worktree};

struct BloodExtension;

impl zed::Extension for BloodExtension {
    fn new() -> Self {
        BloodExtension
    }

    fn language_server_command(&mut self, _id: &LanguageServerId, worktree: &Worktree) -> Result<zed::Command> {
        // Until releases ship the server, it must be on PATH.
        let command = worktree.which("blood-language-server").ok_or_else(|| {
            "blood-language-server is not on PATH. Install it from the tree-sitter-blood repository with \
             `cargo install --path language-server`."
                .to_string()
        })?;
        Ok(zed::Command { command, args: vec![], env: worktree.shell_env() })
    }
}

zed::register_extension!(BloodExtension);
