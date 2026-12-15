; The scopes config.toml names in `not_in`: inside a string or a comment, Zed does not close a
; quote that is typed.

[
  (string_literal)
  (c_string_literal)
] @string

[
  (comment)
  (doc_comment)
] @comment
