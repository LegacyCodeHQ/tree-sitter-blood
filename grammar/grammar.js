/**
 * @file Tree-sitter grammar for Blood
 * @author Ragunath Jawahar <ragunath@legacycode.com>
 * @license Apache-2.0
 */

/// <reference types="tree-sitter-cli/dsl" />
// @ts-check

// A name in type position. Blood writes types and values alike, so the type is
// told apart only by where the name appears.
const typeIdentifier = $ => alias($.identifier, $.type_identifier);

// Higher binds tighter. The sources confirm `*` over `+`, `+` over
// comparisons, shifts over `==` and `|`, comparisons over `&&` and `||`. They
// never mix `&`, `^` or `|` with comparisons, or `??` with other operators,
// without parentheses; those levels follow Rust, with `??` loosest.
const PREC = {
  assign: 0,
  range: 1,
  coalesce: 2,
  or: 3,
  and: 4,
  compare: 5,
  bitor: 6,
  bitxor: 7,
  bitand: 8,
  shift: 9,
  additive: 10,
  multiplicative: 11,
  unary: 12,
  call: 13,
  member: 13,
  block_statement: 14,
};

// One or more `rule`s separated by `separator`.
const sep1 = (rule, separator) => seq(rule, repeat(seq(separator, rule)));

export default grammar({
  name: "blood",

  extras: $ => [/\s/, $.comment, $.doc_comment],

  conflicts: $ => [
    // `std.Option.None` is a member_expression until a `{` makes it the name
    // of a struct_expression, which may be any number of names later.
    [$._expression, $.scoped_identifier, $.scoped_type_identifier],
    // In `if x {`, `x {` could begin a struct literal. Only the block reading
    // leaves a block for the `if`, so the other one fails.
    [$._expression, $._type_name],
    [$._expression, $.struct_expression],
    // `if x is A.B {` and `if x is .None {`: a pattern then the block, or a
    // struct pattern. Only the first leaves a block for the `if`.
    [$.scoped_identifier, $.scoped_type_identifier],
    [$._pattern, $.struct_pattern],
    [$._pattern, $.scoped_identifier, $.scoped_type_identifier],
    // `assert` followed by a value is an assertion; alone, as in
    // `f(a, assert, b)`, it is a name.
    [$._expression, $.assert_expression],
    // `let X {` begins a struct pattern, or a `let` without a value followed by a
    // block. Struct patterns take dynamic precedence.
    [$.let_declaration, $._type_name],
    // `x is .Some(` continues the pattern or calls the `is` result.
    [$._pattern, $.tuple_struct_pattern],
  ],

  rules: {
    source_file: $ => choice(
      seq(optional($.namespace_declaration), repeat(choice($._declaration, $._fragment))),
      $.manifest,
    ),

    // Fragments that are not valid at the top of a Blood file but appear in editor snippets,
    // such as a language server's hover text: `let alphabet: str`, `fn ok(rc: i32);`,
    // `keys: Vec<str>` or an expression. Like tree-sitter-rust, the grammar accepts them so
    // the snippets highlight; the compiler, not the grammar, rejects them in real code.
    _fragment: $ => choice(
      seq($.let_declaration, optional(";")),
      seq($.expression_statement, optional(";")),
      $.function_signature,
      $.field_declaration,
    ),

    // `package.blood` and `workspace.blood` hold one value, such as
    // `Package { name: "thorn" … }`, and no namespace. Preferred over reading
    // that value as a top-level expression fragment.
    manifest: $ => prec(1, $.struct_expression),

    _declaration: $ => choice(
      $.const_declaration,
      $.struct_declaration,
      $.enum_declaration,
      $.function_declaration,
      $.test_declaration,
      $.service_declaration,
      $.layer_declaration,
    ),

    // A layer implements a service: `layer ps.NoHost: ps.Host { fn … }`. It
    // may need other services, and `()` marks one that keeps state in `let`s:
    // `layer ps.CodeStoreMem(): ps.CodeStore { let state = …; fn … }`.
    // `layer Machine = { std.sys.Host, Sys }` names a group of layers.
    layer_declaration: $ => seq(
      optional($.visibility_modifier),
      "layer",
      field("name", $._type_name),
      choice(
        seq(
          optional(field("parameters", $.parameters)),
          ":",
          field("service", $._type_name),
          optional(field("needs", $.needs_clause)),
          field("body", $.layer_body),
        ),
        seq("=", field("value", $.layer_list)),
      ),
    ),

    layer_body: $ => seq(
      "{",
      repeat(seq(choice($.let_declaration, $.function_declaration), optional(";"))),
      "}",
    ),

    // A trailing comma ends a list that spans lines, as in one `provide`.
    layer_list: $ => seq("{", sep1($._type_name, ","), optional(","), "}"),

    // `service ps.Host { fn call(…) -> ps.Return; }` declares the operations
    // a layer implements. An `extern service` binds each one to a C symbol:
    // `fn status(row: [u8]) = "thorn_status";`. One is also `shareable`.
    service_declaration: $ => seq(
      optional("shareable"),
      optional("extern"),
      "service",
      field("name", $._type_name),
      field("body", $.service_body),
    ),

    service_body: $ => seq("{", repeat($.function_signature), "}"),

    // In a service; also a function header ending in `;` in a snippet, which may
    // carry `needs`, `fails` and `requires` like a declaration.
    function_signature: $ => seq(
      "fn",
      field("name", choice($.identifier, $.scoped_identifier)),
      field("parameters", $.parameters),
      optional(seq("->", field("return_type", $._type))),
      optional(field("needs", $.needs_clause)),
      optional(field("fails", $.fails_clause)),
      optional(field("requires", $.requires_clause)),
      optional(seq("=", field("symbol", $.string_literal))),
      ";",
    ),

    // `const KIND_ORDINARY: u8 = 0u8`, always typed and always at the top
    // level. An optional `;` ends it.
    const_declaration: $ => seq(
      optional($.visibility_modifier),
      "const",
      // `regex.ucd.SCRIPT_NAMES` repeats the namespace, as struct names can.
      field("name", choice($.identifier, $.scoped_identifier)),
      ":",
      field("type", $._type),
      "=",
      field("value", $._expression),
      optional(";"),
    ),

    // `test "name" { … }`. One fuzz test takes a parameter: `(seed: u64)`.
    test_declaration: $ => seq(
      "test",
      field("name", $.string_literal),
      optional(field("parameters", $.parameters)),
      field("body", $.block),
    ),

    // `fn name(params) -> T { … }`. A dotted name such as `Teddy.find` or
    // `regex.ucd.gc_mask` declares a method or a namespaced function; the
    // parser cannot tell which.
    function_declaration: $ => seq(
      repeat($.attribute),
      optional($.visibility_modifier),
      "fn",
      field("name", choice($.identifier, $.scoped_identifier)),
      field("parameters", $.parameters),
      optional(seq("->", field("return_type", $._type))),
      optional(field("needs", $.needs_clause)),
      optional(field("fails", $.fails_clause)),
      optional(field("requires", $.requires_clause)),
      field("body", $.block),
    ),

    // A precondition: `-> u64 requires from <= d.len`. The sources never
    // combine it with `needs` or `fails`, so its place after them is a guess.
    // Above assignment, so in a signature `requires x = "symbol"` ends the clause at `=`.
    requires_clause: $ => prec(PREC.assign + 1, seq("requires", $._expression)),

    // Typed effects. A function declares the services it requires, such as
    // `std.sys.Clock`, and the errors it can fail with.
    needs_clause: $ => seq("needs", "{", sep1($._type_name, ","), "}"),

    fails_clause: $ => seq("fails", "{", sep1($._type_name, ","), "}"),

    // A trailing comma ends parameter lists that span lines.
    parameters: $ => seq(
      "(",
      optional(seq(sep1($.parameter, ","), optional(","))),
      ")",
    ),

    parameter: $ => seq(
      optional($.parameter_mode),
      field("name", $.identifier),
      ":",
      field("type", $._type),
    ),

    // How the argument is passed. Call sites repeat it: `f(mut vm, x)`.
    parameter_mode: _ => choice("mut", "move"),

    // Statements end at a newline or an optional `;`. A block is also an
    // expression: `{ … }` alone limits where its variables live, and
    // `let _ = { a; b }` takes the last expression's value.
    block: $ => seq("{", repeat(seq($._statement, optional(";"))), "}"),

    _statement: $ => choice(
      $.let_declaration,
      $.defer_statement,
      $.scope_statement,
      $.expression_statement,
    ),

    // `scope { let t = fork { … }; t.join_ok() }`: concurrent work started
    // with `fork` stays inside the scope. Always a statement in the sources.
    scope_statement: $ => seq("scope", field("body", $.block)),

    // `defer { casket.close_fd(fd) }`. The uses suggest cleanup when the scope
    // exits: closing a lock, restoring a signal mask. Always a statement.
    defer_statement: $ => seq("defer", field("body", $.block)),

    // `let x: T = e`, `let (a, b): (T, U) = e` or `let LexAcc { text } = acc`.
    // Locals are mutable; there is no `let mut`. A pattern that may not match
    // takes an `else` block: `let Option.Some { value: rs } = e else { … }`.
    let_declaration: $ => seq(
      "let",
      field("pattern", choice($.identifier, $.wildcard_pattern, $.tuple_pattern, $.struct_pattern)),
      optional(seq(":", field("type", $._type))),
      // Every `let` in the sources has a value; snippets such as hover text omit it.
      optional(seq(
        "=",
        field("value", $._expression),
        optional(seq("else", field("alternative", $.block))),
      )),
    ),

    // A statement that ends with a block, such as an `if`, ends at its `}`:
    // a following line `-1i32` is a new statement, as in Rust.
    expression_statement: $ => choice($._expression, $._expression_ending_with_block),

    _expression_ending_with_block: $ => prec(PREC.block_statement, choice(
      $.if_expression,
      $.while_expression,
      $.for_expression,
      $.loop_expression,
      $.match_expression,
      $.try_expression,
      $.provide_expression,
      $.fork_expression,
      $.block,
    )),

    // An expression: `let n: u64 = if c { 1 } else { 0 }`. No `if let`.
    if_expression: $ => prec.right(seq(
      "if",
      field("condition", $._expression),
      field("consequence", $.block),
      optional(field("alternative", $.else_clause)),
    )),

    else_clause: $ => seq("else", choice($.block, $.if_expression)),

    while_expression: $ => seq(
      "while",
      field("condition", $._expression),
      field("body", $.block),
    ),

    // `for i: u64 in 0..n` or `for d in move decls`.
    for_expression: $ => seq(
      "for",
      field("pattern", $.identifier),
      optional(seq(":", field("type", $._type))),
      "in",
      field("value", $._expression),
      field("body", $.block),
    ),

    // `loop { … }`, or with state: `loop (k: u64 = i) { … }`, where
    // `recur(k - 1)` starts the next iteration and `break k` gives the value.
    loop_expression: $ => seq(
      "loop",
      optional(field("bindings", $.loop_bindings)),
      field("body", $.block),
    ),

    loop_bindings: $ => seq("(", sep1($.loop_binding, ","), ")"),

    loop_binding: $ => seq(
      field("name", $.identifier),
      ":",
      field("type", $._type),
      "=",
      field("value", $._expression),
    ),

    // Expressions, because match arms use them: `.None => break`.
    break_expression: $ => prec.right(seq("break", optional($._expression))),

    continue_expression: _ => "continue",

    // `match v { pattern => value, … }`. Arms are separated by commas or
    // newlines; an arm's value may be a block. The sources have no guards.
    match_expression: $ => seq(
      "match",
      field("value", $._expression),
      field("body", $.match_block),
    ),

    match_block: $ => seq("{", repeat($.match_arm), "}"),

    match_arm: $ => seq(
      field("pattern", $._pattern),
      "=>",
      field("value", $._expression),
      optional(","),
    ),

    // `try { … } catch { e => .Err(e) }` turns a failure into a value; the
    // catch arms are match arms. `try templates.pop()` does the same for one
    // expression.
    try_expression: $ => choice(
      seq("try", field("body", $.block), field("catch", $.catch_clause)),
      prec(PREC.unary, seq("try", field("value", $._expression))),
    ),

    catch_clause: $ => seq("catch", field("body", $.match_block)),

    // `provide { ps.NoHost, std.sys.Host } { cli_dispatch() }` runs the block
    // with those layers handling the services it needs.
    provide_expression: $ => seq(
      "provide",
      field("layers", $.layer_list),
      field("body", $.block),
    ),

    // `fail problem("…")` fails with an error from the function's `fails`
    // list. The node name is a placeholder; see the README.
    fail_expression: $ => prec.right(seq("fail", $._expression)),

    // `fork { … }` runs the block in a worker and gives a handle, read later
    // with `t.join_ok()`.
    fork_expression: $ => seq("fork", field("body", $.block)),

    // `x is .Some(v)` tests a value against a pattern and binds its names.
    // It binds tighter than `&&`: `known is .Null && !refresh`.
    is_expression: $ => prec.left(PREC.compare, seq(
      field("value", $._expression),
      "is",
      field("pattern", $._pattern),
    )),

    // `()`, as in a match arm that does nothing: `_ => ()`.
    unit_expression: _ => seq("(", ")"),

    _pattern: $ => choice(
      $.wildcard_pattern,
      // Below a path, so `x is a.B` reads `a.B` as one pattern.
      prec(-1, $.identifier),
      $.integer_literal,
      $.char_literal,
      $.boolean_literal,
      // `is Option.Some { value: "b" }`, in tests.
      $.string_literal,
      $.implicit_variant,
      $.scoped_identifier,
      $.struct_pattern,
      $.tuple_struct_pattern,
      $.tuple_pattern,
      $.or_pattern,
    ),

    wildcard_pattern: _ => "_",

    // `Option.Some { value: x }`, `.Sym { set }`, `std.json.Bad { at, .. }`.
    // In `if x is Part.Sym { set } { … }`, reading `Part.Sym` as a path with
    // the block `{ set }` and a second block after it also parses; the struct
    // pattern wins.
    struct_pattern: $ => prec.dynamic(10, seq(
      field("type", choice($._type_name, $.implicit_variant)),
      "{",
      optional(seq(
        sep1(choice($.field_pattern, $.remaining_field_pattern), ","),
        optional(","),
      )),
      "}",
    )),

    // `value: x`, or the shorthand `set`, which binds the field to its name.
    field_pattern: $ => seq(
      field("name", $.identifier),
      optional(seq(":", field("pattern", $._pattern))),
    ),

    remaining_field_pattern: _ => "..",

    // `.Done(value)`, `.Some(c)`, `Option.Some(td)`. The sources never use a
    // plain name such as `Some(x)`. Preferred over reading `x is .Some(v)` as
    // a call on `x is .Some`.
    tuple_struct_pattern: $ => prec.dynamic(1, seq(
      field("type", choice($.implicit_variant, $.scoped_identifier)),
      alias(token.immediate("("), "("),
      sep1($._pattern, ","),
      ")",
    )),

    tuple_pattern: $ => seq("(", $._pattern, repeat1(seq(",", $._pattern)), ")"),

    or_pattern: $ => prec.left(seq($._pattern, "|", $._pattern)),

    // Files in one namespace share a scope; Blood has no imports. Package
    // manifests have no namespace line.
    namespace_declaration: $ => seq(
      "namespace",
      field("name", choice($.identifier, $.scoped_identifier)),
      ";",
    ),

    // A dot in `a.b` touches both sides: in the sources no member dot follows
    // whitespace. A dot after whitespace starts a variant such as `.None`.
    _dot: _ => alias(token.immediate(prec(1, ".")), "."),

    // `regex.ucd`: the left side holds the outer names. Each level adds dynamic
    // precedence, so where both readings parse, `x is std.Option.None` keeps
    // the whole path as its pattern instead of `(x is std.Option).None`.
    scoped_identifier: $ => prec.dynamic(1, seq(
      field("scope", choice($.identifier, $.scoped_identifier)),
      $._dot,
      field("name", $.identifier),
    )),

    // `priv` hides a declaration or field from other packages; it stays
    // visible to every file in its own package.
    visibility_modifier: _ => "priv",

    // A `copy` struct is copied freely; other structs are moved.
    struct_declaration: $ => seq(
      repeat($.attribute),
      optional($.visibility_modifier),
      optional("copy"),
      "struct",
      field("name", $._type_name),
      field("body", $.field_declaration_list),
    ),

    // `copy enum ps.Purpose { Program, Plan }` or with field variants:
    // `priv enum Build { Ready { table: Table }, Refused { reason: str } }`.
    // Variants are separated by commas; there are no tuple variants.
    enum_declaration: $ => seq(
      optional($.visibility_modifier),
      optional("copy"),
      "enum",
      field("name", $._type_name),
      field("body", $.enum_variant_list),
    ),

    enum_variant_list: $ => seq(
      "{",
      optional(seq(sep1($.enum_variant, ","), optional(","))),
      "}",
    ),

    enum_variant: $ => seq(
      field("name", $.identifier),
      optional(field("body", $.field_declaration_list)),
    ),

    // Fields are separated by commas or by newlines, so commas are optional.
    field_declaration_list: $ => seq(
      "{",
      repeat(seq($.field_declaration, optional(","))),
      "}",
    ),

    field_declaration: $ => seq(
      repeat($.attribute),
      optional($.visibility_modifier),
      field("name", $.identifier),
      ":",
      field("type", $._type),
      optional(seq("=", field("default", $._expression))),
    ),

    // `@inline`, `@overflow(wrap)`, `@derive(std.Json)`,
    // `@std.Json(omit_empty: true)`.
    attribute: $ => seq(
      "@",
      field("name", choice($.identifier, $.scoped_identifier)),
      optional(field("arguments", $.attribute_arguments)),
    ),

    // Attributes take named arguments; calls never do.
    attribute_arguments: $ => seq(
      "(",
      optional(sep1(choice($._expression, $.named_argument), ",")),
      ")",
    ),

    named_argument: $ => seq(
      field("name", $.identifier),
      ":",
      field("value", $._expression),
    ),

    // Only the expressions that field defaults use so far.
    _expression: $ => choice(
      $.identifier,
      // `assert` is not reserved: regex's code names a parameter `assert` and
      // passes it on, as in `pat_cap_frame(open, outer, assert, 0, "")`.
      alias("assert", $.identifier),
      $.boolean_literal,
      $.integer_literal,
      $.float_literal,
      $.string_literal,
      $.c_string_literal,
      $.char_literal,
      $.list_expression,
      $.unary_expression,
      $.move_expression,
      $.binary_expression,
      $.parenthesized_expression,
      $.tuple_expression,
      $.index_expression,
      $.range_expression,
      $.assignment_expression,
      $.compound_assignment_expression,
      $.member_expression,
      $.implicit_variant,
      $.struct_expression,
      $.return_expression,
      $.assert_expression,
      $.try_expression,
      $.provide_expression,
      $.fork_expression,
      $.fail_expression,
      $.call_expression,
      $.propagate_expression,
      $.closure_expression,
      $.block,
      $.if_expression,
      $.while_expression,
      $.for_expression,
      $.loop_expression,
      $.match_expression,
      $.is_expression,
      $.unit_expression,
      $.break_expression,
      $.continue_expression,
    ),

    // `f(x)`, `nodes.len()`, and `Vec.new<Slot>()`: type arguments follow
    // the callee directly, with no `::`. In the sources only dotted callees
    // take them.
    call_expression: $ => prec(PREC.call, seq(
      field("function", $._expression),
      optional(field("type_arguments", alias($._call_type_arguments, $.type_arguments))),
      field("arguments", $.arguments),
    )),

    // In the sources a call's `<` always touches the callee and a comparison's
    // `<` never does, so the touching `<` tells `Vec.new<Slot>()` from
    // `a.len < b`.
    _call_type_arguments: $ => seq(
      alias(token.immediate(prec(1, "<")), "<"),
      sep1(choice($._type, $.integer_literal), ","),
      ">",
    ),

    // The `(` touches the callee, as in every call in the sources, so a `(`
    // that starts a line begins a new statement. A trailing comma is
    // optional when arguments span lines.
    arguments: $ => seq(
      alias(token.immediate("("), "("),
      optional(seq(sep1(choice($._expression, $.mode_argument), ","), optional(","))),
      ")",
    ),

    // `c(path)?` passes a failure up to the caller. `?` always follows `)` in
    // the sources.
    propagate_expression: $ => prec(PREC.call, seq($._expression, "?")),

    // `|a: str, b: str| -> std.Ordering { … }`. Parameters are always typed
    // and the body is always a block. The sources pass closures only as
    // arguments, never storing them in a `let`.
    closure_expression: $ => seq(
      field("parameters", $.closure_parameters),
      optional(seq("->", field("return_type", $._type))),
      field("body", $.block),
    ),

    closure_parameters: $ => seq("|", sep1($.parameter, ","), "|"),

    // `mut vm` lends a variable to be changed in place. `mut` appears only in
    // calls and parameters.
    mode_argument: $ => seq(alias("mut", $.parameter_mode), field("value", $._expression)),

    // `move x` hands over ownership of a value: in an argument, a field, after
    // `=`, in a tuple or list, or as a match or loop subject.
    move_expression: $ => prec(PREC.unary, seq("move", $._expression)),

    // `assert buf.items.len() == total`. An expression, as in a match arm:
    // `ps.Value.Bool { value: b } => assert b`. It takes no message, and
    // outside tests it needs `std.test.Asserts`, so it may be a library
    // operation. The node name is a placeholder; see the README.
    assert_expression: $ => prec.dynamic(1, prec.right(seq("assert", $._expression))),

    // An expression, as in a match arm: `.None => return .None`. A bare
    // `return` is always followed by `}` in the sources.
    return_expression: $ => prec.right(seq("return", optional($._expression))),

    // `.None`, `.Some(x)`, `.Look { kind: .PosAhead }`: a variant whose enum
    // comes from the context.
    implicit_variant: $ => seq(".", field("name", $.identifier)),

    // `Arg { input: 0, text: "" }`, and enum variants built the same way:
    // `Option.Some { value: x }`, `std.Option.None {}`.
    struct_expression: $ => seq(
      field("name", choice($._type_name, $.implicit_variant)),
      field("body", $.field_initializer_list),
    ),

    // Commas or newlines between fields, as in struct declarations.
    field_initializer_list: $ => seq(
      "{",
      repeat(seq($.field_initializer, optional(","))),
      "}",
    ),

    // `name: value`, or the shorthand `reused` for `reused: reused`.
    field_initializer: $ => seq(
      field("name", $.identifier),
      optional(seq(":", field("value", $._expression))),
    ),

    // Every `a.b`: a field, a namespace member or an enum variant. The parser
    // cannot tell them apart, so the node does not say which.
    member_expression: $ => prec(PREC.member, seq(
      field("value", $._expression),
      $._dot,
      // `pair.0` reads a tuple field.
      field("member", choice($.identifier, $.integer_literal)),
    )),

    unary_expression: $ => prec(PREC.unary, seq(
      choice("-", "!", "~"),
      field("operand", $._expression),
    )),

    binary_expression: $ => {
      const table = [
        [prec.left, PREC.multiplicative, choice("*", "/", "%")],
        [prec.left, PREC.additive, choice("+", "-")],
        [prec.left, PREC.shift, choice("<<", ">>")],
        [prec.left, PREC.bitand, "&"],
        [prec.left, PREC.bitxor, "^"],
        [prec.left, PREC.bitor, "|"],
        [prec.left, PREC.compare, choice("==", "!=", "<", ">", "<=", ">=")],
        [prec.left, PREC.and, "&&"],
        [prec.left, PREC.or, "||"],
        // `a ?? b ?? c` is `a ?? (b ?? c)`.
        [prec.right, PREC.coalesce, "??"],
      ];
      return choice(...table.map(([assoc, level, operator]) => assoc(level, seq(
        field("left", $._expression),
        field("operator", operator),
        field("right", $._expression),
      ))));
    },

    parenthesized_expression: $ => seq("(", $._expression, ")"),

    // `(qv, rv)`. The sources have no one-element tuples.
    tuple_expression: $ => seq("(", $._expression, repeat1(seq(",", $._expression)), ")"),

    // `a[i]`, `s[a..b]`. The `[` touches the value, as in every index in the
    // sources, so a `[` that starts a line begins a new statement.
    index_expression: $ => prec(PREC.call, seq(
      field("value", $._expression),
      alias(token.immediate("["), "["),
      field("index", $._expression),
      "]",
    )),

    // `a..b`, end excluded. The sources have no open ranges such as `a..`.
    range_expression: $ => prec.left(PREC.range, seq(
      field("start", $._expression),
      // Above the member dot's lexical precedence, so `0..n` is not `0.` `.n`.
      alias(token(prec(2, "..")), ".."),
      field("end", $._expression),
    )),

    // Assignment is an expression because match arms use it:
    // `.Ok(id) => prog_id = id`.
    assignment_expression: $ => prec.right(PREC.assign, seq(
      field("left", $._expression),
      "=",
      field("right", $._expression),
    )),

    // The sources use `+=`, `-=`, `|=` and `^=`.
    compound_assignment_expression: $ => prec.right(PREC.assign, seq(
      field("left", $._expression),
      field("operator", choice("+=", "-=", "|=", "^=")),
      field("right", $._expression),
    )),

    // `[]`, `["a", "b"]` with an optional trailing comma, or `[0u16; 128]`:
    // a value repeated a fixed number of times. Elements may also be
    // separated by newlines, as in one manifest; an operator still continues
    // an element, so `[a -b]` is one element.
    list_expression: $ => seq(
      "[",
      optional(choice(
        repeat1(seq($._expression, optional(","))),
        seq(field("value", $._expression), ";", field("length", $._expression)),
      )),
      "]",
    ),

    boolean_literal: _ => choice("true", "false"),

    // `'a'`, `'\n'`, `'\''`. The sources compare them with bytes such as
    // `s.byte(i)`.
    char_literal: _ => token(seq("'", choice(/[^'\\\n]/, /\\['"\\nrt0]/), "'")),

    // `"…"` and `"""…"""`. Both may span lines; in the triple-quoted form a
    // lone `"` or `""` is plain text.
    string_literal: $ => choice(
      seq('"', repeat($._string_part), '"'),
      seq('"""', repeat(choice($._string_part, alias($._quotes, $.string_content))), '"""'),
    ),

    // `c"."`, a C string for foreign functions.
    c_string_literal: $ => seq('c"', repeat($._string_part), '"'),

    _string_part: $ => choice($.string_content, $.escape_sequence, $.interpolation, $._dollar),

    // Precedence over comments and doc comments, so `//` and `///` in a
    // string are text.
    string_content: _ => token.immediate(prec(2, /[^"\\$]+/)),

    _quotes: _ => token.immediate(/""?/),

    // `$$` is a literal `$`.
    escape_sequence: _ => token.immediate(choice(
      /\\(u\{[0-9a-fA-F]+\}|x[0-9a-fA-F]{2}|["\\nrt'0])/,
      "$$",
    )),

    // `$name` or `${expr}`.
    interpolation: $ => choice(
      seq(token.immediate("${"), $._expression, "}"),
      seq($._dollar, alias(token.immediate(prec(3, /[A-Za-z_][A-Za-z0-9_]*/)), $.identifier)),
    ),

    // A `$` not followed by a name, `{` or `$` is text, as in `"^foo$"`.
    _dollar: _ => token.immediate("$"),

    _type: $ => choice(
      $._type_name,
      $.generic_type,
      $.array_type,
      $.slice_type,
      $.tuple_type,
      $.unit_type,
      $.view_type,
    ),

    // `view str` borrows a value without owning it. Used once as a type in
    // the sources; `view` is otherwise a common variable name.
    view_type: $ => seq("view", field("type", $._type)),

    // `(Slot, bool)`. The sources have two to five elements and no
    // one-element tuples.
    tuple_type: $ => seq("(", $._type, repeat1(seq(",", $._type)), ")"),

    unit_type: _ => seq("(", ")"),

    // `[u8; 256]`, a fixed-size value. Every element type in the sources is a
    // name and every length a decimal literal.
    array_type: $ => seq(
      "[",
      field("element", $._type_name),
      ";",
      field("length", $.integer_literal),
      "]",
    ),

    // `[u8]`, a view of elements stored elsewhere.
    slice_type: $ => seq("[", field("element", $._type_name), "]"),

    // `Vec<i32>`, `Map<u64, Vec<u64>>`, `std.Option<u64>`.
    generic_type: $ => seq(
      field("type", $._type_name),
      field("type_arguments", $.type_arguments),
    ),

    // Arguments are types, or numbers as in `simd<u16, 16>`.
    type_arguments: $ => seq("<", sep1(choice($._type, $.integer_literal), ","), ">"),

    // `Problem` or a qualified name such as `std.bytes.Bytes`.
    _type_name: $ => choice(typeIdentifier($), $.scoped_type_identifier),

    scoped_type_identifier: $ => seq(
      field("scope", choice($.identifier, $.scoped_identifier)),
      $._dot,
      field("name", typeIdentifier($)),
    ),

    // `86400000.0`, `0.0f64`, `1.0e18f64`, `1e-7`. `f64` is the only suffix
    // in the sources.
    float_literal: _ => token(choice(
      /[0-9][0-9_]*\.[0-9][0-9_]*([eE][+-]?[0-9]+)?(f64)?/,
      /[0-9][0-9_]*[eE][+-]?[0-9]+(f64)?/,
    )),

    // `0`, `0u32`, `0xEFCDAB89u32`, `2_097_152u64`.
    integer_literal: _ => /(0x[0-9A-Fa-f_]+|[0-9][0-9_]*)(u8|u16|u32|u64|i16|i32|i64)?/,

    // `r#test` writes a keyword as a name.
    identifier: _ => /(r#)?[A-Za-z_][A-Za-z0-9_]*/,

    // Blood has line comments only; `///` starts a doc comment. `///` also
    // matches `//.*`, so the doc comment needs the higher lexical precedence.
    comment: _ => token(seq("//", /.*/)),

    doc_comment: _ => token(prec(1, seq("///", /.*/))),
  },
});
