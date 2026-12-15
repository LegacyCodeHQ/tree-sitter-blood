# Blood for VS Code

Language support for [Blood](https://blood-lang.org/) in VS Code.

For `.blood` files, the extension provides:

- go-to-definition, find references, highlighting a symbol's uses, hover and
  completion, through `blood-language-server`
- bracket matching, comment toggling and a file icon

Syntax colors will come from the language server's semantic tokens, since VS
Code does not use Tree-sitter grammars.

## Language server

The extension starts `blood-language-server` from the `blood.server.path`
setting, or else from your PATH. Install it with:

```sh
cargo install blood-language-server
```

## Development

```sh
bun run build   # bundle src/extension.ts into dist/extension.js
bun run test    # type-check and test the manifest
bun run package # build blood-<version>.vsix
```

`bun run package` builds `blood-<version>.vsix` in this folder. Install it from
VS Code's Extensions view: **…** → **Install from VSIX…**.
