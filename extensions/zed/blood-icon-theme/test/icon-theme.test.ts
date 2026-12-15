import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const root = join(import.meta.dir, "..");
const read = (path: string) => readFileSync(join(root, path), "utf8");

test("the manifest names an icon theme extension", () => {
  const manifest = read("extension.toml");
  // Zed's registry asks icon theme extensions to end in -icon-theme or -icons.
  expect(manifest).toMatch(/^id = "blood-icon-theme"$/m);
  expect(manifest).toMatch(/^version = "0\.0\.1"$/m);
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
