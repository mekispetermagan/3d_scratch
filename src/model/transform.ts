import { MAX_COSTUME, validSize, VoxelBox } from './project.ts'
import { add, axes, inside } from './geometry.ts'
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

// A missing origin identifies a backdrop. Previews own new boxes only when
// the geometry changes, so none of these operations mutate the edited asset.
export interface Shape {
  box: VoxelBox
  origin?: Vec
  discarded: number
}

export type Boundary = 'keep' | 'crop' | 'extend'
export interface Margins { low: Vec, high: Vec }

export function reorient(source: Shape, action: Transform, axis: number, reverse = false): Shape | string {
  if (!Number.isInteger(axis) || axis < 0 || axis > 2) return 'Choose X, Y or Z.'
  if (!source.origin && action === 'rotate' && !canRotate(source.box.size, axis))
    return 'The perpendicular stage dimensions must match.'
  const { box, map } = transformBox(source.box, action, axis, reverse)
  return { ...source, box, origin: source.origin && map(source.origin) }
}

// Positive margins add space on that face. Include the pivot in the tight
// bounds, even if the costume is empty or the pivot is outside the artwork.
export function fitMargins(box: VoxelBox, origin: Vec): Margins {
  const b = box.occupied()
  return {
    low: axes.map(i => -Math.min(origin[i], b?.min[i] ?? origin[i]) || 0) as Vec,
    high: axes.map(i => Math.max(origin[i], b?.max[i] ?? origin[i]) + 1 - box.size[i]) as Vec,
  }
}

function integerVector(v: Vec) { return v.length === 3 && v.every(Number.isSafeInteger) }

// Translate the surviving part of the old box into the new one. Copy whole
// Z rows and count only solid cells in the parts that fall outside.
function remap(source: Shape, margins: Margins, delta: Vec): Shape | string {
  const { box, origin } = source
  const { low, high } = margins
  if (axes.every(i => low[i] === 0 && high[i] === 0 && delta[i] === 0)) return source
  const size = add(add(box.size, low), high)
  const pivot = origin && add(origin, low)
  if (origin && !validSize(size, MAX_COSTUME)) return 'Each costume dimension must be between 1 and 64.'
  if (pivot && !inside(pivot, size)) return 'Keep the origin inside the costume.'
  const shift = add(low, delta)

  const result = new VoxelBox(size)
  let discarded = source.discarded
  const bounds = box.occupied()
  if (bounds) {
    const [dx, dy, dz] = shift
    const z0 = Math.max(bounds.min[2], -dz)
    const z1 = Math.min(bounds.max[2] + 1, size[2] - dz)
    function count(start: number, end: number) {
      for (let i = start; i < end; i++) if (box.data[i]) discarded++
    }
    for (let x = bounds.min[0]; x <= bounds.max[0]; x++) for (let y = bounds.min[1]; y <= bounds.max[1]; y++) {
      const row = box.index(x, y, 0)
      const first = row + bounds.min[2], end = row + bounds.max[2] + 1
      if (x + dx < 0 || x + dx >= size[0] || y + dy < 0 || y + dy >= size[1] || z0 >= z1) {
        count(first, end)
        continue
      }
      count(first, row + z0)
      count(row + z1, end)
      result.data.set(box.data.subarray(row + z0, row + z1), result.index(x + dx, y + dy, z0 + dz))
    }
  }
  return { box: result, origin: pivot, discarded }
}

export function resize(source: Shape, margins: Margins): Shape | string {
  if (!source.origin) return 'Backdrops share the stage dimensions.'
  if (!integerVector(margins.low) || !integerVector(margins.high)) return 'Enter whole numbers for all six faces.'
  return remap(source, margins, [0, 0, 0])
}

export function translate(source: Shape, delta: Vec, mode: Boundary): Shape | string {
  if (!integerVector(delta)) return 'Enter a whole number for each movement.'
  if (mode === 'extend' && !source.origin) return 'Backdrops share the stage dimensions.'
  if (delta.every(v => !v)) return source
  const bounds = source.box.occupied()
  if (!bounds) return source
  const margins: Margins = { low: [0, 0, 0], high: [0, 0, 0] }
  for (const i of axes) {
    const low = Math.max(0, -bounds.min[i] - delta[i])
    const high = Math.max(0, bounds.max[i] + delta[i] + 1 - source.box.size[i])
    if (mode === 'keep' && (low || high))
      return source.origin ? 'Movement exceeds the box. Choose Crop or Extend.' : 'Movement exceeds the stage. Choose Crop.'
    if (mode === 'extend') {
      margins.low[i] = low
      margins.high[i] = high
    }
  }
  return remap(source, margins, delta)
}
