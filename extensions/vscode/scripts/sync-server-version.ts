// Sets SERVER_VERSION in src/server.ts to blood-language-server's version in its Cargo.toml, so the
// extension downloads the server release tagged blood-language-server/v<version>.
//
//   bun run sync-server-version          rewrite src/server.ts
//   bun run sync-server-version --check  fail if src/server.ts is out of date

import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const root = join(import.meta.dir, "..");
const cargo = readFileSync(join(root, "../../blood-language-server/Cargo.toml"), "utf8");
const version = /^version = "([^"]+)"$/m.exec(cargo)?.[1];
if (!version) throw new Error("blood-language-server/Cargo.toml has no version");

const target = join(root, "src/server.ts");
const source = readFileSync(target, "utf8");
const pattern = /^export const SERVER_VERSION = "[^"]*";$/m;
if (!pattern.test(source)) throw new Error("src/server.ts has no SERVER_VERSION constant");
const updated = source.replace(pattern, `export const SERVER_VERSION = "${version}";`);

if (process.argv.includes("--check")) {
  if (updated !== source) {
    console.error(`src/server.ts does not download server ${version}; run \`bun run sync-server-version\``);
    process.exit(1);
  }
} else if (updated !== source) {
  writeFileSync(target, updated);
  console.log(`src/server.ts now downloads server ${version}`);
}
