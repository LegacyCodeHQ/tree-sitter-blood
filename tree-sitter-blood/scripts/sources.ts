// What the grammar scripts share: where the Blood sources are and how to list their files.
// `bun run coverage` clones the sources into .sources/.

import { lstatSync, readdirSync } from "node:fs";
import { join } from "node:path";

/** The grammar's folder. */
export const root = join(import.meta.dir, "..");

/** Where `bun run coverage` clones the Blood sources. */
export const cache = join(root, ".sources");

/** Every .blood file under `dir`, skipping .git folders and links. */
export function bloodFiles(dir: string): string[] {
  return readdirSync(dir).flatMap(name => {
    if (name === ".git") return [];
    const path = join(dir, name);
    const stat = lstatSync(path);
    if (stat.isDirectory()) return bloodFiles(path);
    return stat.isFile() && name.endsWith(".blood") ? [path] : [];
  });
}
