# Relief

A photo becomes a material. Open a photo, click a surface, and get maps that repeat without a seam: color, height, normal, roughness, metal and ambient occlusion.

Everything runs on your computer. No account, no cloud, nothing to download afterwards: one program of about 2 MB.

Not released yet. By Ilhan Turan, [ilhanturan.fr](https://ilhanturan.fr).

![The Material screen](docs/material.png)

![From the photo to color, height, normal and roughness](docs/photo_to_maps.jpg)

Four surfaces from three real photos: the part that was chosen, then color, height, normal and roughness as Relief made them. The maps are not retouched; the last photo was taken at dusk, and its color was corrected with the photo settings of the program. Click a picture below for its 3840 x 2160 version.

| | |
|---|---|
| [![Brick wall](docs/previews/brick-wall_shader-ball_studio.jpg)](docs/previews/brick-wall_shader-ball_studio.jpg) | [![Venetian paving](docs/previews/venetian-paving_shader-ball_studio.jpg)](docs/previews/venetian-paving_shader-ball_studio.jpg) |
| [![Granite slabs](docs/previews/granite-slabs_floor_noon.jpg)](docs/previews/granite-slabs_floor_noon.jpg) | [![Old stone wall](docs/previews/old-stone-wall_cube_noon.jpg)](docs/previews/old-stone-wall_cube_noon.jpg) |

More in [docs/previews](docs/previews).

## Use

![The Photo screen](docs/photo.png)

1. **Photo.** Open a photo or drop one. Its light and color settings are on the left. A click selects the surface under the pointer; Smaller, Larger, Add, Remove and Draw around correct it. A square shows the part that will repeat, laid flat on the surface: Relief finds the direction of a wall or a floor by itself. When it is wrong, choose "4 corners" and click the four corners of anything that is a rectangle in reality. "Looks like" is a guess: choose the right kind when it is wrong, it sets how strong the relief is. Then "Make material".
2. **Material.** The 3D view, the maps in a row under it, and the settings of the map you click. The eye on a map shows it on the object. Raise, Lower and Flatten paint the height by hand.
3. **3D view.** The same object alone, in six lights or in one of yours.
4. **Library.** Everything you saved.

1K is made first. 2K, 4K and 8K are made when you ask for them, and stay ready.

**Upscaler.** When the photo has fewer pixels than the maps, "Apply upscaler" enlarges it first. *Clean* sharpens what is there. *Detail* also adds grain in the style of the surface. Strength goes from 0 to 200; 100 follows how blurred the photo is.

| Keys | |
|---|---|
| Ctrl+O | Open a photo |
| Ctrl+S | Save |
| Ctrl+E | Export the maps |
| Ctrl+Z | Undo |
| Ctrl+Y | Redo |

**Regenerate.** Reads the height from the photo again in another way: by color, by dark or bright pieces, flat with cracks, and more. The four pictures show the material on the left and its height on the right; "Before" is what you had. On 90 scans with a known height, the best of the four after one click was clearly closer to the truth than the first try on one surface out of four (average match 0.38, then 0.44). The first try stays the most probable.

**Your own model.** "Import model" opens OBJ, FBX, USD, USDA, USDC and USDZ, 4 million triangles at most. Whatever its size in the file, it comes out as large as the shader ball, upright and on the floor, with the material at a matching scale. An OBJ file does not say which way is up: "Turn upright" turns one that lies on its side. "Hide floor" takes the floor away to look from underneath, "Free camera" flies around, F brings the view back, "Remove model" takes the model out again.

**Your own light.** "Import HDRI" in the 3D view opens HDR, EXR, PNG and JPG; an HDR or EXR can also be dropped on the window. A 360° panorama, twice as wide as high, is best. Any other picture goes around twice, the second time mirrored. Relief takes the sun out of the picture, so that it throws a real shadow, and evens the brightness. PNG and JPG end at white: small burnt-out spots are taken for lamps. EXR packed as B44 or DWA is not read: save it as ZIP or PIZ.

**Settings.** The gear at the top right: what a new material starts with, the object and the light Relief opens with, the export, the folder of the library, and the connection for AI apps. The object can be a model of yours, and the light an HDRI of yours. When the file is not there, the shader ball or the studio light takes its place, and the next start looks for it again.

**Files.** Each saved material has a folder in `Documents\Relief`: its settings, the pixels of the photo it was made from, a picture, and the maps you export (`1K`, `2K`, `4K`, `8K`). Materials that are not saved yet wait in `%LOCALAPPDATA%\Relief`. A deleted material goes to the Recycle Bin.

**Export.** *Light*: base color, normal and ARM (AO, roughness, metal) as JPEG, height as a PNG of 16 bits at half the size. *Lossless*: six PNG, height in 16 bits. The window tells the weight before you export.

## Connect an AI

Claude and other AI apps can work in the window of Relief through the [Model Context Protocol](https://modelcontextprotocol.io) (MCP): open a photo, correct its light, select a surface, make the material, look at it, change it, paint its height, save and export. 18 tools, listed in `src/tools.json`. You see every step, and Undo takes it back. No tool deletes anything.

Press the gear, then Connect an AI: On. The buttons copy what each app asks for:

| | |
|---|---|
| Claude Code | `claude mcp add --scope user relief -- "C:\...\Relief.exe" --mcp` |
| Claude app | the same program and `--mcp`, for `claude_desktop_config.json` |
| Codex | `codex mcp add relief -- "C:\...\Relief.exe" --mcp`. The app, the terminal and the editor share it |
| DeepSeek | an entry for `cordis.patch.yml` of [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness), in `$DSH_HOME`. Add it to what is there. With DeepSeek as the model of Claude Code or Codex, use their line |
| Other app | the address `http://127.0.0.1:47815/mcp` and the header `Authorization: Bearer <key>` |

Codex stops waiting after a minute. If 8K takes longer on your computer, write `tool_timeout_sec = 180` under `[mcp_servers.relief]` in its `config.toml`.

It is off until you turn it on. It answers this computer only, and only with a key that Relief makes at random. With `--mcp` you never see the key: Relief hands it over itself, and opens when it is closed. "Change the key" is for the last way: it shuts out every app that has the old one.

An AI app sees the pictures that Relief shows it and may send them to its own service. It can open photos and models from this computer when it knows their path, no other kind of file.

## Needs

Windows 10 or 11 with Microsoft Edge WebView2 (part of Windows 11) and a graphics card that runs WebGL 2.

## How it is made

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
| `app/app.js`, `cut.js`, `pbr.js`, `model.js`, `ball.js`, `index.html` | Made by `tools/make.py` from the mockup. Do not edit them here. |

No library of ready materials: every map is computed from the pixels of the photo. The upscaler is a very small network of our own, inside `pbr.js`; it runs on the graphics card.

## Build

Rust (MSVC) on Windows.

```
python tools/make.py <folder of the mockup>
cargo build --release
```

The mockup is not in this repository, and `cargo build` does not need it: `app/` is complete and readable. A debug build reads `app/` from the disk, so a change shows after a restart. `--features devtools` opens the developer tools.

## Test

```
cargo test
python tests/photos.py
node tests/run.mjs
```

`tests/run.mjs` drives the real program through Playwright (`PLAYWRIGHT` is the folder that holds it), off the screen and with a library of its own. "reveal" opens two Explorer windows for a moment. "gone" leaves small folders in the Recycle Bin. `node tests/shapes.mjs` needs no program: it reads the same object from every file in `tests/models` and compares size, place and direction. `tests/nothing.ps1` checks the message shown when WebView2 is missing.

## Credits

Inspired by how [Caldera](https://github.com/gokayfem/caldera) and GLSL Studies by gokayfem build materials from layers. The code here is our own.

The photos of the examples and of `tests/real` are Red Wall, Roofless Ruins and Rhodes Memorial by Greg Zaal and Rico Cilliers, from [Poly Haven](https://polyhaven.com), CC0.

The object of the 3D view is the shader ball of [MaterialX](https://github.com/AcademySoftwareFoundation/MaterialX) (Apache License 2.0).

## Licence

Free, with its source to read, under the [dt48plus Freeware Licence](LICENSE.md). What is not ours: [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
