/**
 * @file Tree-sitter grammar for Blood
 * @author Ragunath Jawahar <ragunath@legacycode.com>
 * @license Apache-2.0
 */

/// <reference types="tree-sitter-cli/dsl" />
// @ts-check

export default grammar({
  name: "blood",

  extras: $ => [/\s/, $.comment, $.doc_comment],

  rules: {
    source_file: $ => optional($.namespace_declaration),

    // Files in one namespace share a scope; Blood has no imports. Package
    // manifests have no namespace line.
    namespace_declaration: $ => seq(
      "namespace",
      field("name", choice($.identifier, $.scoped_identifier)),
      ";",
    ),

    // `regex.ucd`: the left side holds the outer names.
    scoped_identifier: $ => seq(
      field("scope", choice($.identifier, $.scoped_identifier)),
      ".",
      field("name", $.identifier),
    ),

    identifier: _ => /[A-Za-z_][A-Za-z0-9_]*/,

    // Blood has line comments only; `///` starts a doc comment. `///` also
    // matches `//.*`, so the doc comment needs the higher lexical precedence.
    comment: _ => token(seq("//", /.*/)),

    doc_comment: _ => token(prec(1, seq("///", /.*/))),
  },
});
