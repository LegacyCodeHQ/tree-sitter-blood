// Rebuilds every Blood source file from the leaves of its parse tree and checks the result.
//
//   bun run roundtrip
//
// For each file: every byte that is not whitespace must belong to a leaf token, the leaves must
// not overlap, joining the leaves with the original whitespace between them must reproduce the
// file, and the tree must have no ERROR or MISSING nodes. Run `bun run coverage` first so the
// sources are in .sources/, and rebuild the Node binding after changing the grammar
// (`npx node-gyp rebuild`).

import { readdirSync, lstatSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import Parser from "tree-sitter";
import Blood from "../bindings/node/index.js";

const root = join(import.meta.dir, "..");
const cache = join(root, ".sources");

function bloodFiles(dir: string): string[] {
  return readdirSync(dir).flatMap(name => {
    if (name === ".git") return [];
    const path = join(dir, name);
    const stat = lstatSync(path);
    if (stat.isDirectory()) return bloodFiles(path);
    return stat.isFile() && name.endsWith(".blood") ? [path] : [];
  });
}

const parser = new Parser();
parser.setLanguage(Blood as any);

let failures = 0;
const files = bloodFiles(cache);
for (const path of files) {
  const source = readFileSync(path, "utf8");
  const tree = parser.parse((index: number) => source.slice(index, index + 4096));
  const problems: string[] = [];

  // Leaves in document order. Positions are UTF-16 offsets into `source`.
  const leaves: Parser.SyntaxNode[] = [];
  const cursor = tree.walk();
  let done = false;
  while (!done) {
    const node = cursor.currentNode;
    if (node.type === "ERROR" || node.isMissing) problems.push(`${node.isMissing ? "MISSING" : "ERROR"} at ${node.startPosition.row + 1}:${node.startPosition.column + 1}`);
    if (cursor.gotoFirstChild()) continue;
    if (node.childCount === 0) leaves.push(node);
    while (!cursor.gotoNextSibling()) {
      if (!cursor.gotoParent()) { done = true; break; }
    }
  }

  let rebuilt = "";
  let at = 0;
  for (const leaf of leaves) {
    if (leaf.startIndex < at) problems.push(`overlapping leaf ${leaf.type} at ${leaf.startPosition.row + 1}`);
    const gap = source.slice(at, leaf.startIndex);
    if (/\S/.test(gap)) problems.push(`text outside any token at ${leaf.startPosition.row + 1}: ${JSON.stringify(gap.trim().slice(0, 40))}`);
    rebuilt += gap + source.slice(leaf.startIndex, leaf.endIndex);
    at = Math.max(at, leaf.endIndex);
  }
  const rest = source.slice(at);
  if (/\S/.test(rest)) problems.push(`text after the last token: ${JSON.stringify(rest.trim().slice(0, 40))}`);
  rebuilt += rest;
  if (rebuilt !== source) problems.push("rebuilt text differs from the file");

  if (problems.length) {
    failures++;
    console.log(`${relative(cache, path)}: ${problems.length} problem(s)`);
    for (const p of problems.slice(0, 5)) console.log(`  ${p}`);
  }
}

console.log(`${files.length - failures}/${files.length} files rebuild exactly from their parse trees`);
process.exit(failures ? 1 : 0);
