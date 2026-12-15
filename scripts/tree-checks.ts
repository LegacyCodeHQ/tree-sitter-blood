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
};
const queries = Object.fromEntries(Object.entries(checks).map(([k, q]) => [k, new Parser.Query(Blood as any, q)]));
const hits: Record<string, string[]> = {};
for (const path of files(join(root, ".sources"))) {
  const src = readFileSync(path, "utf8");
  const tree = parser.parse((i: number) => src.slice(i, i + 4096));
  for (const [k, q] of Object.entries(queries)) for (const c of q.captures(tree.rootNode)) {
    (hits[k] ??= []).push(`${path.split("/").pop()}:${c.node.startPosition.row + 1}: ${src.slice(c.node.startIndex, c.node.endIndex).replace(/\s+/g, " ").slice(0, 80)}`);
  }
}
let total = 0;
for (const k of Object.keys(checks)) {
  const h = hits[k] ?? [];
  total += h.length;
  console.log(`${String(h.length).padStart(5)}  ${k}`);
  for (const x of h.slice(0, 3)) console.log("         " + x);
}
process.exit(total ? 1 : 0);
