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
2. **Material.** The 3D view, the maps in a row under it, and the settings of the map you click. Raise, Lower and Flatten paint the height by hand.
3. **3D view.** The same object alone, in six lights.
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

**Files.** Each saved material has a folder in `Documents\Relief`: its settings, the pixels of the photo it was made from, a picture, and the maps you export (`1K`, `2K`, `4K`, `8K`). Materials that are not saved yet wait in `%LOCALAPPDATA%\Relief`. A deleted material goes to the Recycle Bin.

**Export.** *Light*: base color, normal and ARM (AO, roughness, metal) as JPEG, height as a PNG of 16 bits at half the size. *Lossless*: six PNG, height in 16 bits. The window tells the weight before you export.

## Needs

Windows 10 or 11 with Microsoft Edge WebView2 (part of Windows 11) and a graphics card that runs WebGL 2.

## How it is made

| | |
|---|---|
| `src/main.rs` | The window. It shows the page of `app/` in WebView2 and answers its requests. |
| `src/files.rs` | The library on the disk. |
| `src/images.rs` | Maps on their way to PNG and JPEG, packed on all cores while the graphics card draws them. |
| `app/cut.js` | The engine on the processor, in its own thread: selection, straightening, tile, height, roughness. |
| `app/pbr.js` | The engine on the graphics card, in its own thread: detail for 2K to 8K, normal, AO, the 3D view, the brush. |
| `app/disk.js`, `app/view.js` | What real files need, and the small layer that draws the page. |
| `tools/notices.py` | Writes the list of what is not ours. |
| `app/app.js`, `cut.js`, `pbr.js`, `ball.js`, `index.html` | Made by `tools/make.py` from the mockup. Do not edit them here. |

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

`tests/run.mjs` drives the real program through Playwright (`PLAYWRIGHT` is the folder that holds it), off the screen and with a library of its own. "reveal" opens two Explorer windows for a moment. "gone" leaves small folders in the Recycle Bin. `tests/nothing.ps1` checks the message shown when WebView2 is missing.

## Credits

Inspired by how [Caldera](https://github.com/gokayfem/caldera) and GLSL Studies by gokayfem build materials from layers. The code here is our own.

The photos of the examples and of `tests/real` are Red Wall, Roofless Ruins and Rhodes Memorial by Greg Zaal and Rico Cilliers, from [Poly Haven](https://polyhaven.com), CC0.

The object of the 3D view is the shader ball of [MaterialX](https://github.com/AcademySoftwareFoundation/MaterialX) (Apache License 2.0).

## Licence

Free, with its source to read, under the [dt48plus Freeware Licence](LICENSE.md). What is not ours: [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
