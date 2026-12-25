import { VoxelBox } from './project.ts'
import type { Vec } from './geometry.ts'

export type Transform = 'rotate' | 'flip'

// The mapping is a signed permutation plus translation into the positive
// octant. Apply exactly the same mapping to the costume's origin.
export function transformBox(source: VoxelBox, action: Transform, axis: number, reverse = false) {
  const size: Vec = [...source.size]
  const u = (axis + 1) % 3, v = (axis + 2) % 3
  if (action === 'rotate') {
    size[u] = source.size[v]
    size[v] = source.size[u]
  }
  const mirrored = action === 'flip' ? axis : reverse ? v : u
  function map(p: Vec): Vec {
    const q: Vec = [...p]
    if (action === 'rotate') {
      q[u] = p[v]
      q[v] = p[u]
    }
    q[mirrored] = size[mirrored] - 1 - q[mirrored]
    return q
  }

  // Increment linear offsets instead of allocating coordinates per voxel.
  const box = new VoxelBox(size)
  const offset = (p: Vec) => box.index(...map(p))
  const start = offset([0, 0, 0])
  const dx = offset([1, 0, 0]) - start
  const dy = offset([0, 1, 0]) - start
  const dz = offset([0, 0, 1]) - start
  let i = 0
  for (let x = 0; x < source.size[0]; x++) for (let y = 0; y < source.size[1]; y++) {
    let dest = start + x * dx + y * dy
    for (let z = 0; z < source.size[2]; z++, dest += dz) box.data[dest] = source.data[i++]
  }
  return { box, map }
}

export function canRotate(size: Vec, axis: number) {
  return size[(axis + 1) % 3] === size[(axis + 2) % 3]
}
