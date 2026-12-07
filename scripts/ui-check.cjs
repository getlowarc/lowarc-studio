#!/usr/bin/env node
// Checks the rules in docs/ui-rulebook.md that are marked [auto]:
//
//   COL-1  colour comes from var(--token), outside the three files allowed literals
//   TYP-1  four font sizes and no others
//   SHP-1  two radii, 4px and 8px
//   SHP-2  50% only on a square element
//   SHP-3  no pills
//   BUT-2  an intent stands alone or pairs with btn-ghost; never a dead non-ghost tier
//   BUT-5  the three button sizes match their table
//   POP-5  alert/confirm/prompt are never called
//   STA-4  every state class carries an is- or has- prefix
//
// and STA-5, which is not marked [auto] but is just as mechanical: state is a class, never an
// inline style and never the `hidden` attribute.
//
// Run: node scripts/ui-check.cjs

const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..");
const rel = (f) => path.relative(ROOT, f).split(path.sep).join("/");

// Vendored code is somebody else's and is not held to this rulebook. Monaco alone would otherwise
// drown every rule below in thousands of hits.
const SKIP = /(^|\/)(node_modules|dist|target|vendor|monaco|seti-icons)(\/|$)/;

// "Where things live" in the rulebook: these three reach plugins or set the palette itself, and
// are the only places a colour literal is allowed to appear.
const COLOUR_LITERALS_OK = new Set([
  "src/style.css",
  "src/theme.js",
  "src/primitives-shared.css",
]);

let failures = 0;
const found = [];
let quiet = false;
const fail = (where, rule, msg) => {
  found.push({ where, rule, msg });
  if (!quiet) console.error(`FAIL  ${where}  [${rule}] ${msg}`);
  failures++;
};

// ---------- source collection ----------

const files = [];
(function walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const f = path.join(dir, e.name);
    if (SKIP.test(rel(f))) continue;
    if (e.isDirectory()) walk(f);
    else if (/\.(css|html|js)$/.test(e.name)) files.push(f);
  }
})(path.join(ROOT, "src"));
(function walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const f = path.join(dir, e.name);
    if (SKIP.test(rel(f))) continue;
    if (e.isDirectory()) walk(f);
    else if (/\.(css|html|js)$/.test(e.name)) files.push(f);
  }
})(path.join(ROOT, "plugins"));
files.sort();

// Blank out comments while keeping every byte in place, so offsets still map to line numbers.
// The false positive this exists to stop is real: an earlier hand audit flagged four alert()
// calls that were a comment in explorer.js saying there are none.
function blankComments(text, { js }) {
  let out = text.split("");
  let i = 0;
  const n = text.length;
  let str = null; // '"' | "'" | '`'
  while (i < n) {
    const c = text[i];
    const next = text[i + 1];
    if (str) {
      if (c === "\\") { i += 2; continue; }
      if (c === str) str = null;
      i++;
      continue;
    }
    if (js && (c === '"' || c === "'" || c === "`")) { str = c; i++; continue; }
    if (c === "/" && next === "*") {
      let j = text.indexOf("*/", i + 2);
      if (j === -1) j = n; else j += 2;
      for (let k = i; k < j; k++) if (out[k] !== "\n") out[k] = " ";
      i = j;
      continue;
    }
    if (js && c === "/" && next === "/") {
      let j = text.indexOf("\n", i);
      if (j === -1) j = n;
      for (let k = i; k < j; k++) out[k] = " ";
      i = j;
      continue;
    }
    i++;
  }
  return out.join("");
}

const lineAt = (text, index) => text.slice(0, index).split("\n").length;

// ---------- CSS block parsing ----------
// Walks braces rather than regexing rules, so a declaration is always read with the selector it
// belongs to. BUT-5 and SHP-2 both need that: one checks a named block's declarations, the other
// needs width/height from the same block as the radius.
function parseBlocks(css, baseOffset = 0) {
  const blocks = [];
  let i = 0, selStart = 0, depth = 0, blockStart = 0, selector = "";
  while (i < css.length) {
    const c = css[i];
    if (c === "{") {
      if (depth === 0) {
        selector = css.slice(selStart, i).trim();
        blockStart = i + 1;
      }
      depth++;
    } else if (c === "}") {
      depth--;
      if (depth === 0) {
        const body = css.slice(blockStart, i);
        if (/^@(media|supports|layer|container)/.test(selector)) {
          blocks.push(...parseBlocks(body, baseOffset + blockStart));
        } else if (!selector.startsWith("@")) {
          blocks.push({ selector, body, offset: baseOffset + blockStart });
        }
        selStart = i + 1;
      }
    }
    i++;
  }
  return blocks;
}

function declarations(block) {
  const out = [];
  for (const m of block.body.matchAll(/([-a-zA-Z]+)\s*:\s*([^;}]+)/g)) {
    out.push({ prop: m[1].toLowerCase(), value: m[2].trim(), index: block.offset + m.index });
  }
  return out;
}

// Pull every stylesheet-ish chunk out of a file: a .css file whole, each <style> block in HTML,
// and each style="..." attribute (which the rulebook treats as CSS that happens to live inline).
function cssChunks(file, text) {
  const chunks = [];
  if (file.endsWith(".css")) {
    chunks.push({ css: text, offset: 0, inline: false });
    return chunks;
  }
  for (const m of text.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)) {
    chunks.push({ css: m[1], offset: m.index + m[0].indexOf(m[1]), inline: false });
  }
  for (const m of text.matchAll(/style\s*=\s*"([^"]*)"/g)) {
    chunks.push({ css: `x{${m[1]}}`, offset: m.index, inline: true, raw: m[1] });
  }
  return chunks;
}

// ---------- COL-1 ----------

const NAMED = new Set(["red","blue","green","yellow","orange","purple","pink","brown","gray","grey",
  "black","white","cyan","magenta","lime","navy","teal","olive","maroon","silver","gold","beige",
  "coral","crimson","indigo","ivory","khaki","lavender","salmon","tan","violet","wheat","aqua","fuchsia"]);
const COLOUR_PROPS = /^(color|background|background-color|border|border-[a-z]+|border-[a-z]+-color|outline|outline-color|fill|stroke|box-shadow|text-shadow|caret-color|accent-color|text-decoration-color|column-rule|column-rule-color)$/;

function checkColour(file, chunk, blocks) {
  if (COLOUR_LITERALS_OK.has(rel(file))) return;
  for (const b of blocks) {
    for (const d of declarations(b)) {
      // COL-2: a literal behind a token is allowed. Strip var() fallbacks before looking.
      const v = d.value.replace(/var\([^)]*\)/g, "");
      let hit = null;
      const hex = v.match(/#[0-9a-fA-F]{3,8}\b/);
      if (hex) hit = hex[0];
      const fn = v.match(/\b(rgba?|hsla?)\s*\(/);
      if (!hit && fn) hit = fn[1] + "()";
      if (!hit && COLOUR_PROPS.test(d.prop)) {
        for (const w of v.toLowerCase().match(/[a-z]+/g) || []) {
          if (NAMED.has(w)) { hit = w; break; }
        }
      }
      if (hit) {
        fail(`${rel(file)}:${lineAt(chunk.text, d.index)}`, "COL-1",
          `${d.prop}: ${hit} -- colour comes from var(--token)`);
      }
    }
  }
}

// ---------- TYP-1 ----------

const SIZES = new Set(["11px", "12px", "14px", "20px"]);

function checkType(file, chunk, blocks, exempt) {
  for (const b of blocks) {
    for (const d of declarations(b)) {
      if (d.prop !== "font-size") continue;
      const v = d.value.trim();
      if (SIZES.has(v)) continue;
      if (/^(inherit|initial|unset|revert|var\(|calc\(|1?em|100%)/.test(v)) continue;
      const line = lineAt(chunk.text, d.index);
      if (exempt("TYP-1", line)) continue;
      fail(`${rel(file)}:${line}`, "TYP-1",
        `font-size: ${v} -- the four sizes are 11px, 12px, 14px, 20px`);
    }
  }
}

// ---------- SHP-1 / SHP-2 / SHP-3 ----------

function checkShape(file, chunk, blocks, exempt) {
  for (const b of blocks) {
    const decls = declarations(b);
    const get = (p) => { const d = decls.filter((x) => x.prop === p).pop(); return d && d.value.trim(); };
    const width = get("width"), height = get("height");
    const square = width && height && width === height;

    for (const d of decls) {
      if (!/^border(-[a-z]+)?-radius$/.test(d.prop) && d.prop !== "border-radius") continue;
      const line = lineAt(chunk.text, d.index);
      for (const part of d.value.split("/")[0].trim().split(/\s+/)) {
        if (/^var\(|^calc\(|^inherit$|^initial$|^unset$/.test(part)) continue;
        if (part === "0" || part === "0px") continue;
        if (part === "50%") {
          // SHP-2. Squareness is only knowable when the same block sets both sides; say so
          // rather than pretend either way.
          if (square) continue;
          if (exempt("SHP-2", line)) continue;
          fail(`${rel(file)}:${line}`, "SHP-2",
            `${d.prop}: 50% on "${b.selector}", which does not set width and height to the same value here -- 50% is for a circle`);
          continue;
        }
        const px = /^(\d+(?:\.\d+)?)px$/.exec(part);
        if (!px) {
          if (!exempt("SHP-1", line)) {
            fail(`${rel(file)}:${line}`, "SHP-1", `${d.prop}: ${part} -- the two radii are 4px and 8px`);
          }
          continue;
        }
        const n = Number(px[1]);
        if (n >= 100) {
          if (!exempt("SHP-3", line)) {
            fail(`${rel(file)}:${line}`, "SHP-3", `${d.prop}: ${part} -- no pills`);
          }
        } else if (n !== 4 && n !== 8) {
          if (!exempt("SHP-1", line)) {
            fail(`${rel(file)}:${line}`, "SHP-1", `${d.prop}: ${part} -- the two radii are 4px and 8px`);
          }
        }
      }
    }
  }
}

// ---------- BUT-5 ----------

const BTN = {
  ".btn-sm": { padding: "4px 10px", "font-size": "11px", "border-radius": "4px" },
  ".btn-md": { padding: "8px 14px", "font-size": "12px", "border-radius": "4px" },
  ".btn-lg": { padding: "10px 18px", "font-size": "14px", "border-radius": "8px" },
};
const btnSeen = {};

function collectButtons(file, chunk, blocks) {
  for (const b of blocks) {
    for (const cls of Object.keys(BTN)) {
      // The defining rule only: a scoped override (GRD-3) is a different thing and legal.
      if (b.selector !== cls && b.selector !== `.btn${cls.slice(4)}`) continue;
      const decls = declarations(b);
      const got = {};
      for (const d of decls) if (d.prop in BTN[cls]) got[d.prop] = d.value.trim();
      btnSeen[cls] = { file, line: lineAt(chunk.text, b.offset), got };
    }
  }
}

function checkButtons() {
  for (const [cls, want] of Object.entries(BTN)) {
    const seen = btnSeen[cls];
    if (!seen) { fail("(no file)", "BUT-5", `${cls} is not defined anywhere`); continue; }
    for (const [prop, expect] of Object.entries(want)) {
      const got = seen.got[prop];
      if (got === undefined) {
        fail(`${rel(seen.file)}:${seen.line}`, "BUT-5", `${cls} does not set ${prop} (table says ${expect})`);
      } else if (got.replace(/\s+/g, " ") !== expect) {
        fail(`${rel(seen.file)}:${seen.line}`, "BUT-5", `${cls} ${prop}: ${got} -- table says ${expect}`);
      }
    }
  }
}

// ---------- POP-5 ----------
// The obvious regex is wrong twice over. In an HTML file it matches body text -- the gallery has a
// button reading "Open Confirm (320px)", which only stopped matching when that label went to Title
// Case, i.e. by luck. In a JS file it matches any string mentioning one of the words. So this scans
// code and nothing else: inside HTML, only <script> contents; inside JS, with string literals
// blanked out. Comments are already gone by this point.

// Keep every byte in place so line numbers still work; just space out what is not code.
function scriptsOnly(file, code) {
  if (!file.endsWith(".html")) return code;
  const out = new Array(code.length).fill(" ");
  for (let i = 0; i < code.length; i++) if (code[i] === "\n") out[i] = "\n";
  for (const m of code.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/g)) {
    const from = m.index + m[0].indexOf(m[1]);
    for (let i = 0; i < m[1].length; i++) out[from + i] = m[1][i];
  }
  return out.join("");
}

function blankStringLiterals(code) {
  const out = code.split("");
  let i = 0, str = null;
  while (i < code.length) {
    const c = code[i];
    if (str) {
      if (c === "\\") { i += 2; continue; }
      if (c === str) { str = null; i++; continue; }
      if (c !== "\n") out[i] = " ";
      i++;
      continue;
    }
    if (c === '"' || c === "'" || c === "`") { str = c; }
    i++;
  }
  return out.join("");
}

function checkPopups(file, text, code) {
  const js = blankStringLiterals(scriptsOnly(file, code));
  for (const m of js.matchAll(/(?<![.\w$])(alert|confirm|prompt)\s*\(/g)) {
    fail(`${rel(file)}:${lineAt(text, m.index)}`, "POP-5", `${m[1]}() is never called`);
  }
}

// ---------- STA-4 ----------
// "State class" cannot mean "any class classList touches" -- that reading reports 22 things here
// and only one of them is real. It sweeps up variant swaps (btn-main against btn-ghost), classes
// added while an element is being built (notif-panel-list), and computed names. So the check is
// narrower: a class is state when the codebase itself already styles that word as state, i.e.
// `.is-<word>` or `.has-<word>` appears in some stylesheet, or the word is in the rulebook's own
// state vocabulary below. Writing the bare word when the house writes the prefixed one is exactly
// what STA-4 is about ("a bare `selected` is wrong").
//
// The cost of this narrowing: a brand new state word, used bare and never written with a prefix
// anywhere, is invisible to this check. The alternative was 21 false reports.
const STATE_WORDS = new Set([
  "selected", "active", "current", "focused", "open", "closed", "expanded", "collapsed",
  "disabled", "enabled", "visible", "hidden", "dragging", "loading", "busy", "error",
  "dirty", "clean", "empty", "checked", "pressed", "placeholder", "invalid", "readonly",
]);

// Everything the stylesheets already treat as state.
function collectStateVocabulary(files) {
  for (const f of files) {
    if (!/\.(css|html)$/.test(f)) continue;
    const text = fs.readFileSync(f, "utf8");
    for (const m of text.matchAll(/\.(?:is|has)-([a-z0-9-]+)/g)) STATE_WORDS.add(m[1]);
  }
}

// Only a bare string literal names a class. An expression does not: `add(axis === "x" ? "is-a" :
// "is-b")` contains the string "x", which is a comparison operand, not a class -- reading every
// literal in the call reported `classList.add("x")` at split-view.js:581, which does not exist.
function classLiterals(argText) {
  const QUOTED = /"([^"]*)"|'([^']*)'|`([^`]*)`/g;
  const out = [];
  for (const arg of argText.split(",")) {
    const t = arg.trim();
    const whole = /^(?:"([^"]*)"|'([^']*)'|`([^`]*)`)$/.exec(t);
    if (whole) { out.push(whole[1] ?? whole[2] ?? whole[3]); continue; }
    // A ternary's branches are classes; its condition is not. Take only literals sitting
    // immediately after ? or :.
    for (const m of t.matchAll(new RegExp("[?:]\s*(?:" + QUOTED.source + ")", "g"))) {
      out.push(m[1] ?? m[2] ?? m[3]);
    }
  }
  return out.filter((c) => c && !c.includes("${"));
}

function checkStateClasses(file, text, code) {
  const re = /classList\s*\.\s*(add|remove|toggle|replace)\s*\(([^)]*)\)/g;
  for (const m of code.matchAll(re)) {
    for (const cls of classLiterals(m[2])) {
      if (cls.startsWith("is-") || cls.startsWith("has-")) continue;
      if (!STATE_WORDS.has(cls)) continue;
      fail(`${rel(file)}:${lineAt(text, m.index)}`, "STA-4",
        `classList.${m[1]}("${cls}") -- the app styles this as state elsewhere; it needs is- or has-`);
    }
  }
}

// ---------- STA-5 ----------
// Visibility is the state these get used for, and the one the rule names. Layout properties are
// left alone: a dropdown genuinely has to compute its own left/top at runtime.

// ---------- BUT-2 ----------
// An intent standing alone is the filled tier, and btn-ghost is the only tier that composes with
// one: the tiers sit above the intents in primitives-shared.css at equal specificity, so for
// btn-main/sub/outline the intent simply wins on source order and the tier does nothing. A
// non-ghost tier beside an intent is therefore dead markup that reads like a decision, which is
// worse than no decision -- it is a promise the stylesheet does not keep.
const TIERS = ["btn-main", "btn-sub", "btn-outline", "btn-ghost"];
const INTENTS = ["btn-danger", "btn-confirm", "btn-warning", "btn-info"];

function checkButtonTiers(file, text, code) {
  for (const m of code.matchAll(/class(?:Name)?\s*=\s*["'`]([^"'`]*\bbtn\b[^"'`]*)["'`]/g)) {
    const cls = m[1].split(/\s+/);
    if (!cls.includes("btn")) continue;
    const intent = INTENTS.filter((x) => cls.includes(x));
    const dead = TIERS.filter((x) => x !== "btn-ghost" && cls.includes(x));
    if (intent.length && dead.length) {
      fail(`${rel(file)}:${lineAt(text, m.index)}`, "BUT-2",
        `${dead[0]} next to ${intent[0]} -- the intent wins, so the tier does nothing. Drop the tier, or use btn-ghost`);
    }
    if (intent.length > 1) {
      fail(`${rel(file)}:${lineAt(text, m.index)}`, "BUT-2", `${intent.join(" and ")} -- at most one intent`);
    }
  }
}

function checkInlineState(file, text, code) {
  for (const m of code.matchAll(/\.style\s*\.\s*(display|visibility)\s*=/g)) {
    fail(`${rel(file)}:${lineAt(text, m.index)}`, "STA-5",
      `.style.${m[1]} = ... -- state is a class, with is-visible against a base of display: none`);
  }
  for (const m of code.matchAll(/\.style\s*\.\s*setProperty\s*\(\s*["'`](display|visibility)["'`]/g)) {
    fail(`${rel(file)}:${lineAt(text, m.index)}`, "STA-5", `setProperty("${m[1]}", ...) -- state is a class`);
  }
  for (const m of code.matchAll(/<[a-zA-Z][^>]*?\s(hidden)[\s>=]/g)) {
    fail(`${rel(file)}:${lineAt(text, m.index)}`, "STA-5", `the hidden attribute -- state is a class`);
  }
}

// ---------- run ----------

function checkFile(file, text) {
  const isJs = /\.(js|html)$/.test(file);
  const code = blankComments(text, { js: isJs });

  // An exemption is a comment naming the rule, e.g. "TYP-1 EXEMPTION", and covers the rule block
  // it introduces. Read from the ORIGINAL text, since blankComments has wiped it out of `code`.
  const exemptions = [];
  for (const m of text.matchAll(/\b([A-Z]{3}-\d+[a-z]?)\s+EXEMPTION\b/g)) {
    exemptions.push({ rule: m[1], from: lineAt(text, m.index) });
  }
  const exempt = (rule, line) =>
    exemptions.some((e) => e.rule === rule && line >= e.from && line <= e.from + 40);

  for (const chunk of cssChunks(file, code)) {
    chunk.text = code;
    const blocks = parseBlocks(chunk.css, chunk.offset);
    checkColour(file, chunk, blocks);
    checkType(file, chunk, blocks, exempt);
    checkShape(file, chunk, blocks, exempt);
    collectButtons(file, chunk, blocks);
  }
  if (isJs) {
    checkPopups(file, text, code);
    checkStateClasses(file, text, scriptsOnly(file, code));
  }
  checkInlineState(file, text, code);
  checkButtonTiers(file, text, code);
}

// Every rule below reports nothing against this codebase, which is either because the code is
// clean or because the check is broken -- those look identical from the outside. So each one is
// fired at a fixture that breaks it exactly once. A check that stops working stops passing here.
function selfTest() {
  const CASES = [
    ["COL-1", "plugins/x/a.css", ".a { color: #ff0000; }", /#ff0000/],
    ["COL-1", "plugins/x/a.css", ".a { background: rgba(0,0,0,.5); }", /rgba/],
    ["COL-1", "plugins/x/a.css", ".a { border-color: red; }", /red/],
    ["TYP-1", "plugins/x/a.css", ".a { font-size: 13px; }", /13px/],
    ["SHP-1", "plugins/x/a.css", ".a { border-radius: 6px; }", /6px/],
    ["SHP-2", "plugins/x/a.css", ".a { width: 10px; height: 20px; border-radius: 50%; }", /50%/],
    ["SHP-3", "plugins/x/a.css", ".a { border-radius: 999px; }", /999px/],
    ["BUT-5", "src/primitives-shared.css", ".btn-sm { padding: 5px 10px; font-size: 11px; border-radius: 4px; }", /padding/],
    ["BUT-2", "plugins/x/a.html", '<button class="btn btn-md btn-outline btn-danger">D</button>', /btn-outline/],
    ["BUT-2", "plugins/x/a.js", 'b.className = "btn btn-sm btn-main btn-confirm";', /btn-main/],
    ["BUT-2", "plugins/x/a.html", '<button class="btn btn-ghost btn-danger btn-confirm">D</button>', /at most one intent/],
    ["POP-5", "plugins/x/a.js", "function f() { confirm('really?'); }", /confirm/],
    ["POP-5", "plugins/x/a.html", "<script>function f(){ alert(1); }<\/script>", /alert/],
    ["STA-4", "plugins/x/a.js", 'el.classList.add("selected");', /selected/],
    ["STA-5", "plugins/x/a.js", "el.style.display = 'none';", /display/],
    ["STA-5", "plugins/x/a.html", "<div hidden></div>", /hidden/],
  ];
  const NEGATIVE = [
    ["COL-1 behind a token (COL-2)", "plugins/x/a.css", ".a { color: var(--fg, #d4d4d4); }"],
    ["COL-1 in a permitted file", "src/style.css", ".a { color: #ff0000; }"],
    ["POP-5 in a comment", "plugins/x/a.js", "// there is no confirm() anywhere\n/* nor alert() */"],
    ["POP-5 in markup text", "plugins/x/a.html", "<button>Open Confirm (320px)</button>"],
    ["POP-5 in lowercase markup text", "plugins/x/a.html", "<button>Open confirm (320px)</button>"],
    ["POP-5 in a JS string", "plugins/x/a.js", 'const m = "click confirm (yes) to go on";'],
    ["POP-5 as a method", "plugins/x/a.js", "shell.prompt(x); obj.confirm(y);"],
    ["BUT-2 intent alone is the filled tier", "plugins/x/a.html", '<button class="btn btn-md btn-danger">D</button>'],
    ["BUT-2 ghost composes", "plugins/x/a.html", '<button class="btn btn-sm btn-ghost btn-danger">D</button>'],
    ["BUT-2 tier with no intent", "plugins/x/a.html", '<button class="btn btn-md btn-outline">D</button>'],
    ["STA-4 ternary operand", "plugins/x/a.js", 'el.classList.add(axis === "x" ? "is-a" : "is-b");'],
    ["STA-4 variant swap", "plugins/x/a.js", 'el.classList.toggle("btn-ghost");'],
    ["TYP-1 under an exemption", "plugins/x/a.css", "/* TYP-1 EXEMPTION, deliberate. */\n.a { font-size: 18px; }"],
    ["SHP-1 one-sided (SHP-4)", "plugins/x/a.css", ".a { border-radius: 0 4px 4px 0; }"],
    ["SHP-2 on a square", "plugins/x/a.css", ".a { width: 16px; height: 16px; border-radius: 50%; }"],
    ["TYP-1 on scale", "plugins/x/a.css", ".a { font-size: 12px; }"],
  ];

  quiet = true;
  let bad = 0;

  for (const [rule, file, text, want] of CASES) {
    const from = found.length;
    for (const k of Object.keys(btnSeen)) delete btnSeen[k];
    checkFile(file, text);
    if (rule === "BUT-5") checkButtons();
    const hits = found.slice(from).filter((f) => f.rule === rule && want.test(f.msg));
    if (!hits.length) {
      quiet = false;
      console.error(`SELF-TEST  ${rule} did not fire on: ${text.trim()}`);
      quiet = true;
      bad++;
    }
  }

  for (const [name, file, text] of NEGATIVE) {
    const from = found.length;
    for (const k of Object.keys(btnSeen)) delete btnSeen[k];
    checkFile(file, text);
    const hits = found.slice(from);
    if (hits.length) {
      quiet = false;
      console.error(`SELF-TEST  false positive -- ${name}: ${hits.map((h) => "[" + h.rule + "] " + h.msg).join("; ")}`);
      quiet = true;
      bad++;
    }
  }

  quiet = false;
  if (bad) {
    console.error(`\n${bad} self-test failure(s)`);
    process.exit(1);
  }
  console.log(`self-test ok (${CASES.length} violations caught, ${NEGATIVE.length} legal patterns left alone)`);
}

if (process.argv.includes("--self-test")) {
  collectStateVocabulary(files);
  selfTest();
} else {
  collectStateVocabulary(files);
  let checked = 0;
  for (const file of files) {
    checkFile(file, fs.readFileSync(file, "utf8"));
    checked++;
  }
  checkButtons();

  console.log(`${checked} file(s) checked against 10 rules`);
  if (failures) {
    console.error(`\n${failures} failure(s)`);
    process.exit(1);
  }
  console.log("ok");
}
