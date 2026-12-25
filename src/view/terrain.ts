import type { Engine } from 'noa-engine'
import { Color3 } from '@babylonjs/core/Maths/math.color'
import { palette } from '../model/palette.ts'
import type { VoxelBox } from '../model/project.ts'
import type { Vec } from '../model/geometry.ts'
import { tile } from './tiles.ts'

import { visibleChunks, ensureNeighbors, copyChunk } from './chunks.ts'
interface ChunkArray { data: Uint16Array }

export class Terrain {
  private noa: Engine
  private box!: VoxelBox
  private revision = -1
  private visible = new Map<string, Vec>()

  constructor(noa: Engine) {
    this.noa = noa
    const registry = noa.registry
    registry.registerMaterial('grass-edge', { textureURL: tile(-1) })
    for (let i = 1; i < palette.length; i++) {
      const m = palette[i]
      registry.registerMaterial('m' + i, m.pattern ? { textureURL: tile(i) } :
        { color: Color3.FromHexString(m.color).asArray() })
      registry.registerBlock(i, { material: i === 1 ? ['m1', 'm2', 'grass-edge'] : 'm' + i })
    }
    noa.world.on('worldDataNeeded', (id: string, array: ChunkArray, x: number, y: number, z: number) => {
      const inside = copyChunk(this.box, array.data, x, y, z)
      noa.world.setChunkData(id, array, null, inside ? -1 : 0)
    })
  }

  show(box: VoxelBox) {
    if (box === this.box && this.revision === box.revision) return
    this.box = box
    this.revision = box.revision
    const next = visibleChunks(box)
    // An old region only needs clearing once. Re-request old and new chunks
    // together, since noa's deferred unload can race rapid costume switches.
    const refresh = new Map([...this.visible, ...next])
    for (const p of refresh.values()) this.noa.world.manuallyLoadChunk(...p)
    this.visible = next
  }

  update(p: Vec) {
    this.revision = this.box.revision
    for (const origin of ensureNeighbors(this.visible, p).values())
      this.noa.world.manuallyLoadChunk(...origin)
    this.noa.setBlock(this.box.get(...p), ...p)
  }
}
