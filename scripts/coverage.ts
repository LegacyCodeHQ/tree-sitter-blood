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

const NODE = /\((ERROR|MISSING|[A-Za-z_][\w]*)[^[(]*\[(\d+), (\d+)\] - \[(\d+), (\d+)\]/g;

// Counts the non-whitespace bytes inside ERROR nodes. Error recovery builds partial nodes there,
// such as one dotted name spanning a whole file, so only comments inside an ERROR count as
// recognized: they are lexed the same way wherever they appear.
const EXTRAS = new Set(["comment", "doc_comment"]);

function measure(path: string) {
  const bytes = readFileSync(path);
  const lineStarts = [0];
  bytes.forEach((byte, i) => byte === 10 && lineStarts.push(i + 1));
  const offset = (row: string, column: string) => (lineStarts[Number(row)] ?? bytes.length) + Number(column);

  // The tree's lines start with "(" or indentation; a summary line naming the file follows it.
  const output = run([join(root, "node_modules/.bin/tree-sitter"), "parse", path]).out;
  const tree = output.split("\n").filter(line => /^[\s(]/.test(line)).join("\n");
  const inError = new Uint8Array(bytes.length);
  const nodes = [...tree.matchAll(NODE)];
  const missing = nodes.filter(([, type]) => type === "MISSING").length;
  for (const [, type, r1, c1, r2, c2] of nodes) {
    if (type === "ERROR") inError.fill(1, offset(r1, c1), offset(r2, c2));
  }
  for (const [, type, r1, c1, r2, c2] of nodes) {
    if (EXTRAS.has(type)) inError.fill(0, offset(r1, c1), offset(r2, c2));
  }

  let code = 0;
  let unrecognized = 0;
  bytes.forEach((byte, i) => {
    if (byte === 32 || (byte >= 9 && byte <= 13)) return;
    code++;
    unrecognized += inError[i];
  });
  const clean = unrecognized === 0 && missing === 0;
  return { path, code, recognized: code - unrecognized, clean };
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
