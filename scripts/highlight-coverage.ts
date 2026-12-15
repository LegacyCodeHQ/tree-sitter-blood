// Reports which tokens queries/highlights.scm leaves without a highlight.
//
//   bun run highlight-coverage
//
// Runs the highlight query over every Blood source file and checks each leaf token: a token is
// highlighted when some capture's node contains it. Prints the token kinds that are never
// highlighted, grouped by token and parent, and the node types the query never names.

import { readdirSync, lstatSync, readFileSync } from "node:fs";
import { join } from "node:path";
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
const queryText = readFileSync(join(root, "queries/highlights.scm"), "utf8");
const query = new Parser.Query(Blood as any, queryText);

const missed = new Map<string, { count: number; example: string }>();
let tokens = 0;
let highlighted = 0;
const seen = new Set<string>();

for (const path of bloodFiles(cache)) {
  const source = readFileSync(path, "utf8");
  const tree = parser.parse((index: number) => source.slice(index, index + 4096));
  // Leaf tokens in document order.
  const leaves: Parser.SyntaxNode[] = [];
  const cursor = tree.walk();
  let done = false;
  while (!done) {
    const node = cursor.currentNode;
    seen.add(node.type);
    if (cursor.gotoFirstChild()) continue;
    if (node.childCount === 0 && node.endIndex > node.startIndex) leaves.push(node);
    while (!cursor.gotoNextSibling()) {
      if (!cursor.gotoParent()) { done = true; break; }
    }
  }

  // Each capture marks the leaves inside it: binary-search the first, then walk forward.
  const hit = new Uint8Array(leaves.length);
  for (const { node } of query.captures(tree.rootNode)) {
    let lo = 0, hi = leaves.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (leaves[mid].startIndex < node.startIndex) lo = mid + 1; else hi = mid;
    }
    for (let i = lo; i < leaves.length && leaves[i].endIndex <= node.endIndex; i++) hit[i] = 1;
  }

  leaves.forEach((leaf, i) => {
    tokens++;
    if (hit[i]) { highlighted++; return; }
    const key = `${leaf.isNamed ? leaf.type : JSON.stringify(leaf.type)} in ${leaf.parent?.type ?? "-"}`;
    const entry = missed.get(key) ?? { count: 0, example: "" };
    entry.count++;
    if (!entry.example) entry.example = `${path.slice(cache.length + 1)}:${leaf.startPosition.row + 1}: ${source.slice(leaf.startIndex, leaf.endIndex).slice(0, 30)}`;
    missed.set(key, entry);
  });
}

console.log(`${highlighted}/${tokens} tokens highlighted (${((100 * highlighted) / tokens).toFixed(2)}%)`);
if (missed.size) {
  console.log("\nTokens without a highlight:");
  for (const [key, { count, example }] of [...missed].sort((a, b) => b[1].count - a[1].count)) {
    console.log(`  ${String(count).padStart(6)}  ${key.padEnd(40)} ${example}`);
  }
}

// Node types the grammar defines, compared with the names the query mentions.
const nodeTypes = JSON.parse(readFileSync(join(root, "src/node-types.json"), "utf8")) as Array<{ type: string; named: boolean }>;
const mentioned = (type: string, named: boolean) =>
  named ? new RegExp(`\\(${type}\\b`).test(queryText) : queryText.includes(JSON.stringify(type));
const unmentioned = nodeTypes.filter(t => !mentioned(t.type, t.named)).map(t => (t.named ? t.type : JSON.stringify(t.type)));
console.log(`\nNode types the query never names (${unmentioned.length}):`);
console.log("  " + unmentioned.join(" "));
const unseen = nodeTypes.filter(t => !seen.has(t.type)).map(t => t.type);
if (unseen.length) console.log(`\nNode types that never occur in the sources: ${unseen.join(" ")}`);
