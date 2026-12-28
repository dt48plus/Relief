# Relief

A photo becomes a material. Open a photo, click a surface, and get maps that repeat without a seam: color, height, normal, roughness, metal and ambient occlusion, up to 8K.

[![A rock made from a photo, in the Material screen](docs/material.jpg)](docs/material_4k.jpg)

Windows 10 and 11. Free, source included. By [dt48plus](https://ilhanturan.fr) (Ilhan Turan).

Everything runs on your computer: no account, no cloud, one program of about 2 MB.

## Download and start

The download is on the [releases](../../releases) page.

1. Download `Relief-v1.1.0.zip`, or the newest version there, and unzip it where you like.
2. Run `Relief.exe`. There is no installer.

The program is not signed, so Windows may say "Windows protected your PC" the first time. Press "More info", then "Run anyway". Do this only with a file from this page.

**Needs:** a graphics card that runs WebGL 2, and Microsoft Edge WebView2. WebView2 is part of Windows 11 and of most Windows 10; if it is missing, get it from [Microsoft](https://developer.microsoft.com/microsoft-edge/webview2/).

**Update:** close Relief and replace `Relief.exe` with the one of the newest zip. Your materials and settings stay, and the materials you already have keep their look.

**Remove:** delete `Relief.exe` and the folder `%LOCALAPPDATA%\Relief`. That folder holds your settings and the materials you have not saved: save first what you want to keep. Your saved materials are in `Documents\Relief`, or in the library folder you chose: delete that one only if you do not want them any more.

**A problem?** Write it in the [issues](../../issues), with the photo if you can share it.

## From the photo to the maps

[![From the photo to color, height, normal and roughness](docs/photo_to_maps.jpg)](docs/photo_to_maps_4k.jpg)

Four surfaces from three real photos: the part that was chosen, then color, height, normal and roughness as Relief made them. The maps are not retouched. The colors of the first and the last photo were adjusted with the photo settings of the program: the last one was taken at dusk. These examples are from version 1.0.0.

| | |
|---|---|
| [![Cliff rock](docs/small/cliff-rock.jpg)](docs/previews/cliff-rock_shader-ball_studio.jpg) | [![Brick wall](docs/small/brick-wall.jpg)](docs/previews/brick-wall_shader-ball_studio.jpg) |
| [![Venetian paving](docs/small/venetian-paving.jpg)](docs/previews/venetian-paving_shader-ball_studio.jpg) | [![Old stone wall](docs/small/old-stone-wall.jpg)](docs/previews/old-stone-wall_cube_noon.jpg) |

Click any picture of this page for its large version. More in [docs/previews](docs/previews).

## MatSynth

[![The same rock without and with MatSynth](docs/matsynth.jpg)](docs/matsynth_4k.jpg)

New in 1.1.0. A photo shows a surface on one day. MatSynth adds the years: moss in the damp hollows, dust where nothing washes it away, edges worn light, dark streaks below the joints. It reads the relief of your own material to know where each one belongs, so a brick wall gets moss in its joints and a rock in its cracks. Color, height, normal, roughness and metal change together, the tile still repeats without a seam, and every size and export has it.

It is a box at the top right of the Material screen, ticked for every new material. Advanced opens its four sliders, Moss, Dust, Worn edges and Streaks, and lays the patches elsewhere. It works on any surface; where it starts depends on what the surface is, and wood, plants, metal, paint and fabric start without moss. Untick it and you have the material of the photo alone again. The first picture of this page has it; the maps and the examples under that one were made without it.

## Joints

[![The height of the same wall in 1.0.0 and in 1.1.0](docs/joints.jpg)](docs/joints_4k.jpg)

Also new in 1.1.0. One photo does not say what is high and what is low: pale mortar could come out above the bricks, and a pale brick above its neighbors. Relief now looks for the lines that cut a surface into pieces, pale or dark, and lays them low. The shape of each brick then comes from its own grain, not from its color. The strength of the relief also follows the photo, where every stone surface was given the same steepness before.

Where joints are found, the Height settings have a slider for them, from raised to deep. Not every wall is found: joints that are very wide or often broken keep the reading of before, and Regenerate offers others. The materials you already have keep their look.

## Use

[![The Photo screen](docs/photo.jpg)](docs/photo_4k.jpg)

1. Open a photo and click a surface. Relief finds the direction of the wall or the floor and lays it flat. On a rough surface, like this cliff, you can place the four corners yourself.
2. Press "Make material". You see it on a 3D object, with its maps in a row below.
3. Change what you want: the strength of the relief, the roughness, the color. Paint the height by hand, or press Regenerate for another reading of the photo.
4. Choose 1K, 2K, 4K or 8K and export: PNG with a height in 16 bits, or light JPEG.

You can also look at the material on your own model (OBJ, FBX, USD) and in your own light (HDR, EXR, PNG, JPG), and enlarge a small photo with the built-in upscaler. Everything is in the [guide](docs/GUIDE.md).

## Connect an AI

Claude, Codex, DeepSeek and other AI apps can work in the window of Relief through MCP. It is off until you turn it on. The AI app sees the pictures that Relief shows it and may send them to its own service. [How to connect](docs/AI.md).

## Source

The complete source is here to read, build and change for your own use: [how Relief is made](docs/BUILD.md).

## Credits

Inspired by how [Caldera](https://github.com/gokayfem/caldera) and [GLSL Studies](https://github.com/gokayfem/glsl-studies) by gokayfem build materials from layers. The code here is our own.

MatSynth is inspired by the weathering of [Mapsynth](https://github.com/xirtus/Mapsynth) by xirtus: moisture, dust, wear and moss that follow from the shape. It is written anew for the maps of a photo, without code or presets of that project, and is not made or approved by its author.

The photos of the examples are White Cliff Top, Red Wall, Roofless Ruins and Rhodes Memorial by Greg Zaal and Rico Cilliers, from [Poly Haven](https://polyhaven.com), CC0. The object of the 3D view is the shader ball of [MaterialX](https://github.com/AcademySoftwareFoundation/MaterialX) (Apache License 2.0).

## Licence

Free under the [dt48plus Freeware Licence](LICENSE.md). What is not ours: [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
