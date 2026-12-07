# Changelog

All notable changes to the 3D Viewer plugin are documented here. Format loosely follows
[Keep a Changelog](https://keepachangelog.com/).

## 0.3.0 — 2026-12-07

### Added

- A loose `.gltf` opens. The `.bin` and texture files it names are read through the host's new
  `window.lowarc.readFile()`, which scopes a panel to the files it was opened with and anything
  inside their own folders (rulebook PLG-4a). A `textures/` subfolder, which is what exporters
  write by default, is in reach. Textures embedded as `data:` URIs work too -- Winding hands those
  to the same fetch stand-in rather than decoding them itself, which it does do for buffers.

### Known limits

- A `.gltf` referencing anything *above* its own folder does not open. The error says so.

## 0.2.0 — 2026-12-02

Renderer swapped from three.js to [Winding](https://github.com/getlowarc/winding), LowArc's own
WebGPU renderer, now vendored in place of three.js.

### Added

- `.gltf` is accepted as well as `.glb`, and a self-contained one opens. A loose one still cannot,
  for the reason under Removed, but it now says exactly why instead of failing opaquely.
- Models are lit by the scene's environment rather than a hand-built light rig, so a file carrying
  no lights of its own is still lit, and one that does keeps its own.
- Where a file was being looked at is remembered, so switching between open files and back returns
  to the same view.

### Changed

- One camera and one controller for the plugin instead of one per open file. Each open file had
  its own controller listening on the same shared canvas, so a drag reached every one of them.
- Drawing is on demand: a frame where nothing moved is skipped, so an idle 3D tab stops asking the
  GPU for work.

### Removed

- `.obj`. Winding reads glTF and nothing else, and an `.obj` with no `mtllib` was the only kind
  that ever opened here. Converting to `.glb` is the path.
- The Wireframe and Grid buttons, which had no equivalent to call.
- The "Software rendering" badge. It reported WebGL's software rasterizer, and WebGPU has no such
  fallback: either there is a GPU or there is not, and the latter now says so in full.

### Notes

- This viewer now requires WebGPU. Where it is unavailable (an older browser, some Linux and
  Android, a blocklisted driver) the panel explains that rather than showing an empty canvas.
  Winding gaining a WebGL backend is the thing that would widen this again.

## 0.1.0 — 2026-09-01

Initial release.

### Added

- `.glb`/`.obj` viewing via three.js, self-contained assets only.
