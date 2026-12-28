# Guide

[Back to the front page](../README.md)

## Photo

Open a photo or drop one. Its light and color settings are on the left. A click selects the surface under the pointer; Smaller, Larger, Add, Remove and Draw around correct it. A square shows the part that will repeat, laid flat on the surface: Relief finds the direction of a wall or a floor by itself. When it is wrong, choose "4 corners" and click the four corners of anything that is a rectangle in reality. "Looks like" is a guess: choose the right kind when it is wrong, it sets how strong the relief is. Then "Make material".

## Material

The 3D view, the maps in a row under it, and the settings of the map you click. The eye on a map shows it on the object, and stays there until you put it on another one. Raise, Lower and Flatten paint the height by hand.

## 3D view

The same object alone, in six lights or in one of yours. The camera button saves a picture of the view, 3840 pixels wide, in `Documents\Relief\Screenshots` and opens that folder.

## Library

Everything you saved.

## MatSynth

The box at the top right of the Material screen puts years outside on the material. It is ticked for every new material. A material made with an older version opens without it and looks as it did; tick the box to try it.

Press Advanced for its sliders:

- *Moss* grows in hollows and joints, where water stays. It fills the small relief and stands on it in cushions.
- *Dust* lies in hollows and as a thin film, and makes the surface matte. Its color is half earth, half the color of the surface.
- *Worn edges* makes what sticks out lighter and smoother.
- *Streaks* are the dark runs that water leaves below hollows and joints. They run down the picture: leave them at 0 for a floor.

Relief chooses the first values from what the surface looks like: stone gets all four, ground no streaks, wood, metal and paint no moss, fabric only a little dust and wear, plants only a little dust. "Another one" beside Pattern puts the patches somewhere else. The color settings work on top of it, and Regenerate keeps it as it is. A surface that is nearly flat gets little of it, because there are few hollows to follow.

## Resolution

1K is made first. 2K, 4K and 8K are made when you ask for them, and stay ready.

## Upscaler

When the photo has fewer pixels than the maps, "Apply upscaler" enlarges it first. *Clean* sharpens what is there. *Detail* also adds grain in the style of the surface. Strength goes from 0 to 200; 100 follows how blurred the photo is.

## Joints

On bricks, tiles and slabs Relief looks for the lines between the pieces and makes them low, whatever their color. When it finds them, the settings of the Height map have a Joints slider: 100 is deep, 0 is level, below 0 they stand out. A dark brick and a hole look alike in a photo: a missing brick may come out too high, Lower paints it down.

A material made before 28 December 2026 keeps the height it had, without this slider. Make it again from the photo to get the joints.

## Regenerate

Reads the height from the photo again in another way: by joints, by color, by dark or bright pieces, flat with cracks, and more. The four pictures show the material on the left and its height on the right; "Before" is what you had. The first try stays the most probable: press Regenerate when it looks wrong, not to look for a better one each time.

## Your own model

"Import model" opens OBJ, FBX, USD, USDA, USDC and USDZ, 4 million triangles at most. Whatever its size in the file, it comes out as large as the shader ball, upright and on the floor, with the material at a matching scale. An OBJ file does not say which way is up: "Turn upright" turns one that lies on its side. "Hide floor" takes the floor away to look from underneath, "Free camera" flies around, F brings the view back, "Remove model" takes the model out again.

## Your own light

"Import HDRI" in the 3D view opens HDR, EXR, PNG and JPG; an HDR or EXR can also be dropped on the window. A 360° panorama, twice as wide as high, is best. Any other picture goes around twice, the second time mirrored. Relief takes the sun out of the picture, so that it throws a real shadow, and evens the brightness. PNG and JPG end at white: small burnt-out spots are taken for lamps. EXR packed as B44 or DWA is not read: save it as ZIP or PIZ.

## Settings

The gear at the top right: what a new material starts with, the object and the light Relief opens with, the export, the folder of the library, and the connection for AI apps. The object can be a model of yours, and the light an HDRI of yours. When the file is not there, the shader ball or the studio light takes its place, and the next start looks for it again.

## Files

Each saved material has a folder in `Documents\Relief`, or in the library folder you chose in the settings: its settings, the pixels of the photo it was made from, a picture, and the maps you export (`1K`, `2K`, `4K`, `8K`). Materials that are not saved yet wait in `%LOCALAPPDATA%\Relief`. A deleted material goes to the Recycle Bin.

## Export

*Light*: base color, normal and ARM (AO, roughness, metal) as JPEG, height as a PNG of 16 bits at half the size. *Lossless*: six PNG, height in 16 bits. The window tells the weight before you export.

## Keys

| Key | |
|---|---|
| Ctrl+O | Open a photo |
| Ctrl+S | Save |
| Ctrl+E | Export the maps |
| Ctrl+Z | Undo |
| Ctrl+Y | Redo |
