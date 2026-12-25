# Writing a macro

Save your project before editing the source. Vite may reload the page when a TypeScript file changes.

Add a generator to the array in [macros.ts](../src/model/script/macros.ts). Open **Macros** on the stage to run it. Here is a staircase builder.

```ts
{
  name: 'Staircase',
  description: 'Climb one cell and lay a block under each step.',
  needsSprite: true,
  *run(stage) {
    const actor = stage.selected
    if (!actor) return
    for (let step = 0; step < 12; step++) {
      if (!actor.move([1, 1, 0])) break
      const [x, y, z] = actor.position
      stage.write([x, y - 1, z], 9)
      yield 0.2
    }
  },
},
```

A yield gives the browser a chance to draw the result and handle Restore. The number is a delay in seconds. Use finite loops or yield frequently. These are trusted, locally compiled TypeScript functions running on the main thread. A loop that never yields can freeze the tab. Project files may store visual block scripts. They cannot introduce TypeScript macros.

## Stage

| Operation | Meaning |
| --- | --- |
| `stage.size` | Width, height, depth |
| `stage.selected` | The selected sprite, falling back to the first sprite. May be undefined |
| `stage.actors`, `stage.find(name)` | All sprites or the first with that name |
| `stage.keyPressed('ArrowUp')` | Read a held key or a tap since the previous yield. Uses keyboard codes such as `KeyA` and `Space` |
| `stage.read([x,y,z])` | Material ID, zero for air, undefined outside the stage |
| `stage.write([x,y,z], id)` | Change a cell, returning true if it changed. Use zero to erase |
| `stage.fill(a, b, id)` | Fill the intersection of the inclusive box with the active backdrop. Returns the number of cells covered, including unchanged cells |
| `stage.backdropName`, `stage.backdropNumber` | Current name and one-based index |
| `stage.switchBackdrop(nameOrNumber)`, `stage.nextBackdrop()` | Switch by name or one-based index, or advance with wraparound. Returns true on change |

Changes to all visited backdrops and the final selection are kept or discarded together.

## Actor

| Operation | Meaning |
| --- | --- |
| `actor.position`, `actor.bounds` | World position and occupied extents |
| `actor.goTo([x,y,z])`, `actor.move([dx,dy,dz])` | Absolute and relative world motion |
| `actor.step('forward', 2)` | Local motion. Directions are forward, back, up, down, left and right |
| `actor.turn('y', -1)` | A quarter turn around world X, Y or Z. Omit the sign for a positive turn |
| `actor.costume`, `actor.count` | Zero-based costume index and number of costumes |
| `actor.wear(1)`, `actor.nextCostume()` | Select or advance the active costume |
| `actor.show()`, `actor.hide()`, `actor.visible` | Visibility |
| `actor.atEdge()` | Whether the sprite reaches a stage boundary |
| `actor.touchingTerrain()`, `actor.touching(other)` | Exact overlap of occupied voxels, including hidden actors. Adjacent faces alone do not count |
| `actor.stamp()` | Copy the active costume's occupied voxels into the stage using its current pose |

A fresh sprite faces negative Z. Local right points along negative X from that perspective. Motion and costume operations return false if the proposed pose is invalid. They allow overlap and check the destination only. Use single-cell steps and explicit sensing when intermediate obstacles matter.

The [script runtime](../src/model/script/stage.ts) works on a disposable copy of the stage and sprite poses. The UI schedules generator advances. **Restore** or Esc cancels the preview, and **Keep** records the current result even if the script is still running.
