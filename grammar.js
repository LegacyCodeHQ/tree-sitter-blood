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
    source_file: _ => blank(),

    // Blood has line comments only; `///` starts a doc comment. `///` also
    // matches `//.*`, so the doc comment needs the higher lexical precedence.
    comment: _ => token(seq("//", /.*/)),

    doc_comment: _ => token(prec(1, seq("///", /.*/))),
  },
});
