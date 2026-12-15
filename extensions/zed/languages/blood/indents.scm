; A bracketed node indents its contents until its closing bracket. The closing bracket is captured
; as @end for its own node, so an inline `(1, 2)` or `{ x: 1 }` does not outdent the next line.
(_ "{" "}" @end) @indent
(_ "[" "]" @end) @indent
(_ "(" ")" @end) @indent

; Expressions continued on the next line, such as `&&` or `||` chains, indent their continuation.
(binary_expression) @indent
