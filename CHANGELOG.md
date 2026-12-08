# Changelog

All notable changes to LowArc Studio are documented here. Format loosely follows
[Keep a Changelog](https://keepachangelog.com/). How the numbers are chosen, and why Studio's rules
differ from the rules for anything other people's code depends on, is in
[docs/versioning.md](docs/versioning.md).

Anything not yet in a tagged release goes under Unreleased as it lands, so cutting a release never
means reading back through the commit log.

## [Unreleased]

### Added

- **Per-module settings, from `project.json`.** A `settings` object keyed by module id is handed to
  each module at its `start` phase, sliced to its own entry, and carried into an export. The pipe
  for this already existed end to end (`start_run` took a settings value, `LaunchConfig` carried
  one) and nothing had ever filled it, so every documented module setting was unreachable: a
  `vector-canvas` window was always 960x640 titled "LowArc", whatever the project wanted.
- **`targetFps` in `project.json`.** The project pins its own frame rate, so an app written to run
  at 30 runs at 30 on anyone's machine and in an exported copy. Studio's `devRunTargetFps` and the
  CLI's default are now only the fallback for a project that doesn't say; an explicit `--fps` still
  overrides, the same way `--entry` already overrides the project's `entry`.

- The About box, the logo tooltip and `lowarc --version` all report the major's name alongside the
  number ("0.58.6 Daedalus"), through one `version::label()`, so no build can have three surfaces
  disagreeing about what it is.
- A manifest field this version of Studio does not read is reported by name, including one inside a
  `requires` or `provides` entry. A warning rather than an error: the same shape is what a manifest
  written for a newer Studio looks like from here.
- `resolve()` rejects a manifest that states one thing two ways, naming the module and the entry: a
  contract that also ships a `process.json`, a requirement naming both a module and a contract, and
  a `kind` that is neither `"contract"` nor absent.
- Apache-2.0 licence, a `NOTICE` covering the five bundled third-party libraries, `SECURITY.md` and
  `CONTRIBUTING.md`.
- Requirement ranges are enforced. `resolve()` matches every requirement against the version of
  whatever resolved to satisfy it, with real semver rather than a hand-rolled comparator. `"*"`
  still accepts anything, including a module that declares no version, since that is what a
  requirement written before ranges meant anything says.
- Every gathered contract entry carries the `version` its provider claims to speak, alongside
  `from`, and a provider whose version does not satisfy a consumer's range is warned about by name.
  The entry is still gathered: one array per contract serves every consumer, so dropping it would
  take it from consumers that were content with it.

### Changed

- **`vector-canvas` no longer vsyncs by default.** The driver owns the frame clock and paces every
  module, drawing or not. A blocking swap inside the canvas's `frame` reply made the display a
  second clock, and because the tick is sequential it paced audio and input too: measured on a 60Hz
  display, a 144fps target achieved 60.3. It also charged the idle wait to the canvas's
  `duration_ms`, so the frame trace blamed the renderer for waiting. LowArc runs apps that may have
  no window at all, so the clock cannot live in the renderer. Set `"vsync": true` per project to
  hand pacing back to the display.

- The 3D Viewer plugin draws with [Winding](https://github.com/getlowarc/winding) instead of
  three.js, which is no longer bundled (see `NOTICE` and the plugin's own CHANGELOG for what the
  swap cost and bought). It now needs WebGPU, since WebGPU has no software rasterizer to fall back
  to the way WebGL does, and says so plainly where there is none rather than showing an empty
  canvas. `.gltf` is accepted alongside `.glb`; `.obj` is gone, as Winding reads glTF only.
- The version number lives only in `src-tauri/Cargo.toml`. `tauri.conf.json` inherits it, and the
  frontend asks for it rather than carrying its own copy.
- `loadOrder` is now `priority`: optional, and dropped from every manifest that was only restating
  the default. It is a tiebreak between modules nothing else orders, never an order in its own
  right. A manifest still saying `loadOrder` warns and falls back rather than failing.
- `requires_rank` and `order_by_requires` were one walk under two names. Both are now `run_order`
  and `in_run_order`.
- `Dependency::is_contract` is now `names_contract`. `Manifest::is_contract` meant the opposite
  thing, and one name for both read as though a requirement could itself be a contract.
- A `provides` entry states a single concrete contract version; a requirement's `version` stays a
  range. Version enforcement is matching one against the other, so they cannot be the same shape.
- Chevrons, steppers, clear and zoom controls are drawn as inline SVG rather than borrowed from the
  font as Unicode glyphs.
- Comments cut back throughout, and most em dashes replaced with ordinary punctuation.

### Fixed

- Maximizing the console no longer rearranges the whole window. The handler read a `min` key its
  panel definition no longer had, so the height became `NaNpx`; that made `grid-template-rows`
  invalid at computed-value time, the declaration fell back to `none`, and all five rows became
  auto-sized -- a 200px menu row holding a 34px bar, the editor squeezed, and the status bar
  floating above a gap.

- The contract-version warning no longer prints a doubled comma when a provider declares a range
  where a version belongs.

- The Terminal no longer hangs when you type `exit`. On Windows the pty reader never reports
  end-of-file when the shell exits, so the backend never noticed it had gone, never told the panel,
  and stayed running. It watches the shell process itself now.
- `Manifest::read` reports why a manifest could not be read, down to the line and column, instead of
  discarding the parse error and leaving every caller to say "unreadable".

- The Run console no longer slows down the run it is reporting on. Every line of a module's output
  arrives here as its own event, and each one appended a div and then read `scrollHeight`, which
  forces a synchronous layout of the whole panel: one line cost a full relayout of every line
  before it. Measured at 0.09ms into an empty panel, 1.7ms at 5,000 lines and 9ms at 20,000, by
  which point a single log line costs more than half a frame. Appending 20,000 lines took 86
  seconds. Lines now queue and land in one write per animation frame with a single scroll for the
  batch, so there is one forced layout a frame however fast they arrive: the same 20,000 lines take
  75ms, and 2,400 lines a second holds a 16.6ms median frame. The panel is also capped at 5,000
  lines, which matters far less than the batching did (capping alone was 2x, since the cost was the
  per-line layout rather than the node count) but is what stops a long run growing it without
  bound. What the cap discards is stated on screen rather than silently dropped.
- The Debugger's trace log is capped at 500 frames. Every entry holds the full request and reply of
  every module in that frame, and nothing ever dropped them, so a long stepping session grew
  without limit. Not batched, unlike the console: `lowarc:devRunFrame` only arrives while paused or
  stepping, so entries come at the rate someone presses Step.
- A keystroke no longer re-renders the tab bar and broadcasts file status to every mounted plugin.
  Monaco recomputes its dirty flag on every edit and reported it each time, so a file that was
  already dirty said so again for every character typed. Small in absolute terms -- 0.2ms a
  keystroke with one file open and five panels mounted, never something you would feel -- but it
  was work with no result, and it grows with the number of tabs and mounted plugins.

### Security

- Eight advisories closed by dependency bumps, none of them in this codebase's own code. The one
  that mattered: `zip` 4.6.1 reached the binary through `tauri-plugin-updater`, carrying a critical
  parser differential (zip cloaking) that can overwrite arbitrary files, plus a symlink
  memory-exhaustion issue and an AES HMAC bypass. That is the code that unpacks a downloaded
  update, so it is worth being unambiguous about. `tauri-plugin-updater` 2.14.1 is the first
  release to require `zip` 9, which is the patched line; it was reachable without changing the
  manifest. `rustls` went to 0.23.47, closing three advisories including TLS master secrets being
  exposed through `Debug` formatting, and `cookie` to 0.18.3.
- Still open, and not fixable here: a `glib` unsoundness wanting 0.20. It is pinned at 0.18.5 by
  `gtk` 0.18, which is the GTK stack Tauri v2 builds its Linux WebView on, so it moves when Tauri
  moves. It affects Linux builds only -- `glib` is absent from the Windows dependency graph
  entirely.

---

**0.58.6 Daedalus** is where this changelog starts, and nothing before it is listed. There has never
been a tagged release: the number was reconstructed by walking the commit history under the rules in
[docs/versioning.md](docs/versioning.md), to give the first real release something honest to follow
from. It is a starting point, not a release that happened.
