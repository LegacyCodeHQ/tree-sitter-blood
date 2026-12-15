# Blood Language Server

A language server for [Blood](https://github.com/anomalyco/blood), built on the
Tree-sitter grammar in [`tree-sitter-blood/`](../tree-sitter-blood).

It indexes every `.blood` file in the workspace and supports:

- Go to definition: functions, types, constants, services and layers across
  files; methods such as `Teddy.from_strs`; enum variants; service operations;
  and local variables, parameters and pattern bindings.
- Hover: a function's signature, a type or constant's declaration, a local's or
  field's type, and the `///` doc comment above the declaration.
- Find references: every use of a name that resolves to the same declaration,
  across the workspace for top-level names and within scope for locals.
- Document highlight: the uses of the name under the cursor in the current
  file, with its declaration marked as a write.
- Completion of names: locals in scope, then every top-level function, type,
  constant, service and layer in the workspace, with signatures and types.
- Completion after a `.`: the fields and methods of a local's declared type,
  following fields through chains such as `vm.heap.`; an enum's variants; a
  service's operations; and a namespace's declarations. Library types such as
  `Vec` are not in the workspace, so they get no suggestions.

Blood has no imports, so names resolve across all files in the workspace.
Members of a local value, such as `vm.heap.objs`, resolve through the declared
types of the local and each field; library types such as `Vec` are not in the
workspace and do not resolve.

## Releases

This is a preview, versioned `0.0.x`. Pushing a tag such as
`blood-language-server/v0.0.1`, matching the version in `Cargo.toml`, builds the
server for macOS, Linux and Windows and publishes the archives as a GitHub
pre-release named `blood-language-server-<target>.tar.gz` (`.zip` on Windows).

## Development

```sh
cargo build -p blood-language-server
cargo test -p blood-language-server
```

`cargo test -p blood-language-server -- --ignored --nocapture` indexes the
sources `bun run coverage` downloads into `tree-sitter-blood/.sources` and reports how
many plain calls resolve.
