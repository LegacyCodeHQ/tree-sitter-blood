(namespace_declaration
  "namespace" @context
  name: (_) @name) @item

(function_declaration
  (visibility_modifier)? @context
  "fn" @context
  name: (_) @name) @item

(function_signature
  "fn" @context
  name: (_) @name) @item

(struct_declaration
  (visibility_modifier)? @context
  "struct" @context
  name: (_) @name) @item

(enum_declaration
  (visibility_modifier)? @context
  "enum" @context
  name: (_) @name) @item

(enum_variant
  name: (_) @name) @item

(const_declaration
  (visibility_modifier)? @context
  "const" @context
  name: (_) @name) @item

(service_declaration
  "service" @context
  name: (_) @name) @item

(layer_declaration
  (visibility_modifier)? @context
  "layer" @context
  name: (_) @name) @item

(test_declaration
  "test" @context
  name: (_) @name) @item
