// Sets SERVER_VERSION in src/lib.rs to blood-language-server's version in its Cargo.toml, so the
// extension downloads the server release tagged blood-language-server/v<version>.
//
//   bun run sync-server-version          rewrite src/lib.rs
//   bun run sync-server-version --check  fail if src/lib.rs is out of date

import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const root = join(import.meta.dir, "..");
const cargo = readFileSync(join(root, "../../../blood-language-server/Cargo.toml"), "utf8");
const version = /^version = "([^"]+)"$/m.exec(cargo)?.[1];
if (!version) throw new Error("blood-language-server/Cargo.toml has no version");

const target = join(root, "src/lib.rs");
const source = readFileSync(target, "utf8");
const pattern = /^const SERVER_VERSION: &str = "[^"]*";$/m;
if (!pattern.test(source)) throw new Error("src/lib.rs has no SERVER_VERSION constant");
const updated = source.replace(pattern, `const SERVER_VERSION: &str = "${version}";`);

if (process.argv.includes("--check")) {
  if (updated !== source) {
    console.error(`src/lib.rs does not download server ${version}; run \`bun run sync-server-version\``);
    process.exit(1);
  }
} else if (updated !== source) {
  writeFileSync(target, updated);
  console.log(`src/lib.rs now downloads server ${version}`);
}
