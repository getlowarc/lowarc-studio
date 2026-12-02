# Roadmap

What LowArc is working towards, roughly in the order it has to happen. No dates: this is one
person's project and a date would be a guess dressed up as a commitment. Order and dependency are
the real information here.

Everything in [CHANGELOG.md](CHANGELOG.md) under Unreleased is already done and waiting on a
release. This file is only what is not.

---

## The first release

**0.59.0 Daedalus.** Everything for it is written. The tag, the changelog check, the release notes
and the draft all work. It is blocked on one thing.

- [ ] **Updater signing key.** `cargo tauri signer generate`, then the private key and its password
      as repository secrets on `getlowarc`. Until they exist a tag push fails at the signing step
      rather than shipping something unsigned, which is the intended behaviour, not a bug.
- [ ] Tag, let the draft build, publish it.

## Signing, all of it

Three separate things that the word "signing" covers, in increasing order of cost:

- [ ] **Updater signatures** (free). The key pair above. Clients verify every update against the
      public key baked into `tauri.conf.json`. Without this there is no safe update channel at all.
- [ ] **Windows code signing** (an annual certificate, real money). Without it SmartScreen warns
      every person who runs the installer, and that warning is most of the reason a stranger does
      not install something. An EV certificate clears the warning immediately; an OV certificate
      has to build reputation first.
- [ ] **macOS notarisation** (Apple Developer Program, annual). Only once there is a macOS build to
      sign. See cross-platform below.

## The websites

Two sites, and one of them is load-bearing for the product rather than marketing.

- [ ] **lowarc.com.** The brand, what LowArc is, downloads.
- [ ] **The update endpoint.** `docs/updating.md` already specifies exactly what it has to serve:
      `GET /updates/{target}/{arch}/{current_version}`, returning either 204 or a signed manifest.
      This is a hard dependency of the updater, not a nice-to-have.
- [ ] **Module and plugin distribution.** First-party modules and plugins are deliberately not
      bundled into the installer; they are downloaded. Until the site serves them, every module and
      plugin has to be installed by hand from a folder, which means **the website gates the whole
      assemble-your-own-stack idea** that LowArc exists for. This is the single highest-leverage
      item on this list.
- [ ] **The Studio site.** Documentation, the manual, the API reference. See below.

## Documentation

There is a lot of design writing (`docs/modules.md`, `docs/pipeline.md`, `docs/updating.md`,
`docs/versioning.md`, `docs/cli.md`) and almost no reference material. Specifically missing:

- [ ] **The plugin API.** 23 `window.lowarc.*` methods exist and not one is documented outside the
      code that implements it. Anyone writing a plugin today has to read `plugin_assets.rs`.
- [ ] **The module wire protocol.** `compile`/`start`/`frame`/`stop`, `shared`/`publish`,
      `requestStop`, `degraded`. Specified only in a header comment in `process_module.rs`. This is
      the contract every third-party module depends on and it is written down nowhere a module
      author would look.
- [ ] **The manifest format.** Every field, what it means, what is enforced. Partly covered by
      `docs/modules.md`, which is a design document rather than a reference.
- [ ] **Writing a module** and **writing a plugin**: a walkthrough each, start to finish.
- [ ] **The native module C ABI**, for modules that are a dynamic library rather than a process.
- [ ] **A manual for Studio itself**: what the panels do, how a run works, what the debugger offers.

## A test game

One real game, built in LowArc, by the person who wrote LowArc. Possibly two if one cannot reach
everything.

This is not a demo. It is the only honest test of whether any of this works, and it is the thing
most likely to change the design, so it should happen earlier than it feels ready for.

- [ ] **Game one: 2D.** Exercises `vector-canvas`, `draw-commands`, `device-input`,
      `audio-playback` and `audio-cues`. Enough of a game to need state, input, sound and a loop.
- [ ] **Game two, if needed: something the first cannot reach.** 3D, or heavy asset loading, or
      whatever the first one proves is untested.

The real purpose: **the test game is what answers the open pipeline question.** Writing a game is
how you find out whether user code can be written however the author likes and still run at speed,
or whether it cannot. Nothing else will settle that argument.

## Cross-platform

Studio is Windows-only today, and deliberately so: `rust-toolchain.toml` pins
`stable-x86_64-pc-windows-msvc`, and both workflows run on `windows-latest`. Nothing in the design
is Windows-specific, but nothing has been built or tested elsewhere either.

- [ ] **Linux**, likely the cheapest second platform.
- [ ] **macOS**, which also unlocks the notarisation item above.
- [ ] Widen the CI matrix as the toolchain pin widens. The manifest format already keys update
      artifacts per platform, so adding one is a matrix entry rather than a redesign.

## Finishing the contract work

The mechanism, the manifest validation, requirement range enforcement and provider dialect tagging
are done. One piece is not.

- [ ] **The dependency graph view.** Modules, contracts and what provides what, drawn. The most
      valuable thing it can show is a **hole**: a required contract nothing installed provides.
      `resolve()` can already tell a missing module from a missing contract from a range that does
      not match from a provider speaking the wrong dialect. Four distinct things a graph could draw,
      and nothing draws them.

## Winding, if anything

[winding](https://github.com/getlowarc/winding) is a dependency-free WebGPU renderer for the
browser, in 3D and 2D, at 1.11.0. It shares an author with LowArc and, as of the viewer plugin
below, one vendored copy.

**Beyond that viewer, nothing has been decided, including whether the answer is "nothing".** Three
facts about winding constrain the options more than effort does:

- It wants a **browser**: `Winding.create(canvas)` needs a DOM canvas and `navigator.gpu`. LowArc
  modules are native processes, and `vector-canvas` opens a real OS window through femtovg.
- It **owns the frame loop**: `engine.run(scene, camera, { frame })` drives rendering itself, where
  LowArc's runtime ticks every module through a `frame` phase. Two loops, both expecting to lead.
- It is **retained-mode**: a scene is built and then mutated. `draw-commands` is immediate-mode, a
  fresh list of ops every frame gathered from every provider. Not two flavours of one idea.

So the shapes worth weighing, cheapest first:

- [x] **A viewer plugin.** Done in `3d-viewer` 0.2.0: winding replaced three.js there. It needed no
      adaptation, as expected — plugins already run in a browser context with a canvas, a viewer
      never joins the run loop, and a probe confirmed a sandboxed opaque-origin plugin frame gets a
      real WebGPU adapter and device. What it cost: `.obj`, which winding does not read, and the
      requirement of a GPU, since WebGPU has no software fallback to drop to. What it bought:
      environment lighting, on-demand drawing, and a renderer this project owns. A loose `.gltf`
      with separate `.bin` and texture files is still unresolvable, and not for a renderer reason —
      a viewer is handed one file's bytes and the sandbox is `connect-src 'none'`, so there is
      nothing to resolve against. Fixing that needs a host-side file read a plugin can reach, which
      `window.lowarc` does not currently expose. Its real value was the cheap lesson: winding
      inside Studio works, and the next shape down this list can be judged on its own merits.
- [ ] **An output module.** Needs a native WebGPU host for JavaScript, or winding rewritten against
      wgpu. That is a second engine rather than a port, and it buys something `vector-canvas`
      already partly does.
- [ ] **An engine behind a `scene` contract**, the way `vector-canvas` sits behind `draw-commands`.
      Coherent, and retained-mode suits a contract built for it, but it needs the output module to
      exist first.
- [ ] **LowArc targets the browser, and winding is what draws there.** The only shape where winding
      is not adapted at all: user code runs in a browser, winding renders, and LowArc builds and
      ships the project. This is a product decision rather than an engineering one, and it is the
      same decision as the open question at the bottom of this file, since a browser is a runtime
      and running code in its own runtime was always the first model.
- [ ] **Nothing.** Two projects, one author. Winding has its own audience, its own npm package and
      its own release line. This stays a real answer until something makes it a worse one.

## A WebAssembly module kind

There are two loaders today: `process` (a separate program, JSON lines over stdio) and `native` (a
C ABI dynamic library, which `native_module_host` still runs in its own process, for isolation). A
third, `wasm`, is worth considering, but for reasons that are not the obvious one.

**Not for the round trip.** `src-tauri/tests/protocol_overhead.rs` measures that, and the protocol
is not the problem: an empty frame round trip costs about 0.06ms per module and stays flat as
modules are added, so four modules is 0.252ms, 1.5% of a 60fps frame. What costs is the PAYLOAD:
the same four modules publishing 64KB each costs 2.650ms, 15.9% of a frame.

So the case for it, in order:

- [ ] **One binary instead of one per platform.** A native module needs a build per OS and
      architecture, with a matrix and a distribution story for each. One `.wasm` runs everywhere.
      This is a shipping problem rather than a speed one, and it compounds with the cross-platform
      item above.
- [ ] **Sandboxing that can be opted into.** `SECURITY.md` has to say today that installing a
      module is the same trust decision as running any program, because it is. A wasm module
      genuinely cannot reach the filesystem unless it is handed the capability. For modules
      downloaded from a website by people who did not write them, that is the difference between a
      caveat and a feature.
- [ ] **The payload cost goes to zero**, and only this case. Shared linear memory means no JSON at
      the boundary at all, which is exactly the 15.9% measured above.

**What it costs, measured rather than guessed.** An empty release binary built the same way as
Studio's is 0.12MB; the same binary with wasmtime embedded and actually instantiating a module is
13.47MB. So wasmtime is about **+13.4MB**, against a current release binary of 11.38MB: it would
roughly double what ships. Most of that is Cranelift, the JIT. `wasmi` is a pure interpreter at a
fraction of the size, but an interpreter is the wrong trade for code running every frame.

Nothing here is decided, and the measurement says there is no urgency: at 1.5% of a frame the
current protocol is not what is holding anything back.

## Smaller things worth not forgetting

- [ ] **Installing a module should not require a file picker.** Resolution already reports exactly
      what is missing by id; with the website serving modules, it could offer to fetch them.
- [ ] **Ship the `lowarc` CLI.** It exists and is tested. Nothing distributes it.
- [ ] **Full licence text in distributed folders.** Each plugin and module states Apache-2.0 and
      links it. Section 4 wants a copy to travel with the work, so whatever packages a plugin for
      download should put `LICENSE` in the folder.
- [ ] **Decide what happens to the node graph.** `node-graph-runtime` was deliberately left on the
      old `requires: { id: "input" }` form while everything else moved to contracts.

---

## The question under all of it

`docs/pipeline.md` records it and it is still open: **two models for how user code runs.** Either
LowArc translates it, or it runs natively in its own language's runtime and modules provide the
words. The second is where LowArc started.

Nothing above is wasted either way. But the answer decides what the test game looks like, what a
winding port means, and whether an interpreter module is a thing that exists at all. It should be
answered by building something real, not by more design.
