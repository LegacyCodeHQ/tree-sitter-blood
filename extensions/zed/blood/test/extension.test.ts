import { expect, test } from "bun:test";
import { execFileSync } from "node:child_process";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import Parser from "tree-sitter";
import Blood from "@legacycodehq/tree-sitter-blood";
import { zedHighlights } from "../scripts/sync-highlights.ts";

const zed = join(import.meta.dir, "..");
const repo = join(zed, "../../..");
const language = join(zed, "languages/blood");
const read = (path: string) => readFileSync(join(zed, path), "utf8");

function pinnedCommit(): string {
  const commit = /^commit = "([0-9a-f]{40})"$/m.exec(read("extension.toml"))?.[1];
  if (!commit) throw new Error("extension.toml must pin the grammar to a full commit");
  return commit;
}

/** The grammar's folder at the pinned commit. */
function pinnedPath(): string {
  return /^path = "([^"]+)"$/m.exec(read("extension.toml"))?.[1] ?? ".";
}

test("the manifest pins the grammar", () => {
  const manifest = read("extension.toml");
  // Zed's registry asks for an ID like the language's name, without "zed" or "extension".
  expect(manifest).toMatch(/^id = "blood"$/m);
  expect(manifest).toMatch(/^name = "Blood"$/m);
  expect(manifest).toMatch(/^\[grammars\.blood\]$/m);
  expect(manifest).toMatch(/^path = "tree-sitter-blood"$/m);
  pinnedCommit();
  const config = read("languages/blood/config.toml");
  expect(config).toMatch(/^grammar = "blood"$/m);
  expect(config).toMatch(/^path_suffixes = \["blood"\]$/m);
});

test("the manifest starts the language server for Blood files", () => {
  const manifest = read("extension.toml");
  expect(manifest).toMatch(/^\[language_servers\.blood-language-server\]$/m);
  expect(manifest).toMatch(/^languages = \["Blood"\]$/m);
  const source = read("src/lib.rs");
  expect(source).toContain('const SERVER: &str = "blood-language-server";');
  expect(source).toContain("worktree.which(SERVER)");
});

test("the pinned commit has the node types the queries were written against", () => {
  // Queries compile against the working grammar below; a stale pin would hide a mismatch.
  const pinned = execFileSync("git", ["show", `${pinnedCommit()}:${pinnedPath()}/src/node-types.json`], { cwd: repo, encoding: "utf8" });
  const current = readFileSync(join(repo, "tree-sitter-blood/src/node-types.json"), "utf8");
  expect(pinned).toBe(current);
});

test("every Zed query compiles against the grammar", () => {
  for (const file of readdirSync(language).filter(name => name.endsWith(".scm"))) {
    expect(() => new Parser.Query(Blood as any, readFileSync(join(language, file), "utf8"))).not.toThrow();
  }
});

test("the Zed highlights match the grammar's highlights", () => {
  const source = readFileSync(join(repo, "tree-sitter-blood/queries/highlights.scm"), "utf8");
  expect(read("languages/blood/highlights.scm")).toBe(zedHighlights(source));
});

test("the outline lists declarations", () => {
  const source = [
    "namespace thorn;",
    "struct Problem { message: str }",
    "fn ok(rc: i32) needs { Sys } fails { Problem } {}",
    'test "pcre invalid backreferences are refused cleanly" {}',
  ].join("\n");
  const parser = new Parser();
  parser.setLanguage(Blood as any);
  const query = new Parser.Query(Blood as any, read("languages/blood/outline.scm"));
  const names = query.captures(parser.parse(source).rootNode).filter(c => c.name === "name").map(c => c.node.text);
  expect(names).toEqual(["thorn", "Problem", "ok", '"pcre invalid backreferences are refused cleanly"']);
});

test("the extension downloads every platform the release workflow builds", () => {
  // The workflow names archives blood-language-server-<target>; the extension must ask for the same.
  const workflow = readFileSync(join(repo, ".github/workflows/blood-language-server-release.yml"), "utf8");
  const built = [...workflow.matchAll(/target: ([a-z0-9_-]+) \}/g)].map(m => m[1]).sort();
  const source = read("src/lib.rs");
  const asked = [...source.matchAll(/=> "([a-z0-9_]+-[a-z0-9_-]+)",/g)].map(m => m[1]).sort();
  expect(built.length).toBe(5);
  expect(asked).toEqual(built);
  expect(source).toContain('"LegacyCodeHQ/tree-sitter-blood"');
});

test("the extension downloads the server release matching the server's version", () => {
  // Pinning the release by tag keeps downloads off releases of the repository's other projects.
  const cargo = readFileSync(join(repo, "blood-language-server/Cargo.toml"), "utf8");
  const version = /^version = "([^"]+)"$/m.exec(cargo)?.[1];
  const source = read("src/lib.rs");
  expect(source).toContain(`const SERVER_VERSION: &str = "${version}";`);
  expect(source).toContain('format!("{SERVER}/v{SERVER_VERSION}")');
  expect(source).not.toContain("latest_github_release");
});
