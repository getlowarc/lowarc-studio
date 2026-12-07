#!/usr/bin/env node
// Checks the UI icon sheet (src/ui-icons-shared.js, rulebook ICO-2).
//
// Three things, all of which have gone wrong in this codebase before the sheet existed:
//   1. Every icon is well-formed, non-empty, and drawn on the 16-unit grid.
//   2. Every outline icon uses the one house stroke width, so the set cannot drift apart again.
//   3. Every icon name a caller asks for actually exists, so a rename cannot silently blank a
//      toolbar (iconSvg returns "" for an unknown name, on purpose, which is safe but silent).
//
// Run: node scripts/check-ui-icons.cjs

const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..");
const sheet = require(path.join(ROOT, "src", "ui-icons-shared.js"));
const { ICONS, STROKE, iconSvg } = sheet;

let failures = 0;
function fail(msg) {
  console.error("FAIL  " + msg);
  failures++;
}

// 1. Shape of every icon.
const names = Object.keys(ICONS);
if (names.length === 0) fail("the sheet is empty");

for (const name of names) {
  const markup = ICONS[name];

  if (typeof markup !== "string" || markup.trim() === "") {
    fail(`${name}: empty`);
    continue;
  }
  if (/<svg/i.test(markup)) {
    fail(`${name}: contains an <svg> wrapper; the sheet holds inner markup only`);
  }
  if (/\sviewBox=/i.test(markup)) {
    fail(`${name}: sets its own viewBox; the wrapper owns that`);
  }
  // Tags balance. Every element in the sheet is self-closing, so count openers against "/>".
  const openers = (markup.match(/<(path|circle|rect|line|polygon|polyline|ellipse|g)\b/g) || []).length;
  const selfClosed = (markup.match(/\/>/g) || []).length;
  if (openers === 0) fail(`${name}: no drawable element`);
  if (openers !== selfClosed) {
    fail(`${name}: ${openers} element(s) but ${selfClosed} self-closing tag(s)`);
  }
  // Colour comes from the text colour, never baked in (rulebook COL-1, ICO-1).
  if (/(?:stroke|fill)="(?!none|currentColor)[^"]+"/.test(markup)) {
    const bad = markup.match(/(?:stroke|fill)="(?!none|currentColor)[^"]+"/)[0];
    fail(`${name}: hardcoded colour (${bad}); use currentColor`);
  }

  // 2. One house stroke width.
  for (const m of markup.matchAll(/stroke-width="([^"]+)"/g)) {
    if (Number(m[1]) !== STROKE) {
      fail(`${name}: stroke-width ${m[1]}, house width is ${STROKE}`);
    }
  }

  // Geometry stays on the 16-unit grid. Catches an icon pasted in at 24x24, which is how the
  // music icon arrived.
  for (const m of markup.matchAll(/\b(?:cx|cy|x|y|width|height)="([\d.]+)"/g)) {
    if (Number(m[1]) > 16) fail(`${name}: coordinate ${m[1]} is off the 16-unit grid`);
  }

  // The wrapper is built correctly.
  const svg = iconSvg(name, { size: 12, cls: "x" });
  if (!svg.startsWith('<svg viewBox="0 0 16 16"')) fail(`${name}: wrapper lost its viewBox`);
  if (!svg.endsWith("</svg>")) fail(`${name}: wrapper not closed`);
}

// An unknown name must stay silent-but-empty rather than throwing, since a panel drawing a
// toolbar should lose one icon, not fail to render.
if (sheet.iconMarkup("definitely-not-an-icon") !== "") {
  fail("an unknown name should return an empty string");
}

// 3. Every name asked for exists. Scans the app for lowarcIcon("name") / lowarcIconElement("name")
// / lowarcIconMarkup("name") and checks each against the sheet.
const skip = /node_modules|[\\/](vs|vendor|seti-icons|target|\.git|dist)[\\/]/;
const files = [];
(function walk(dir) {
  if (!fs.existsSync(dir)) return;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const f = path.join(dir, e.name);
    if (skip.test(f + path.sep)) continue;
    if (e.isDirectory()) walk(f);
    else if (/\.(html|js)$/.test(e.name)) files.push(f);
  }
})(path.join(ROOT, "src"));
(function walk(dir) {
  if (!fs.existsSync(dir)) return;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const f = path.join(dir, e.name);
    if (skip.test(f + path.sep)) continue;
    if (e.isDirectory()) walk(f);
    else if (/\.(html|js)$/.test(e.name)) files.push(f);
  }
})(path.join(ROOT, "plugins"));

let callSites = 0;
for (const f of files) {
  if (path.basename(f) === "ui-icons-shared.js") continue;
  const src = fs.readFileSync(f, "utf8");
  const rel = path.relative(ROOT, f).split(path.sep).join("/");
  for (const re of [/lowarcIcon(?:Element|Markup)?\(\s*["'`]([^"'`]+)["'`]/g, /data-icon="([^"]+)"/g]) {
    for (const m of src.matchAll(re)) {
      callSites++;
      if (!Object.prototype.hasOwnProperty.call(ICONS, m[1])) {
        const line = src.slice(0, m.index).split("\n").length;
        fail(`${rel}:${line} asks for icon "${m[1]}", which is not in the sheet`);
      }
    }
  }
}

console.log(`${names.length} icons, ${callSites} call site(s) checked`);
if (failures) {
  console.error(`\n${failures} failure(s)`);
  process.exit(1);
}
console.log("ok");
