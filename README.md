# 3D Scratch

A desktop browser voxel workshop with a finite stage, programmable sprites and editable costumes. The sample project opens on Pinebrook Island. Everything runs locally. Build visual programs with Scratch Blocks or use the included TypeScript macros.

![Pinebrook Island in the editor](docs/editor.png)

## Start here

From the checkout, run `npm run dev` and open the local address Vite prints. The working checkout already has its dependencies. A fresh checkout needs Git, Node.js 22.12 or newer within the 22 series, npm and `npm ci`. Use a desktop browser with WebGL and a mouse.

1. Drag the island to orbit. Scroll to zoom. Right-click a block face to build and left-click a block to remove it. Use **Ctrl Z** to undo.
2. Select **Fox**. Use the arrows and Page Up / Down to move it. Try a turn, switch costumes, or press the small play button beside **Costumes**.
3. Choose **Edit costume**. The box now contains only that costume. The red cell is its origin. Try a different material, place a block and press **Done**.
4. Switch to **Code**. Choose **Fox** and try the green flag. Press **Space** for bee clones or **B** for a staircase. Stop with the red square and choose **Restore** to edit again. See [Programming in 3D Scratch](docs/blocks.md).
5. Open **Macros** and try **Rainbow arch**. **Restore** discards the preview. **Keep** makes the entire result one undoable edit.
6. In **Build**, press **F** to fly. Press **Esc** to release the mouse. **Home** returns to an external view of the selection or build.
7. Select **Bee**, choose **Follow sprite** in the view menu and run **Pilot a sprite**. Steer with the arrow keys and change altitude with Page Up / Down. Press Esc to return to the original pose.

## Editor controls

| Action | Mouse or key |
| --- | --- |
| Orbit, pan, zoom | Drag, Shift-drag or middle drag, wheel |
| Build mode | B, then right-click to place, left-click to remove |
| Place the first voxel | Right-click the floor grid of an empty box |
| Recolor an existing voxel | P and left-click |
| Sample a material | Middle-click, or I and left-click |
| Select and replace a hotbar slot | 1–9, then E or click a swatch |
| Free flight | F, mouse look, WASD, Space up, Shift down |
| Change material in flight | Wheel |
| Release and recapture the mouse | Esc, then click the view |
| Camera presets | View menu at the upper left |
| Grid, focus mode, controls | G, V, ? |
| Move a selected sprite | Left / right along X, up / down along Z, Page Up / Down along Y |
| Duplicate, rename, save or delete an asset | Right-click its sprite, costume or backdrop thumbnail |
| Rotate, flip, translate or resize | Choose **Transform costume** in the costume editor or **Transform backdrop** on the stage |
| Turn a sprite | X, Y or Z buttons in the inspector. Shift-click reverses the turn |
| Undo and redo | Ctrl Z and Ctrl Shift Z |
| Open and save | Ctrl O and Ctrl S |

**New** offers an empty stage, a grass floor or the sample island. **Save** downloads a new `.3dscratch` file. Check that the download completed before closing the page. There is no autosave or server storage.

## Backdrops and reusable assets

Select **Stage** in Build. Use **+** by **Backdrops** to add an empty one, or right-click a thumbnail and choose **Duplicate** to start with a copy. Select a thumbnail to edit that backdrop with the usual tools. All backdrops have the same size and share sprites and scripts. In Code, use Looks to switch backdrops and Events to respond to a change.

Right-click a thumbnail to save an individual file. Use **Open** or the import button beside **Scene**, **Costumes** or **Backdrops** to bring it into another project. Import adds an independent copy. Name collisions receive a numeric suffix. Saving an asset leaves unsaved project edits marked.

| File | Includes | Import |
| --- | --- | --- |
| `.3dsprite` | All costumes, scripts, current pose and visibility | Position adjusts to fit the stage if needed |
| `.3dcostume` | Name, voxel box and origin | Select a sprite first. The new costume becomes active |
| `.3dbackdrop` | Name and voxel box | Dimensions must match the stage |

Sprite scripts keep references to other sprites and backdrops by name. Check menus marked **(missing)** after importing. The named assets can be added later.

## Transforming costumes and backdrops

Choose **Edit costume → Transform costume** or **Stage → Transform backdrop**. Drag to orbit and scroll to zoom in the live preview. The frame button shows the whole box. **Apply** commits all changes as one undoable edit. **Reset** clears the controls. **Cancel** or **Esc** restores the original.

![Live preview of Fox translated four cells left with Extend selected](docs/transform.png)

The controls take effect from top to bottom.

1. **Rotate and flip** move the origin with the artwork. Pick X, Y or Z for a 90° turn or a mirror. Shift-click reverses a turn. Backdrop turns require equal dimensions on the other two axes.
2. **Translate** moves the artwork relative to the origin by signed X, Y and Z amounts. For example, enter 2 for Y to lift one animation frame by two cells. **Keep size** blocks moves that would lose voxels. **Crop** discards cells outside the box. **Extend** adds only the space needed on the crossed faces.
3. **Resize** adjusts each face independently. A positive number adds layers on that side. A negative number cuts layers away. **Fit to content** sets all six values to trim empty margins while keeping the origin inside. An empty costume fits into a single cell.

Watch the size, origin and discarded voxel count before applying. Adding layers on a negative face increases the coordinates of both the artwork and the origin, preserving alignment. Each costume axis can span 1–64 cells. Resize and Extend are available only for costumes. All backdrops keep the stage dimensions and sprites stay in place.

## Model and file format

- Coordinates start at zero. Y is height. Stage dimensions default to 128 × 128 × 128 and each axis can range from 1 to 256. Costumes default to 16³ and allow 1 to 64 per axis.
- Each cell uses one byte. Zero means air. The shared versioned palette contains 15 procedural textures and 240 solid colors. Each 128³ backdrop contributes exactly 2 MiB to the uncompressed file. Rendering uses additional memory, including noa's 16-bit chunk buffers.
- Each sprite has an integer position and one of 24 axis-aligned orientations. The active costume's origin lands at the sprite position. A move, turn or costume switch must keep the origin and all occupied cells inside the stage. Empty margins can overhang. Sprites and scenery can overlap.
- This build allows up to 64 backdrops, 64 sprites, 32 costumes per sprite and 32 MiB of raw voxel data per project. These are editor limits. Highly fragmented scenes can run out of graphics memory sooner. Edit history holds up to 256 actions and budgets 32 MiB for retained edits, always allowing the latest action.
- New files begin with `3DSC3`, then a little-endian 32-bit JSON header length, a UTF-8 header, backdrop bytes in stage order and costume bytes in sprite order. Z varies fastest, then Y, then X. The header records the dimensions, names, active backdrop and costumes, origins, visibility and transforms. The header also stores validated block programs for the stage and each sprite. The reader opens `3DSC1` and `3DSC2` projects with one backdrop. Individual assets use the same structure with type tags `3DSP1`, `3DCO1` and `3DBG1`. Camera, undo history, hotbar, runtime data and TypeScript macros stay outside the file.

## Architecture

| Directory | Responsibility |
| --- | --- |
| [src/model](src/model) | Geometry, picking, camera math, editing rules, history and file codec. No DOM, noa or Babylon imports |
| [src/model/script](src/model/script) | Block vocabulary, validation, 30 Hz scheduler, actor operations and example scripts |
| [src/view](src/view) | noa and Babylon integration, terrain chunks, sprite meshes, guides and browser input |
| [src/ui](src/ui) | Scene and costume panels, dialogs, file handling, commands and playback timing |
| [src/ui/code](src/ui/code) | Scratch Blocks adapter, palette, workspace and browser playback clock |
| [tests](tests) | Node model tests, chunk tests and Chrome smoke test |

The stage and costumes use the same voxel model and editing tools. The renderer loads occupied terrain and an air border. Independent sprite meshes move and rotate without writing into terrain. The Scratch Blocks editor loads on demand. The 3D interpreter runs independently of the Scratch VM and uses its own project format. See [Writing a macro](docs/macros.md) for the programming interface.

## Verification

- `npm test` compiles the pure model and chunk utilities with TypeScript, then runs the Node tests.
- `npm run build` type-checks the application and creates a production build in `dist/`.
- `npm run test:browser` builds the application, starts a loopback preview, tests block editing, playback, cloning, persistence and voxel editing in headless Chrome through a private debugging pipe and removes the temporary profile. It uses `google-chrome` by default. Set `CHROME_BIN` to a different Chrome executable if necessary.
- `npm run preview` serves an existing production build.
