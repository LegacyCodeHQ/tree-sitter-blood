/**
 * @file Tree-sitter grammar for Blood
 * @author Ragunath Jawahar <ragunath@legacycode.com>
 * @license Apache-2.0
 */

/// <reference types="tree-sitter-cli/dsl" />
// @ts-check

// Placeholder: accepts any text and exposes no Blood syntax. Replace `_text`
// with real rules once the Blood compiler and language docs are published.
export default grammar({
  name: "blood",

  rules: {
    source_file: $ => repeat($._text),

    _text: _ => /\S+/,
  },
});
