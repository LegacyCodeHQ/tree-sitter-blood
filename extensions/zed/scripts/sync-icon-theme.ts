// Writes icon_themes/blood.json: Zed's default icon theme plus the Blood drop for `.blood` files.
//
//   bun run sync-icon-theme
//
// Zed maps a file to an icon through the selected theme's own suffix and stem lists, so a theme
// that listed only `.blood` would give every other file the generic icon. This copies the default
// theme's lists from Zed's source at ZED_COMMIT and adds `blood`. Zed takes the icons for the
// copied keys from its default theme.
//
// Zed draws icon-theme SVGs as images in their own colors rather than tinting them, so there is
// a dark and a light variant, each with the muted icon color of Zed's One Dark or One Light.

import { writeFileSync } from "node:fs";
import { join } from "node:path";

const ZED_COMMIT = "1d956f3a7bbf4c3cb781751631774b95bd1e5970";
const SOURCE = `https://raw.githubusercontent.com/zed-industries/zed/${ZED_COMMIT}/crates/theme/src/icon_theme.rs`;

function table(source: string, name: string): Record<string, string> {
  const start = source.indexOf(`const ${name}`);
  const body = source.slice(start, source.indexOf("];", start));
  const byKey: Record<string, string> = {};
  for (const [, key, list] of body.matchAll(/\(\s*"([^"]+)"\s*,\s*&\[([^\]]*)\]\s*\)/g)) {
    for (const [, association] of list.matchAll(/"([^"]*)"/g)) byKey[association] = key;
  }
  if (Object.keys(byKey).length === 0) throw new Error(`no entries found for ${name}`);
  return byKey;
}

const source = await (await fetch(SOURCE)).text();
const variant = (appearance: "dark" | "light", name: string) => ({
  name,
  appearance,
  file_stems: table(source, "FILE_STEMS_BY_ICON_KEY"),
  file_suffixes: { ...table(source, "FILE_SUFFIXES_BY_ICON_KEY"), blood: "blood" },
  file_icons: { blood: { path: `./icons/blood-${appearance}.svg` } },
});
const theme = {
  $schema: "https://zed.dev/schema/icon_themes/v0.3.0.json",
  name: "Blood",
  author: "Legacy Code Headquarters (OPC) Private Limited",
  themes: [variant("dark", "Zed (Default) with Blood"), variant("light", "Zed (Default) with Blood Light")],
};
writeFileSync(join(import.meta.dir, "../icon_themes/blood.json"), JSON.stringify(theme, null, 2) + "\n");
