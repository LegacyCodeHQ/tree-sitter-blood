//! Starts the Blood language server for Zed.
//!
//! The server comes from the user's PATH when it is installed there, which keeps local
//! development simple. Otherwise the extension downloads the release tagged
//! `blood-language-server/v<SERVER_VERSION>`, built by
//! .github/workflows/blood-language-server-release.yml, and keeps it for later starts.
//! `bun run sync-server-version` keeps SERVER_VERSION equal to the server's Cargo.toml version.

use std::fs;

use zed_extension_api::{
    self as zed, Architecture, DownloadedFileType, LanguageServerId,
    LanguageServerInstallationStatus, Os, Result, Worktree,
};

const SERVER: &str = "blood-language-server";
const REPOSITORY: &str = "LegacyCodeHQ/tree-sitter-blood";
/// The server release to download. Set by `bun run sync-server-version`.
const SERVER_VERSION: &str = "0.0.2";

#[derive(Default)]
struct BloodExtension {
    /// The downloaded server, once found or installed this session.
    downloaded: Option<String>,
}

/// The release archive's target name for this platform, as the release workflow builds it.
fn target(os: Os, architecture: Architecture) -> Result<&'static str> {
    Ok(match (os, architecture) {
        (Os::Mac, Architecture::Aarch64) => "aarch64-apple-darwin",
        (Os::Mac, Architecture::X8664) => "x86_64-apple-darwin",
        (Os::Linux, Architecture::X8664) => "x86_64-unknown-linux-gnu",
        (Os::Linux, Architecture::Aarch64) => "aarch64-unknown-linux-gnu",
        (Os::Windows, Architecture::X8664) => "x86_64-pc-windows-msvc",
        _ => return Err(format!("{SERVER} has no release for this platform; install it on PATH")),
    })
}

impl BloodExtension {
    fn downloaded_server(&mut self, id: &LanguageServerId) -> Result<String> {
        if let Some(path) = &self.downloaded {
            if fs::metadata(path).is_ok_and(|m| m.is_file()) {
                return Ok(path.clone());
            }
        }

        let (os, architecture) = zed::current_platform();
        // Named after the version, without the tag's slash, which would nest folders.
        let directory = format!("{SERVER}-v{SERVER_VERSION}");
        let binary = match os {
            Os::Windows => format!("{directory}/{SERVER}.exe"),
            _ => format!("{directory}/{SERVER}"),
        };
        if fs::metadata(&binary).is_ok_and(|m| m.is_file()) {
            self.downloaded = Some(binary.clone());
            return Ok(binary);
        }

        zed::set_language_server_installation_status(id, &LanguageServerInstallationStatus::CheckingForUpdate);
        let release = match zed::github_release_by_tag_name(REPOSITORY, &format!("{SERVER}/v{SERVER_VERSION}")) {
            Ok(release) => release,
            // Offline: keep using a server downloaded earlier, if there is one.
            Err(error) => return self.earlier_download().ok_or(error),
        };

        let target = target(os, architecture)?;
        let (extension, file_type) = match os {
            Os::Windows => ("zip", DownloadedFileType::Zip),
            _ => ("tar.gz", DownloadedFileType::GzipTar),
        };
        let asset_name = format!("{SERVER}-{target}.{extension}");
        let asset = release
            .assets
            .iter()
            .find(|asset| asset.name == asset_name)
            .ok_or_else(|| format!("release {} has no {asset_name}", release.version))?;

        zed::set_language_server_installation_status(id, &LanguageServerInstallationStatus::Downloading);
        zed::download_file(&asset.download_url, &directory, file_type)
            .map_err(|error| format!("downloading {asset_name} failed: {error}"))?;
        zed::make_file_executable(&binary)?;
        // Remove servers from other releases.
        for entry in fs::read_dir(".").into_iter().flatten().flatten() {
            let name = entry.file_name().to_string_lossy().to_string();
            if name.starts_with(SERVER) && name != directory {
                fs::remove_dir_all(entry.path()).ok();
            }
        }
        zed::set_language_server_installation_status(id, &LanguageServerInstallationStatus::None);
        self.downloaded = Some(binary.clone());
        Ok(binary)
    }

    /// A server left by an earlier download, for when the release check fails.
    fn earlier_download(&self) -> Option<String> {
        let entry = fs::read_dir(".").ok()?.flatten().find(|e| {
            e.file_name().to_string_lossy().starts_with(SERVER) && e.path().is_dir()
        })?;
        let directory = entry.file_name().to_string_lossy().to_string();
        [format!("{directory}/{SERVER}"), format!("{directory}/{SERVER}.exe")]
            .into_iter()
            .find(|path| fs::metadata(path).is_ok_and(|m| m.is_file()))
    }
}

impl zed::Extension for BloodExtension {
    fn new() -> Self {
        BloodExtension::default()
    }

    fn language_server_command(&mut self, id: &LanguageServerId, worktree: &Worktree) -> Result<zed::Command> {
        let command = match worktree.which(SERVER) {
            Some(path) => path,
            None => self.downloaded_server(id)?,
        };
        Ok(zed::Command { command, args: vec![], env: worktree.shell_env() })
    }
}

zed::register_extension!(BloodExtension);
