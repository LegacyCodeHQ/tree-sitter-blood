// Parses every Blood file in the pinned sources and reports how much the grammar recognizes.
//
//   bun run coverage            summary per source
//   bun run coverage --files    also list each file, worst first
//
// The sources are cloned into .sources/ at the commits the README names.

import { existsSync, lstatSync, readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";

const SOURCES = [
  { name: "thorn", url: "https://github.com/anomalyco/thorn.git", commit: "e651075e31c20bc87c402102bf022fc34927e4a2", dir: "." },
  { name: "psychoscript", url: "https://github.com/anomalyco/psychoscript.git", commit: "b0457eb710dd5cb78836fdbbce3c3bd837646437", dir: "blood" },
];

const root = join(import.meta.dir, "..");
const cache = join(root, ".sources");

function run(cmd: string[], cwd = root) {
  const result = Bun.spawnSync(cmd, { cwd, stdout: "pipe", stderr: "pipe" });
  return { ok: result.exitCode === 0, out: result.stdout.toString(), err: result.stderr.toString() };
}

function checkout(source: (typeof SOURCES)[number]) {
  const dest = join(cache, source.name);
  if (existsSync(join(dest, ".git")) && run(["git", "rev-parse", "HEAD"], dest).out.trim() === source.commit) return dest;
  console.error(`fetching ${source.name} at ${source.commit.slice(0, 7)}`);
  run(["mkdir", "-p", dest]);
  run(["git", "init", "-q"], dest);
  for (const cmd of [
    ["git", "fetch", "-q", "--depth", "1", source.url, source.commit],
    ["git", "checkout", "-q", "FETCH_HEAD"],
  ]) {
    const result = run(cmd, dest);
    if (!result.ok) throw new Error(`${cmd.join(" ")}: ${result.err}`);
  }
  return dest;
}

function bloodFiles(dir: string): string[] {
  return readdirSync(dir).flatMap(name => {
    if (name === ".git") return [];
    const path = join(dir, name);
    const stat = lstatSync(path);
    if (stat.isDirectory()) return bloodFiles(path);
    if (!stat.isFile()) return [];
    return name.endsWith(".blood") ? [path] : [];
  });
}

type Node = { type: string; start: [number, number]; end: [number, number]; children: Node[]; hasError: boolean };

// Reads the CLI's tree: `(type [row, column] - [row, column] children...)`, where a child may carry
// a `field:` prefix and a missing token prints as `(MISSING "}" [..] - [..])`.
function parseTree(text: string): Node {
  let i = 0;
  const skipSpace = () => { while (i < text.length && /\s/.test(text[i])) i++; };
  const point = (): [number, number] => {
    const match = /^\[(\d+), (\d+)\]/.exec(text.slice(i, i + 40))!;
    i += match[0].length;
    return [Number(match[1]), Number(match[2])];
  };
  const node = (): Node => {
    i++; // (
    let type = /^[^\s\[()]+/.exec(text.slice(i, i + 200))![0];
    i += type.length;
    skipSpace();
    if (type === "MISSING" && text[i] !== "[") {
      // The missing token's name, quoted when anonymous.
      if (text[i] === '"') { i++; while (text[i] !== '"') i += text[i] === "\\" ? 2 : 1; i++; }
      else while (!/\s/.test(text[i])) i++;
      skipSpace();
    }
    const start = point();
    skipSpace(); i++; skipSpace(); // -
    const end = point();
    const children: Node[] = [];
    for (skipSpace(); text[i] !== ")"; skipSpace()) {
      if (text[i] === "(") children.push(node());
      else while (!/[\s(]/.test(text[i])) i++; // a `field:` label
    }
    i++; // )
    const hasError = type === "ERROR" || type === "MISSING" || children.some(c => c.hasError);
    return { type, start, end, children, hasError };
  };
  skipSpace();
  return node();
}

// A node counts as recognized only when nothing inside it failed to parse. Error recovery builds
// partial nodes, such as one declaration spanning a whole file, so a node with an error inside
// counts for nothing, except for comments, which lex the same way anywhere. List nodes are
// checked member by member instead, so one bad member does not hide the rest.
const EXTRAS = new Set(["comment", "doc_comment"]);
const LISTS = new Set(["source_file", "field_declaration_list", "block"]);

// The CLI caches the compiled parser and can reuse one built from another checkout, so the first
// parse of each run rebuilds it from src/.
let rebuild = true;

function measure(path: string) {
  const bytes = readFileSync(path);
  const lineStarts = [0];
  bytes.forEach((byte, i) => byte === 10 && lineStarts.push(i + 1));
  const offset = ([row, column]: [number, number]) => (lineStarts[row] ?? bytes.length) + column;

  // The tree's lines start with "(" or indentation; a summary line naming the file follows it.
  const output = run([join(root, "node_modules/.bin/tree-sitter"), "parse", ...(rebuild ? ["--rebuild"] : []), path]).out;
  rebuild = false;
  const tree = parseTree(output.split("\n").filter(line => /^[\s(]/.test(line)).join("\n"));

  const recognized = new Uint8Array(bytes.length);
  const mark = (node: Node) => recognized.fill(1, offset(node.start), offset(node.end));
  const markComments = (node: Node) => EXTRAS.has(node.type) ? mark(node) : node.children.forEach(markComments);
  const visit = (node: Node) => {
    if (!node.hasError || EXTRAS.has(node.type)) mark(node);
    else if (LISTS.has(node.type)) node.children.forEach(visit);
    else markComments(node);
  };
  visit(tree);

  let code = 0;
  let count = 0;
  bytes.forEach((byte, i) => {
    if (byte === 32 || (byte >= 9 && byte <= 13)) return;
    code++;
    count += recognized[i];
  });
  // The tree prints a MISSING node as an ordinary zero-width node; only the summary line after it
  // names it, so a file with one is not clean even when every byte is recognized.
  const summaryHasError = output.split("\n").some(line => !/^[\s(]/.test(line) && /\((ERROR|MISSING)/.test(line));
  return { path, code, recognized: count, clean: !tree.hasError && !summaryHasError };
}

const percent = (part: number, whole: number) => `${whole ? ((100 * part) / whole).toFixed(1) : "100.0"}%`;
const results = SOURCES.map(source => {
  const dir = join(checkout(source), source.dir);
  return { source, files: bloodFiles(dir).map(measure) };
});

for (const { source, files } of results) {
  const code = files.reduce((sum, f) => sum + f.code, 0);
  const recognized = files.reduce((sum, f) => sum + f.recognized, 0);
  const clean = files.filter(f => f.clean).length;
  console.log(`${source.name.padEnd(13)} ${String(clean).padStart(3)}/${files.length} files parse cleanly, ${percent(recognized, code).padStart(6)} of code recognized`);
}

if (process.argv.includes("--files")) {
  const all = results.flatMap(r => r.files).sort((a, b) => a.recognized / a.code - b.recognized / b.code);
  console.log();
  for (const f of all) console.log(`${percent(f.recognized, f.code).padStart(6)}  ${relative(cache, f.path)}`);
}
