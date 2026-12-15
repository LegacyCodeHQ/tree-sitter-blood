# Blood for Zed

Language support for [Blood](https://github.com/anomalyco/blood) powered by the
Tree-sitter grammar in [`tree-sitter-blood/`](../../tree-sitter-blood).

For `.blood` files, the extension provides:

- syntax highlighting, bracket matching, indentation and a symbol outline
- go-to-definition, find references, highlighting a symbol's uses, hover and
  completion, through `blood-language-server`
- a file icon, through two icon themes

## Language server

The extension starts `blood-language-server` from your PATH when it is
installed there. Otherwise it downloads the server for your platform from the
GitHub release tagged `blood-language-server/v<version>`, where the version is
`SERVER_VERSION` in `src/lib.rs`, and reuses it afterwards. `bun run
sync-server-version` sets that version from `blood-language-server/Cargo.toml`,
and `bun run test` fails when the two differ.

## File icon

The extension adds two icon themes, **Zed (Default) with Blood** and **Zed
(Default) with Blood Light**, which show the Blood drop for `.blood` files.
Choose one with **icon theme selector: toggle**.

Zed only shows icons from the selected icon theme, so `icon_themes/blood.json`
copies the default theme's suffix list from Zed's source and adds `blood`; Zed
takes the icons for the other files from its default theme. Zed draws
icon-theme images in their own colors, so each variant uses the muted icon gray
of Zed's One themes. Run `bun run sync-icon-theme` to regenerate the themes for
the pinned Zed commit.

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
