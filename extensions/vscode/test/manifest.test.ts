import { expect, test } from "bun:test";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

const root = join(import.meta.dir, "..");
const read = (path: string) => readFileSync(join(root, path), "utf8");
const manifest = JSON.parse(read("package.json"));

test("the manifest registers Blood files with their configuration and icon", () => {
  const [language] = manifest.contributes.languages;
  expect(language.id).toBe("blood");
  expect(language.extensions).toEqual([".blood"]);
  expect(() => JSON.parse(read(language.configuration))).not.toThrow();
  for (const icon of Object.values<string>(language.icon)) {
    expect(existsSync(join(root, icon))).toBe(true);
    // VS Code shows file icons in their own colors, so the drop uses Blood's red from blood-lang.org.
    expect(read(icon)).toContain('fill="#dc1f3a"');
  }
});

test("the VS Code types are no newer than the VS Code versions the extension supports", () => {
  // vsce refuses to package an extension whose @types/vscode is newer than engines.vscode.
  const engine = manifest.engines.vscode.replace(/^\^/, "");
  const types = manifest.devDependencies["@types/vscode"].replace(/^~/, "");
  expect(types).toBe(engine);
});

test("the bundle the manifest names is what the build writes", () => {
  expect(manifest.main).toBe("./dist/extension.js");
  expect(manifest.scripts.build).toContain("--outfile dist/extension.js");
  expect(manifest.scripts.build).toContain("--external vscode");
});
