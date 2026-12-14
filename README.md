# Tree-sitter Blood

A [Tree-sitter](https://tree-sitter.github.io/tree-sitter/) grammar for the
[Blood programming language](https://github.com/anomalyco/blood).

> **Placeholder.** Blood's compiler and language docs are not public yet. The
> grammar accepts any text and recognizes no Blood syntax. It is not published.

## Development

Requires [Bun](https://bun.sh/), Node.js, and a C compiler.

```sh
bun install
bun run generate
bun run test
```

The Rust and Go bindings are tested with `cargo test` and `go test ./...`.
See [AGENTS.md](AGENTS.md) before changing the grammar.

## License

Licensed under the [Apache License, Version 2.0](LICENSE).
