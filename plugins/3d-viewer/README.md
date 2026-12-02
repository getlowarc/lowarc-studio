# 3D Viewer

Views self-contained 3D assets (`.glb`, `.gltf`) with [Winding](https://github.com/getlowarc/winding),
vendored from `winding-engine` (1.11.0, MIT — see `LICENSE.md`).

## Requires WebGPU

Winding draws through WebGPU, and WebGPU has no software fallback: where WebGL quietly hands a page
a software rasterizer when there is no driver, a missing WebGPU adapter is simply missing. So this
plugin asks first, and where the answer is no it says so in the panel instead of leaving an empty
canvas. Browsers without it, some Linux and Android systems, and blocklisted drivers all land there.

## Notes

External references aren't resolved. A viewer is handed one file's bytes (`plugin.json`'s
`"binary": true`) and the plugin sandbox is `connect-src 'none'`, so there is nothing to resolve a
relative URL against and no way to fetch it. A self-contained `.glb` or `.gltf` opens; a loose
`.gltf` naming separate `.bin` or texture files does not, and says that rather than failing
opaquely.

Nothing here is editable, the same reasoning as the Media Viewer: an in-place 3D editor would have
to write back into whatever data model a stack's own modules use, and there is no one such model to
build against.
