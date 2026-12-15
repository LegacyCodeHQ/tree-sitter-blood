; Later patterns take precedence, so general patterns come first and specific
; ones after them.

; Names

(identifier) @variable

((identifier) @constant
  (#match? @constant "^[A-Z][A-Z0-9_]*$"))

; Punctuation

[
  "("
  ")"
  "["
  "]"
  "{"
  "}"
] @punctuation.bracket

[
  ","
  ";"
  ":"
  "."
] @punctuation.delimiter

; Operators

[
  "+"
  "-"
  "*"
  "/"
  "%"
  "&"
  "|"
  "^"
  "~"
  "!"
  "<<"
  ">>"
  "=="
  "!="
  "<"
  ">"
  "<="
  ">="
  "&&"
  "||"
  "??"
  "="
  "+="
  "-="
  "|="
  "^="
  ".."
  "?"
  "->"
  "=>"
] @operator

; Keywords

[
  "namespace"
  "struct"
  "enum"
  "service"
  "layer"
  "const"
  "let"
  "needs"
  "fails"
  "requires"
  "provide"
  "defer"
  "scope"
  "fork"
] @keyword

"fn" @keyword.function

[
  "copy"
  "extern"
  "shareable"
  "view"
  "move"
  "mut"
] @keyword.modifier

(visibility_modifier) @keyword.modifier
(parameter_mode) @keyword.modifier

[
  "if"
  "else"
  "match"
] @keyword.conditional

[
  "while"
  "for"
  "in"
  "loop"
  "break"
] @keyword.repeat

(continue_expression) @keyword.repeat

"return" @keyword.return

[
  "try"
  "catch"
  "fail"
] @keyword.exception

[
  "test"
  "assert"
] @keyword.debug

"is" @keyword.operator

; Literals

(integer_literal) @number
(float_literal) @number.float
(boolean_literal) @boolean
(char_literal) @character
(string_literal) @string
(c_string_literal) @string
(escape_sequence) @string.escape
(interpolation
  "${" @punctuation.special
  "}" @punctuation.special)
(interpolation
  "$" @punctuation.special)

; Fields

(member_expression
  member: (identifier) @property)
(member_expression
  member: (integer_literal) @property)
(field_initializer
  name: (identifier) @property)
(field_pattern
  name: (identifier) @property)
(field_declaration
  name: (identifier) @property)

; Patterns

(wildcard_pattern) @variable.builtin
(remaining_field_pattern) @punctuation.special

; Calls

(call_expression
  function: (identifier) @function.call)
(call_expression
  function: (member_expression
    member: (identifier) @function.method.call))

; Variants. `.None` names a variant. In `a.B`, Blood's naming convention makes
; a capitalized member a variant or type and an all-caps member a constant.

((member_expression
  member: (identifier) @constant)
  (#match? @constant "^[A-Z][A-Z0-9_]*$"))
((member_expression
  member: (identifier) @constructor)
  (#match? @constructor "^[A-Z][a-z0-9]"))
((scoped_identifier
  name: (identifier) @constructor)
  (#match? @constructor "^[A-Z][a-z0-9]"))
(implicit_variant
  "." @constructor
  name: (identifier) @constructor)
(enum_variant
  name: (identifier) @constructor)

; Declarations

(parameter
  name: (identifier) @variable.parameter)
(loop_binding
  name: (identifier) @variable.parameter)
(named_argument
  name: (identifier) @variable.parameter)
(const_declaration
  name: (identifier) @constant)
(const_declaration
  name: (scoped_identifier
    name: (identifier) @constant))
(function_declaration
  name: (identifier) @function)
(function_declaration
  name: (scoped_identifier
    name: (identifier) @function))
(function_signature
  name: (identifier) @function)
(test_declaration
  name: (string_literal) @string.special)

; Attributes

(attribute
  "@" @attribute
  name: (identifier) @attribute)
(attribute
  "@" @attribute
  name: (scoped_identifier) @attribute)

; Types

(type_identifier) @type
(unit_type) @type.builtin
((type_identifier) @type.builtin
  (#match? @type.builtin "^(u8|u16|u32|u64|i16|i32|i64|f64|bool|str|simd|buf)$"))

; Namespaces. The parser cannot tell a namespace from a value in `a.b`, so only
; positions that always hold namespaces are marked.

(namespace_declaration
  name: (identifier) @module)
(namespace_declaration
  name: (scoped_identifier
    (identifier) @module))
(scoped_type_identifier
  scope: (identifier) @module)
(scoped_type_identifier
  scope: (scoped_identifier
    (identifier) @module))

; In other dotted paths, such as `std.json.Bad { .. }` in a pattern or
; `fn ByteMask.allows`, the scope is also a namespace or a type, never a value.
; Blood capitalizes types.
(scoped_identifier
  scope: (identifier) @module)
(scoped_identifier
  scope: (scoped_identifier
    (identifier) @module))
((scoped_identifier
  scope: (identifier) @type)
  (#match? @type "^[A-Z]"))
((scoped_identifier
  scope: (scoped_identifier
    name: (identifier) @type))
  (#match? @type "^[A-Z]"))

; Comments

(comment) @comment
(doc_comment) @comment.documentation
