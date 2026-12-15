# Agent Instructions

The Tree-sitter grammar lives in `grammar/`; run its commands from there.

## Before adding syntax

- Do not guess. Add syntax only when the Blood compiler or its published
  language reference confirms it. Marketing pages are not a reference.
- The target is `anomalyco/blood`. Other languages share the name, including
  `jkindrix/blood`; do not use their grammars or examples.
- Record the Blood version or commit the grammar targets in `grammar/README.md`.

## Adding syntax

1. Write the smallest example and check it with the Blood compiler.
2. Add it to `grammar/test/corpus/` with the expected tree, and see the test fail.
3. Make the smallest change to `grammar/grammar.js` that passes.
4. Run `bun run generate` and `bun run test`.
5. Commit the grammar, tests, and generated files in `grammar/src/` together, one
   syntax feature per commit, using Conventional Commits.

Resolve ambiguities with narrow precedence or conflicts. Add an external scanner
only when the grammar DSL cannot express a rule.

## When Blood is released

1. Find the lexer, parser, and any grammar document in the compiler source.
2. Replace the placeholder `_text` rule and `grammar/test/corpus/placeholder.txt`.
3. Compare results with the real parser over Blood's own source files.
4. Add `grammar/queries/highlights.scm` once node names settle.
5. Remove `"private": true` from `grammar/package.json` and `publish = false`
   from `grammar/Cargo.toml` when the grammar is ready to publish.
