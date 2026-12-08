# Changelog

All notable changes to the Vector Canvas module are documented here. Format loosely follows
[Keep a Changelog](https://keepachangelog.com/).

## 0.3.0 - 2026-12-08

### Changed

- `vsync` now defaults to **false**. The runtime's driver owns the frame clock and paces every module, drawing or not; a blocking swap inside this module's `frame` reply made the display a second clock, and because the tick is sequential it paced audio, input and everything else too. Measured on a 60Hz display, a 144fps target achieved 60.3. It also charged the wait to this module's `duration_ms`, so the renderer looked expensive while idle. Set `"vsync": true` to hand pacing back to the display.

### Fixed

- Settings are reachable at all. `title`, `width`, `height`, `resizable` and `vsync` were all documented but unreachable: nothing ever populated the settings a module receives at start, so every window was 960x640 titled "LowArc". They now come from `project.json`'s `settings`, under this module's id.

## 0.2.1 - 2026-09-11

### Fixed

- States a concrete version of the `input-state` contract it provides, rather than a range.

## 0.2.0 - 2026-09-09

### Changed

- Consumes the `draw-commands` contract instead of a module named `director`, and GATHERS: every provider's command list is concatenated in run order, so any number of modules can draw and run order is z-order. Provides `input-state`.

## 0.1.1 - 2026-09-08

### Fixed

- Running where no display exists now genuinely degrades instead of killing the module process.
  Window creation panics rather than returning an error on a machine with no usable GL, so the
  error handling never got a turn; the boundary is now guarded directly.
- Reports a degraded start when no window could be created, so the run says why nothing is drawn.

## 0.1.0 - 2026-09-07

Initial release: the first module that gives a LowArc run a window.

### Added

- A windowed 2D drawing surface on OpenGL (femtovg + winit + glutin), cross-platform across
  Windows, macOS and Linux.
- Draw commands read every frame from `shared.director.draw`, executed in order: `clear`, `rect`
  (optionally rounded), `ellipse`, `circle`, `line`, `path`, `image`, `text`, the `push`/`pop`/
  `translate`/`rotate`/`scale` transform stack, and `camera`.
- Images and fonts resolved relative to the project root and cached by path.
- Window input published every frame: pointer position in both canvas and window coordinates,
  buttons, wheel delta, held physical keys, and focus. The canvas owns the window, so it is the
  only thing that can report a pointer position in the space a caller is drawing in.
- Closing the window ends the run, via the same `requestStop` any module can send.
- Window `title`, `width`, `height`, `resizable` and `vsync` configurable through module settings.
- No display available (a headless CI runner, a locked-down environment) is handled the same way
  the Audio module handles a missing audio device: the module keeps speaking the protocol and
  simply never draws, rather than failing the run.
