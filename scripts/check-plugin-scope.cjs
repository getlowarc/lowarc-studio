#!/usr/bin/env node
// Tests PLG-4a's capability boundary: which files a plugin iframe may read.
//
// This is the check that decides whether a sandboxed plugin can read a file the user never opened,
// so it gets a test of its own rather than being covered by eye. It reads the real function out of
// src/editor/tabs-inspector.js -- no copy to drift out of step with the one that runs.
//
// Run: node scripts/check-plugin-scope.cjs

const fs = require("fs");
const path = require("path");

const SOURCE = path.join(__dirname, "..", "src", "editor", "tabs-inspector.js");
const src = fs.readFileSync(SOURCE, "utf8");

// Lift out pathDirOf + isReadableByIframe by counting braces from the first to the end of the
// second, so the test runs the shipped code rather than a transcription of it.
const start = src.indexOf("function pathDirOf");
if (start === -1) {
  console.error("FAIL  pathDirOf is gone from tabs-inspector.js; PLG-4a's check has moved or been deleted");
  process.exit(1);
}
let depth = 0, closed = 0, end = -1;
for (let i = start; i < src.length; i++) {
  if (src[i] === "{") depth++;
  else if (src[i] === "}") {
    depth--;
    if (depth === 0 && ++closed === 2) { end = i + 1; break; }
  }
}
const { isReadableByIframe } = new Function(src.slice(start, end) + "; return { isReadableByIframe };")();

const BS = String.fromCharCode(92); // a literal backslash, kept out of string escapes on purpose
const claimed = new Set(["C:/proj/models/scene.gltf", "C:/proj/src/main.js"]);

const CASES = [
  [true,  "C:/proj/models/scene.gltf",            "the file the host actually opened"],
  [true,  "C:/proj/models/scene.bin",             "a sibling in the same directory -- what a loose .gltf needs"],
  [true,  "C:/proj/src/main.js",                  "a second claimed file"],
  [true,  "C:/PROJ/MODELS/other.bin",             "same directory, different case: one directory on Windows"],
  [true,  `C:${BS}proj${BS}models${BS}scene.bin`, "backslash separators"],
  [false, "C:/proj/models/tex/wood.png",          "a subdirectory is not 'beside'"],
  [false, "C:/proj/secret.env",                   "the parent directory is not 'beside'"],
  [false, "C:/other/thing.txt",                   "an unrelated directory"],
  [false, "C:/proj/models/../secret.env",         "traversal out of a granted directory"],
  [false, `C:/proj/models/..${BS}secret.env`,     "traversal spelled with a backslash"],
  [false, "scene.bin",                            "a relative path"],
  [false, "",                                     "an empty path"],
  [false, "   ",                                  "whitespace"],
  [false, null,                                   "null"],
  [false, undefined,                              "undefined"],
  [false, 42,                                     "a number"],
  [false, "C:/proj/sneaky.env",                   "what ../sneaky.env RESOLVES to before it gets here"],
  [false, "C:/proj/models/scene.bin",             "a file beside one it was never granted", new Set()],
];

let failures = 0;
for (const [want, wanted, why, set] of CASES) {
  const got = isReadableByIframe(wanted, set || claimed);
  if (got !== want) {
    console.error(`FAIL  expected ${want} for ${JSON.stringify(wanted)} -- ${why}`);
    failures++;
  }
}

console.log(`${CASES.length} plugin-scope case(s) checked (PLG-4a)`);
if (failures) {
  console.error(`\n${failures} failure(s)`);
  process.exit(1);
}
console.log("ok");
