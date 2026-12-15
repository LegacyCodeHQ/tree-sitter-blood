# Blood for Zed

Language support for [Blood](https://github.com/anomalyco/blood) powered by the
Tree-sitter grammar in [`tree-sitter-blood/`](../../tree-sitter-blood).

The extension provides file detection, syntax highlighting, bracket matching,
automatic indentation, and a symbol outline for `.blood` files.

## Language server

The extension starts `blood-language-server` from your PATH when it is
installed there. Otherwise it downloads the server for your platform from this
repository's latest GitHub release, pre-releases included, and reuses it until
a newer release appears.

## Development

In Zed's Extensions view, choose **Install Dev Extension** and select this
directory. Zed fetches the grammar from the commit pinned in `extension.toml`,
so that commit must be pushed to GitHub.

`languages/blood/highlights.scm` is generated from
`tree-sitter-blood/queries/highlights.scm`. After changing the grammar's highlights, run:

```sh
bun run sync-highlights
```

`bun run test` checks that the highlights are in sync, that every query compiles
against the grammar, and that the pinned commit has the same node types as the
current grammar. After changing the grammar, update the pin to a pushed commit
that includes the change.
