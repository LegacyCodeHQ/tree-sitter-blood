// Searches every parse tree for shapes that only a wrong reading produces.
//
//   bun run tree-checks
//
// Where two readings parse, tree-sitter picks one. Each check below matches a tree that the
// right choice never builds. Rebuild the Node binding first (`npx node-gyp rebuild`).

import { readdirSync, lstatSync, readFileSync } from "node:fs";
import { join } from "node:path";
import Parser from "tree-sitter";
import Blood from "../bindings/node/index.js";
const root = join(import.meta.dir, "..");
const files = (d: string): string[] => readdirSync(d).flatMap(n => { if (n === ".git") return []; const p = join(d, n); const s = lstatSync(p); return s.isDirectory() ? files(p) : n.endsWith(".blood") && s.isFile() ? [p] : []; });
const parser = new Parser(); parser.setLanguage(Blood as any);
const checks: Record<string, string> = {
  "call on an `is` result": "(call_expression function: (is_expression)) @x",
  "member access on an `is` result": "(member_expression value: (is_expression)) @x",
  "statement continues after a block": "(expression_statement (binary_expression left: [(if_expression) (match_expression) (while_expression) (for_expression) (loop_expression) (block) (try_expression) (provide_expression)])) @x",
  "struct literal named in lowercase": "((struct_expression name: (type_identifier) @x) (#match? @x \"^[a-z]\"))",
  "struct literal as an if/while/match subject": "[(if_expression condition: (struct_expression)) (while_expression condition: (struct_expression)) (match_expression value: (struct_expression))] @x",
  "`assert` read as a name next to an operator": "((binary_expression left: (identifier) @x) (#eq? @x \"assert\"))",
  "call whose callee is a literal or block": "(call_expression function: [(block) (integer_literal) (string_literal) (if_expression)]) @x",
  "index on a block-ending expression": "(index_expression value: [(block) (if_expression) (match_expression)]) @x",
  "unary operator applied before a member or call": "[(member_expression value: (unary_expression)) (call_expression function: (unary_expression)) (index_expression value: (unary_expression))] @x",
  "`move` applied before a member, call or operator": "[(member_expression value: (move_expression)) (call_expression function: (move_expression)) (binary_expression left: (move_expression))] @x",
  "`try` applied before a member or call": "[(member_expression value: (try_expression value: (_))) (call_expression function: (try_expression))] @x",
  "keyword expression used as a left operand": "(binary_expression left: [(assert_expression) (return_expression) (fail_expression) (break_expression)]) @x",
  "`is` testing an `&&` or `||`": "(is_expression value: (binary_expression operator: [\"&&\" \"||\"])) @x",
  "range inside an operator": "(binary_expression [(range_expression)]) @x",
  "assignment inside an operator": "(binary_expression [(assignment_expression) (compound_assignment_expression)]) @x",
  "chained comparison, as from a misread generic call": "(binary_expression left: (binary_expression operator: [\"<\" \">\" \"<=\" \">=\" \"==\" \"!=\"]) operator: [\"<\" \">\" \"<=\" \">=\" \"==\" \"!=\"]) @x",
  "`is` against a bare name, which matches anything": "(is_expression pattern: (identifier)) @x",
};
const queries = Object.fromEntries(Object.entries(checks).map(([k, q]) => [k, new Parser.Query(Blood as any, q)]));
const hits: Record<string, string[]> = {};
// Two statements of one block on the same line with no `;` between them: a misplaced split.
// Statement-like checks that need the order of children, not just a tree shape.
const SEPARATED = new Set(["match_block", "list_expression", "field_initializer_list", "field_declaration_list"]);
const VALUES = new Set(["identifier", "integer_literal", "float_literal", "string_literal", "char_literal", "boolean_literal", "member_expression", "implicit_variant", "unit_expression"]);
// Operators that start a continuation line somewhere in the sources.
const CONTINUING = new Set(["&&", "||", "&", "+", "==", "|", "??"]);
function orderChecks(tree: Parser.Tree, src: string, path: string, hits: Record<string, string[]>) {
  const where = (n: Parser.SyntaxNode) => `${path.split("/").pop()}:${n.startPosition.row + 1}: ${src.slice(n.startIndex, n.endIndex).replace(/\s+/g, " ").slice(0, 80)}`;
  const cursor = tree.walk();
  let done = false;
  while (!done) {
    const node = cursor.currentNode;
    const kids = node.namedChildren.filter(k => !["comment", "doc_comment"].includes(k.type));
    // A repeat such as `[0; 16]` has a value and a length, not two items.
    if (SEPARATED.has(node.type) && !node.childForFieldName("length")) {
      for (let i = 1; i < kids.length; i++) {
        const a = kids[i - 1], b = kids[i];
        // A match arm carries its own trailing comma, so look at its last character too.
        if (a.endPosition.row === b.startPosition.row && !src.slice(a.endIndex - 1, b.startIndex).includes(",")) {
          (hits["two items on one line without ,"] ??= []).push(where(node));
        }
      }
    }
    if (node.type === "block") {
      kids.slice(0, -1).forEach(k => {
        if (k.type === "expression_statement" && VALUES.has(k.namedChildren[0]?.type ?? "")) (hits["lone value in the middle of a block"] ??= []).push(where(k));
      });
    }
    if (node.type === "binary_expression") {
      const op = node.childForFieldName("operator");
      if (op && !CONTINUING.has(op.type)) {
        const lineStart = src.lastIndexOf("\n", op.startIndex - 1) + 1;
        if (/^\s*$/.test(src.slice(lineStart, op.startIndex))) (hits["line starts with an operator the sources never continue with"] ??= []).push(where(node));
      }
    }
    if (cursor.gotoFirstChild()) continue;
    while (!cursor.gotoNextSibling()) {
      if (!cursor.gotoParent()) { done = true; break; }
    }
  }
}

function sameLineSplits(tree: Parser.Tree, src: string, path: string, out: string[]) {
  const cursor = tree.walk();
  let done = false;
  while (!done) {
    const node = cursor.currentNode;
    if (node.type === "block" || node.type === "layer_body" || node.type === "source_file") {
      const kids = node.namedChildren.filter(k => !["comment", "doc_comment"].includes(k.type));
      for (let i = 1; i < kids.length; i++) {
        const a = kids[i - 1], b = kids[i];
        if (a.endPosition.row === b.startPosition.row && !src.slice(a.endIndex, b.startIndex).includes(";")) {
          out.push(`${path.split("/").pop()}:${b.startPosition.row + 1}: ${src.slice(a.startIndex, b.endIndex).replace(/\s+/g, " ").slice(0, 80)}`);
        }
      }
    }
    if (cursor.gotoFirstChild()) continue;
    while (!cursor.gotoNextSibling()) {
      if (!cursor.gotoParent()) { done = true; break; }
    }
  }
}
for (const path of files(join(root, ".sources"))) {
  const src = readFileSync(path, "utf8");
  const tree = parser.parse((i: number) => src.slice(i, i + 4096));
  sameLineSplits(tree, src, path, (hits["two statements on one line without ;"] ??= []));
  orderChecks(tree, src, path, hits);
  for (const [k, q] of Object.entries(queries)) for (const c of q.captures(tree.rootNode)) {
    (hits[k] ??= []).push(`${path.split("/").pop()}:${c.node.startPosition.row + 1}: ${src.slice(c.node.startIndex, c.node.endIndex).replace(/\s+/g, " ").slice(0, 80)}`);
  }
}
let total = 0;
const ORDER = ["two statements on one line without ;", "two items on one line without ,", "lone value in the middle of a block", "line starts with an operator the sources never continue with"];
for (const k of [...Object.keys(checks), ...ORDER]) {
  const h = hits[k] ?? [];
  total += h.length;
  console.log(`${String(h.length).padStart(5)}  ${k}`);
  for (const x of h.slice(0, 3)) console.log("         " + x);
}
process.exit(total ? 1 : 0);
