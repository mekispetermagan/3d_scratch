import type { VoxelBox } from '../model/project.ts'
import type { Vec } from '../model/geometry.ts'

export const side = 16
type Chunks = Map<string, Vec>

// noa needs an air border. A positive face belongs to the neighboring chunk
// even when that chunk is outside the editable volume. Corners affect AO.
function include(target: Chunks, x: number, y: number, z: number) {
  for (let dx = -side; dx <= side; dx += side) {
    for (let dy = -side; dy <= side; dy += side) {
      for (let dz = -side; dz <= side; dz += side) {
        const origin: Vec = [x + dx, y + dy, z + dz]
        target.set(origin.join(), origin)
      }
    }
  }
}

function occupied(box: VoxelBox, x: number, y: number, z: number) {
  const endX = Math.min(x + side, box.size[0])
  const endY = Math.min(y + side, box.size[1])
  const width = Math.min(side, box.size[2] - z)
  for (let i = x; i < endX; i++) for (let j = y; j < endY; j++) {
    const start = box.index(i, j, z)
    for (let k = start; k < start + width; k++) if (box.data[k]) return true
  }
  return false
}

export function visibleChunks(box: VoxelBox): Chunks {
  const visible: Chunks = new Map()
  include(visible, 0, 0, 0) // The stationary physics player lives in chunk zero.
  const [w, h, d] = box.size
  for (let x = 0; x < w; x += side) for (let y = 0; y < h; y += side) for (let z = 0; z < d; z += side) {
    if (occupied(box, x, y, z)) include(visible, x, y, z)
  }
  return visible
}

export function ensureNeighbors(visible: Chunks, p: Vec) {
  const origin = p.map(n => n - n % side) as Vec
  const requests: Chunks = new Map()
  include(requests, ...origin)
  for (const [key, value] of requests) {
    if (visible.has(key)) requests.delete(key)
    else visible.set(key, value)
  }
  return requests
}

// The model and noa both store contiguous Z rows. Partial chunks and halo
// chunks are zero-padded by noa when allocating a new destination array.
export function copyChunk(box: VoxelBox, target: Uint16Array, x: number, y: number, z: number) {
  const [w, h, d] = box.size
  if (x < 0 || y < 0 || z < 0 || x >= w || y >= h || z >= d) return false
  for (let i = 0; i < Math.min(side, w - x); i++) {
    for (let j = 0; j < Math.min(side, h - y); j++) {
      const start = box.index(x + i, y + j, z)
      target.set(box.data.subarray(start, start + Math.min(side, d - z)), (i * side + j) * side)
    }
  }
  return true
}
