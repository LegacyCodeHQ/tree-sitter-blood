import { expect, test } from "bun:test";
import { execFileSync } from "node:child_process";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import Parser from "tree-sitter";
import Blood from "@legacycodehq/tree-sitter-blood";
import { zedHighlights } from "../scripts/sync-highlights.ts";

const zed = join(import.meta.dir, "..");
const repo = join(zed, "../..");
const language = join(zed, "languages/blood");
const read = (path: string) => readFileSync(join(zed, path), "utf8");

function pinnedCommit(): string {
  const commit = /^commit = "([0-9a-f]{40})"$/m.exec(read("extension.toml"))?.[1];
  if (!commit) throw new Error("extension.toml must pin the grammar to a full commit");
  return commit;
}

test("the manifest pins the grammar in grammar/", () => {
  const manifest = read("extension.toml");
  // Zed's registry asks for an ID like the language's name, without "zed" or "extension".
  expect(manifest).toMatch(/^id = "blood"$/m);
  expect(manifest).toMatch(/^name = "Blood"$/m);
  expect(manifest).toMatch(/^\[grammars\.blood\]$/m);
  expect(manifest).toMatch(/^path = "grammar"$/m);
  pinnedCommit();
  const config = read("languages/blood/config.toml");
  expect(config).toMatch(/^grammar = "blood"$/m);
  expect(config).toMatch(/^path_suffixes = \["blood"\]$/m);
});

test("the manifest starts the language server for Blood files", () => {
  const manifest = read("extension.toml");
  expect(manifest).toMatch(/^\[language_servers\.blood-language-server\]$/m);
  expect(manifest).toMatch(/^languages = \["Blood"\]$/m);
  expect(read("src/lib.rs")).toContain('which("blood-language-server")');
});

test("the pinned commit has the node types the queries were written against", () => {
  // Queries compile against the working grammar below; a stale pin would hide a mismatch.
  const pinned = execFileSync("git", ["show", `${pinnedCommit()}:grammar/src/node-types.json`], { cwd: repo, encoding: "utf8" });
  const current = readFileSync(join(repo, "grammar/src/node-types.json"), "utf8");
  expect(pinned).toBe(current);
});

test("every Zed query compiles against the grammar", () => {
  for (const file of readdirSync(language).filter(name => name.endsWith(".scm"))) {
    expect(() => new Parser.Query(Blood as any, readFileSync(join(language, file), "utf8"))).not.toThrow();
  }
});

test("the Zed highlights match the grammar's highlights", () => {
  const source = readFileSync(join(repo, "grammar/queries/highlights.scm"), "utf8");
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

test("the icon themes keep Zed's default icons and add the Blood drop", () => {
  const themes = JSON.parse(read("icon_themes/blood.json")).themes;
  expect(themes.map((t: { appearance: string }) => t.appearance)).toEqual(["dark", "light"]);
  for (const theme of themes) {
    expect(theme.file_suffixes.blood).toBe("blood");
    // Without Zed's own suffix list every other file would get the generic icon.
    expect(theme.file_suffixes.rs).toBe("rust");
    expect(Object.keys(theme.file_suffixes).length).toBeGreaterThan(100);
    const icon = read(theme.file_icons.blood.path);
    expect(icon).toContain('viewBox="0 0 16 16"');
    // Zed does not tint icon-theme images, so the drop must not be black.
    expect(icon).not.toContain('fill="black"');
  }
});
