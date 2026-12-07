// Multi-document, same "one instance, several open files" shape Monaco/Terminal/Media Viewer use.
// See media-viewer.js's own header comment. The difference here: those plugins give each open file
// its own DOM element and let the browser own it. A GPU device is not that cheap, so there is
// exactly one <canvas> and one Winding engine for the whole plugin; each open file gets its own
// scene, and activateFile switches which scene the engine draws.
//
// There is also exactly one camera and one OrbitController, because the controller listens on the
// canvas: one per document would mean every open file's camera answering the same drag. Where each
// document was looking from is kept as four values instead, and put back when it comes forward.
//
// Nothing here is editable, same reasoning as media-viewer.js: no dirty tracking, no saveFile, no
// lowarc:getContent. This is a viewer, not a scene editor (deliberately out of scope: a generic
// in-place 3D editor would need to understand and write back into whatever data model each stack's
// modules actually use, and there is no one such model to hardcode against).

// A bare "winding-engine" specifier would need an import map to resolve, and the plugin CSP's
// script-src 'self' (no 'unsafe-inline', no nonce) blocks inline <script> tags outright, including
// <script type="importmap">, which is inline by definition. Relative path instead. Winding's own
// modules import each other relatively, so the vendored copy needs no patching to work here.
import { Winding, Camera, OrbitController } from "./vendor/winding/winding.js";

function extOf(path) {
  const name = path.split(/[\\/]/).pop() || path;
  const dot = name.lastIndexOf(".");
  return dot === -1 ? "" : name.slice(dot).toLowerCase();
}

function base64ToBytes(b64) {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

const canvas = document.getElementById("canvas");
const containerEl = document.getElementById("container");
const unavailableText = document.getElementById("unavailable-text");
const loadErrorText = document.getElementById("load-error-text");

// path -> { scene, root, model, loadError, min, max, view }
const docs = new Map();
let activePath = null;
let engine = null;
let camera = null;
let orbit = null;
let running = null; // the path whose scene engine.run is currently drawing

// ---------- The engine, or an honest "no GPU here" ----------
// Winding draws through WebGPU. Unlike WebGL, which the browser quietly backs with a software
// rasterizer when there is no driver, a missing WebGPU adapter is simply a missing adapter: there
// is nothing underneath to fall back to. So the one thing this must not do is leave a blank canvas
// with no explanation. If winding grows a second backend later, this is the branch that changes.
async function setupEngine() {
  // supported() answers the whole question (WebGPU present, secure context, and a GPU the browser
  // will actually hand out) where navigator.gpu answers only the first third of it.
  if (!(await Winding.supported())) {
    showUnavailable("This viewer draws with WebGPU, which this browser or system does not provide.");
    return false;
  }
  try {
    engine = await Winding.create(canvas);
    camera = new Camera({ near: 0.01 });
    orbit = new OrbitController(camera, canvas);
    return true;
  } catch (e) {
    showUnavailable(messageOf(e) || "The GPU could not be initialised.");
    return false;
  }
}

function messageOf(e) {
  return e && e.message ? e.message : e ? String(e) : "";
}

function showUnavailable(text) {
  if (unavailableText) unavailableText.textContent = text;
  // One class, three consequences, all of them in the stylesheet (see body.is-unavailable there).
  document.body.classList.add("is-unavailable");
}

// ---------- Per-document scene ----------

const MIME_BY_EXT = {
  ".bin": "application/octet-stream",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".bmp": "image/bmp",
  ".ktx2": "image/ktx2",
  ".dds": "image/vnd-ms.dds",
};

/// Winding resolves a .gltf's external URIs by calling `fetch` against `baseURL`, so the two are
/// how a loose .gltf reaches its own .bin and textures. Real fetch cannot serve them: the plugin
/// CSP is connect-src 'none', and these are files on disk rather than anything addressable. This
/// stands in for it, turning each resolved URL back into a path and reading it through the host,
/// which applies PLG-4a's scope -- the files this panel was opened with, and anything inside their
/// own folders. A model's textures/ subfolder is therefore in reach; its parent folder is not.
///
/// `data:` has to be handled here too, and that is not obvious: glb.js decodes data: BUFFERS
/// itself and never calls fetch for them, but images.js hands data: IMAGES straight to fetchImpl
/// on the reasoning that real fetch understands them. Ours has to, or a .gltf with its textures
/// embedded breaks while one keeping them in files beside it works.
async function fetchFileURL(resource) {
  const href = String(resource && resource.url ? resource.url : resource);

  if (href.startsWith("data:")) {
    const comma = href.indexOf(",");
    if (comma === -1) throw new Error("Malformed data: URI in this model.");
    const meta = href.slice("data:".length, comma);
    const base64 = /;base64$/i.test(meta);
    const type = meta.replace(/;base64$/i, "") || "application/octet-stream";
    const payload = href.slice(comma + 1);
    const bytes = base64
      ? base64ToBytes(payload)
      : new TextEncoder().encode(decodeURIComponent(payload));
    return new Response(bytes, { headers: { "Content-Type": type } });
  }

  if (!href.startsWith("file:")) {
    throw new Error(`This model asks for "${href}", which a viewer cannot reach.`);
  }
  const path = decodeURIComponent(href.replace(/^file:\/*/, ""));
  const bytes = await window.lowarc.readFile(path, { binary: true });
  return new Response(bytes, {
    headers: { "Content-Type": MIME_BY_EXT[extOf(path)] || "application/octet-stream" },
  });
}

/// A file: URL for the directory the model sits in, which is what winding resolves relative URIs
/// against. Trailing slash matters: without it `new URL("scene.bin", base)` would replace the last
/// segment instead of sitting beside it.
function dirBaseURL(filePath) {
  const slashed = String(filePath).split("\\").join("/");
  const dir = slashed.slice(0, slashed.lastIndexOf("/") + 1);
  return "file:///" + encodeURI(dir).replace(/#/g, "%23").replace(/\?/g, "%3F");
}

/// Reads the file's own bytes rather than a URL, because the host hands viewers their contents
/// (plugin.json's "binary": true). A .gltf naming separate .bin or texture files is completed
/// through fetchFileURL above, within PLG-4a's scope.
async function loadIntoDoc(doc, ext, bytes, filePath) {
  if (ext !== ".glb" && ext !== ".gltf") {
    throw new Error((ext || "This file") + " is not a format this viewer reads.");
  }
  let model;
  try {
    model = await engine.load(bytes, { baseURL: dirBaseURL(filePath), fetch: fetchFileURL });
  } catch (e) {
    if (ext === ".gltf") {
      throw new Error(
        messageOf(e) +
          ". A .gltf reaches files inside its own folder, including subfolders, but nothing" +
          " above it -- move what it references in beside it, or use a .glb."
      );
    }
    throw e;
  }
  doc.model = model;
  doc.root = doc.scene.add(model);
  const min = [0, 0, 0];
  const max = [0, 0, 0];
  if (doc.scene.bounds(min, max)) {
    doc.min = min;
    doc.max = max;
  }
}

function frameDoc(doc) {
  if (doc.min && doc.max) orbit.frameBounds(doc.min, doc.max, { margin: 1.15 });
}

const VIEW_FIELDS = ["distance", "yaw", "pitch"];

/// The controller owns the camera, so where a document was looking from is these four values and
/// nothing else. Saved on the way out, put back on the way in; a document coming forward for the
/// first time gets framed instead. `target` is copied rather than shared, because writing one of
/// `orbit.target` and `orbit.desired.target` must not move the other.
function saveView(doc) {
  if (!doc || !orbit) return;
  doc.view = { distance: orbit.distance, yaw: orbit.yaw, pitch: orbit.pitch, target: orbit.target.slice() };
}

function applyView(doc) {
  if (!orbit) return;
  if (!doc.view) {
    frameDoc(doc);
    return;
  }
  for (const k of VIEW_FIELDS) orbit[k] = orbit.desired[k] = doc.view[k];
  orbit.target = doc.view.target.slice();
  orbit.desired.target = doc.view.target.slice();
}

function disposeDoc(doc) {
  if (!doc || !engine) return;
  // unload refuses a model a scene still draws, so the node goes first.
  if (doc.root) doc.scene.remove(doc.root);
  if (doc.model) engine.unload(doc.model);
  doc.root = null;
  doc.model = null;
}

// ---------- Which document is on screen ----------

function activeDoc() {
  return activePath ? docs.get(activePath) || null : null;
}

/// One engine, several scenes: `run` takes the scene to draw, so switching files is stop-then-run
/// rather than a second engine. `run` refuses to start twice, hence the stop first.
function drawActive() {
  if (!engine) return;
  const doc = activeDoc();
  if (!doc || doc.loadError || !doc.model) {
    if (running !== null) {
      engine.stop();
      running = null;
    }
    return;
  }
  if (running === activePath) return;
  engine.stop();
  engine.run(doc.scene, camera, { frame: (_alpha, clock) => orbit.update(clock.realDelta) });
  running = activePath;
}

function refreshActiveState() {
  const doc = activeDoc();
  const failed = !!(doc && doc.loadError);
  if (loadErrorText && failed) loadErrorText.textContent = doc.loadError;
  // One class again: it reveals the error and takes the canvas out of sight without taking it out
  // of the layout (see #container.has-load-error in the stylesheet for why that matters).
  containerEl?.classList.toggle("has-load-error", failed);
  drawActive();
}

// ---------- Host events ----------
// Every handler below runs behind this, and in the order the host sent them.
//
// It matters more than it looks. The host pushes `lowarc:openFile` exactly once, from the
// iframe's own `load` event, on the reasoning that by then the page's scripts have had their
// chance to start listening (see mountFileInGroup in tabs-inspector.js). That holds for a
// listener, but not for a *usable engine*: `Winding.create` asks for a GPU device, compiles the
// renderer's pipelines and bakes an environment, and finishes long after `load`. A handler that
// checked for the engine and gave up would therefore drop the only openFile the file ever gets,
// and the file would never appear. three.js built its renderer synchronously and so never had
// this window. Nothing is dropped: it waits.
const engineReady = setupEngine();
let queue = engineReady;

function whenReady(fn) {
  queue = queue.then(async (ok) => {
    if (ok) {
      try {
        await fn();
      } catch (e) {
        console.error("3d-viewer:", e);
      }
    }
    return ok;
  });
}

window.lowarc.on("lowarc:openFile", (payload) => whenReady(async () => {
  if (!payload || typeof payload.path !== "string" || docs.has(payload.path)) return;
  // A model with no lights of its own is still lit: the scene's environment does it, which is why
  // there is no light rig here the way the three.js version needed one.
  const doc = { scene: engine.createScene(), root: null, model: null, loadError: null, min: null, max: null, view: null };
  docs.set(payload.path, doc);
  try {
    await loadIntoDoc(doc, extOf(payload.path), base64ToBytes(payload.contents), payload.path);
  } catch (e) {
    doc.loadError = messageOf(e);
  }
  // activateFile can arrive while the load is still in flight, so the view is applied here rather
  // than there for the file that is already in front by the time it finishes.
  // The host sends activateFile right after openFile, and the queue runs them in that order, so
  // by here activePath is already this file when it is the one in front.
  if (activePath === payload.path) {
    applyView(doc);
    refreshActiveState();
  } else if (activePath === null) {
    // Nothing else is showing: adopt it, rather than leaving a loaded file nobody draws.
    activePath = payload.path;
    applyView(doc);
    refreshActiveState();
  }
}));

window.lowarc.on("lowarc:activateFile", (payload) => whenReady(() => {
  if (!payload || activePath === payload.path) return;
  const doc = docs.get(payload.path);
  // Ahead of its openFile only if the host ever reorders them; recording it is enough, since
  // openFile adopts a path that is already active.
  if (!doc) {
    saveView(activeDoc());
    activePath = payload.path;
    return;
  }
  saveView(activeDoc());
  activePath = payload.path;
  applyView(doc);
  refreshActiveState();
}));

window.lowarc.on("lowarc:closeFile", (payload) => whenReady(() => {
  const path = payload && payload.path;
  if (!path || !docs.has(path)) return;
  if (running === path) {
    engine.stop();
    running = null;
  }
  disposeDoc(docs.get(path));
  docs.delete(path);
  if (activePath === path) {
    activePath = null;
    refreshActiveState();
  }
}));

// ---------- Toolbar ----------

document.getElementById("frame-view").addEventListener("click", () => {
  const doc = activeDoc();
  if (doc) frameDoc(doc);
});

// ---------- Start ----------
// setupEngine() was already started above, where the queue every handler waits on begins.
engineReady.then((ok) => {
  if (ok) refreshActiveState();
});

