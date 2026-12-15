// A Tree-sitter parser for Blood, from the grammar's Node binding. Rebuild the binding after
// changing the grammar (`npx node-gyp rebuild`).

import Parser from "tree-sitter";
import Blood from "../bindings/node/index.js";

export { Parser, Blood };

export const parser = new Parser();
parser.setLanguage(Blood as any);
