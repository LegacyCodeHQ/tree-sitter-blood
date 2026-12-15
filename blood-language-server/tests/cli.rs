//! Runs the built binary the way people do from a terminal.

use std::process::{Command, Stdio};

fn run(args: &[&str]) -> std::process::Output {
    Command::new(env!("CARGO_BIN_EXE_blood-language-server"))
        .args(args)
        .stdin(Stdio::null())
        .output()
        .unwrap()
}

#[test]
fn version_prints_the_name_and_version() {
    for flag in ["--version", "-V"] {
        let output = run(&[flag]);
        assert!(output.status.success(), "{flag} failed");
        assert_eq!(String::from_utf8(output.stdout).unwrap(), format!("blood-language-server {}\n", env!("CARGO_PKG_VERSION")));
    }
}

#[test]
fn help_says_editors_start_the_server() {
    for flag in ["--help", "-h"] {
        let output = run(&[flag]);
        assert!(output.status.success(), "{flag} failed");
        let text = String::from_utf8(output.stdout).unwrap();
        assert!(text.contains("--version"), "{text}");
        assert!(text.contains("standard input"), "{text}");
    }
}
