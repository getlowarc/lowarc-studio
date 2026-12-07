# 3D Viewer

Views self-contained 3D assets (`.glb`, `.gltf`) with [Winding](https://github.com/getlowarc/winding),
vendored from `winding-engine` (1.11.0, MIT — see `LICENSE.md`).

## Requires WebGPU

Winding draws through WebGPU, and WebGPU has no software fallback: where WebGL quietly hands a page
a software rasterizer when there is no driver, a missing WebGPU adapter is simply missing. So this
plugin asks first, and where the answer is no it says so in the panel instead of leaving an empty
canvas. Browsers without it, some Linux and Android systems, and blocklisted drivers all land there.

## Notes

External references resolve against the model's own folder, and only that folder. A viewer is
handed one file's bytes (`plugin.json`'s `"binary": true`) and the plugin sandbox is
`connect-src 'none'`, so the `.bin` and textures a loose `.gltf` names are read back through the
host with `window.lowarc.readFile()`, which applies the scope in the rulebook's PLG-4a: the files
this panel was opened with, plus files beside them.

So a `.glb`, a self-contained `.gltf`, and a `.gltf` sitting next to its `.bin` and textures all
open. A `.gltf` whose textures live in a *subfolder* does not, because a subfolder is not "beside"
under PLG-4a, and neither does one reaching outside its own folder. Both say so rather than
failing opaquely.

Nothing here is editable, the same reasoning as the Media Viewer: an in-place 3D editor would have
to write back into whatever data model a stack's own modules use, and there is no one such model to
build against.
