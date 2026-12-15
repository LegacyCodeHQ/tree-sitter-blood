# Blood Language Support for Zed

Language support for [Blood](https://github.com/anomalyco/blood) powered by the
Tree-sitter grammar in [`grammar/`](../../grammar).

The extension provides file detection, syntax highlighting, bracket matching,
automatic indentation, and a symbol outline for `.blood` files.

## File icon

The extension includes the **Zed (Default) with Blood** icon theme: Zed's
default icons plus the Blood drop for `.blood` files. Zed only shows icons from
the selected icon theme, so choose it with **icon theme selector: toggle**.

`icon_themes/blood.json` copies the default theme's suffix list from Zed's
source; `bun run sync-icon-theme` regenerates it for the Zed commit pinned in
`scripts/sync-icon-theme.ts`.

## Development

In Zed's Extensions view, choose **Install Dev Extension** and select this
directory. Zed fetches the grammar from the commit pinned in `extension.toml`,
so that commit must be pushed to GitHub.

`languages/blood/highlights.scm` is generated from
`grammar/queries/highlights.scm`. After changing the grammar's highlights, run:

```sh
bun run sync-highlights
```

`bun run test` checks that the highlights are in sync, that every query compiles
against the grammar, and that the pinned commit has the same node types as the
current grammar. After changing the grammar, update the pin to a pushed commit
that includes the change.
