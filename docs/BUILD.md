# How Relief is made

[Back to the front page](../README.md)

| | |
|---|---|
| `src/main.rs` | The window. It shows the page of `app/` in WebView2 and answers its requests. |
| `src/files.rs` | The library on the disk. |
| `src/mcp.rs`, `src/tools.json`, `app/ai.js` | The connection for AI apps: who gets in, what they may ask, and what each tool does in the window. |
| `src/images.rs` | Maps on their way to PNG and JPEG, packed on all cores while the graphics card draws them. |
| `app/cut.js` | The engine on the processor, in its own thread: selection, straightening, tile, height, roughness. |
| `app/pbr.js` | The engine on the graphics card, in its own thread: detail for 2K to 8K, normal, AO, the 3D view, the brush. |
| `app/model.js` | Reads OBJ, FBX and USD, turns a model upright and puts it on the floor. |
| `app/light.js` | Reads HDR, EXR, PNG and JPG panoramas and takes the sun out of them. |
| `app/disk.js`, `app/view.js` | What real files need, and the small layer that draws the page. |
| `tools/notices.py` | Writes the list of what is not ours. |
| `tools/pack.py` | Builds the program and packs the download. |

No library of ready materials: every map is computed from the pixels of the photo. The upscaler is a very small network of our own, inside `pbr.js`; it runs on the graphics card.

## Build

Rust (MSVC) on Windows.

```
cargo build --release
```

`python tools/pack.py` does the same and packs the zip of the download.

To change Relief for yourself, edit `app/` and `src/` directly: everything is there and readable. A debug build reads `app/` from the disk, so a change shows after a restart. `--features devtools` opens the developer tools. `tools/make.py` is only for the author: it writes `app/app.js`, `cut.js`, `pbr.js`, `model.js`, `light.js`, `ball.js` and `index.html` from a mockup that is not in this repository.

## Test

```
cargo test
python tests/photos.py
node tests/run.mjs
```

`tests/run.mjs` drives the real program through Playwright (`PLAYWRIGHT` is the folder that holds it), off the screen and with a library of its own. "reveal" opens two Explorer windows for a moment. "gone" leaves small folders in the Recycle Bin. `node tests/shapes.mjs` needs no program: it reads the same object from every file in `tests/models` and compares size, place and direction. `tests/nothing.ps1` checks the message shown when WebView2 is missing.
