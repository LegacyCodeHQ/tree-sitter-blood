# Blood Language Tooling

Editor tooling for the [Blood programming language](https://github.com/anomalyco/blood).

> **Work in progress.** Blood's compiler and language docs are not public yet.

## Projects

- [`tree-sitter-blood/`](tree-sitter-blood): the Tree-sitter grammar and its queries.
- [`extensions/zed/blood/`](extensions/zed/blood): the Zed extension for Blood.
- [`extensions/zed/blood-icon-theme/`](extensions/zed/blood-icon-theme): a Zed
  icon theme with the Blood file icon.
- [`extensions/vscode/`](extensions/vscode): the VS Code extension for Blood.
- [`blood-language-server/`](blood-language-server): the language server.

## Development

Requires [Bun](https://bun.sh/), Node.js, and a C compiler.

```sh
bun install
```

Each project's README describes its own commands. See [AGENTS.md](AGENTS.md)
before changing the grammar.

## License

Licensed under the [Apache License, Version 2.0](LICENSE).
