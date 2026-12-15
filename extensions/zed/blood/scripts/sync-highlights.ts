// Writes languages/blood/highlights.scm from the grammar's highlight query, renaming captures to
// the names Zed themes style.
//
//   bun run sync-highlights          rewrite the file
//   bun run sync-highlights --check  fail if the file is out of date

import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const root = join(import.meta.dir, "..");
const source = join(root, "../../../tree-sitter-blood/queries/highlights.scm");
const target = join(root, "languages/blood/highlights.scm");

// Zed themes have no styles for these names, so they map to the nearest one Zed has.
// A Map, not an object: a name such as `constructor` must not find Object.prototype members.
const RENAMES = new Map<string, string>(Object.entries({
  "comment.documentation": "comment.doc",
  "keyword.function": "keyword",
  "keyword.modifier": "keyword",
  "keyword.conditional": "keyword",
  "keyword.repeat": "keyword",
  "keyword.return": "keyword",
  "keyword.exception": "keyword",
  "keyword.debug": "keyword",
  "keyword.operator": "keyword",
  "function.call": "function",
  "function.method.call": "function",
  "variable.builtin": "variable.special",
  "module": "type",
  "character": "string",
  "number.float": "number",
}));

export function zedHighlights(query: string): string {
  const body = query.replace(/@([a-z][a-z.]*)/g, (match, name: string) => {
    // Captures used as predicate arguments, such as `(#match? @type …)`, are renamed too.
    const renamed = RENAMES.get(name);
    return renamed ? `@${renamed}` : match;
  });
  return `; Generated from tree-sitter-blood/queries/highlights.scm by \`bun run sync-highlights\`.\n; Edit that file, not this one.\n\n${body}`;
}

if (import.meta.main) {
  const expected = zedHighlights(readFileSync(source, "utf8"));
  if (process.argv.includes("--check")) {
    const actual = readFileSync(target, "utf8");
    if (actual !== expected) {
      console.error("languages/blood/highlights.scm is out of date; run `bun run sync-highlights`.");
      process.exit(1);
    }
  } else {
    writeFileSync(target, expected);
  }
}
