# 3D Viewer

Views self-contained 3D assets (`.glb`, `.gltf`) with [Winding](https://github.com/getlowarc/winding),
vendored from `winding-engine` (1.11.0, MIT — see `LICENSE.md`).

## Requires WebGPU

Winding draws through WebGPU, and WebGPU has no software fallback: where WebGL quietly hands a page
a software rasterizer when there is no driver, a missing WebGPU adapter is simply missing. So this
plugin asks first, and where the answer is no it says so in the panel instead of leaving an empty
canvas. Browsers without it, some Linux and Android systems, and blocklisted drivers all land there.

## Notes

External references resolve inside the model's own folder. A viewer is handed one file's bytes
(`plugin.json`'s `"binary": true`) and the plugin sandbox is `connect-src 'none'`, so the `.bin`
and textures a loose `.gltf` names are read back through the host with `window.lowarc.readFile()`,
which applies the scope in the rulebook's PLG-4a: the files this panel was opened with, and
anything inside their own folders.

So a `.glb`, a self-contained `.gltf`, and a loose `.gltf` with its buffers and textures in the
folder beside it or in a `textures/` subfolder all open. What does not is a `.gltf` reaching
*above* its own folder, and that says so rather than failing opaquely.

Nothing here is editable, the same reasoning as the Media Viewer: an in-place 3D editor would have
to write back into whatever data model a stack's own modules use, and there is no one such model to
build against.
