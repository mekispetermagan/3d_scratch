import { add, axes, clamp, dot, inside, scale, sub } from './geometry.ts'
import type { Vec } from './geometry.ts'
import { current } from './project.ts'
import type { Sprite, VoxelBox } from './project.ts'

export interface Hit {
  cell: Vec
  normal: Vec
  distance: number
  id: number
}

// Traverse cells in ray order. Starting at the finite box's entry face also
// lets us target the first voxel from an overview outside a small costume.
export function cast(box: VoxelBox, origin: Vec, dir: Vec, floor = false): Hit | null {
  let enter = 0, exit = Infinity
  let normal: Vec = [0, 0, 0]
  const step = dir.map(Math.sign) as Vec
  for (const i of axes) {
    if (!step[i]) {
      if (origin[i] < 0 || origin[i] >= box.size[i]) return null
      continue
    }
    const a = -origin[i] / dir[i], b = (box.size[i] - origin[i]) / dir[i]
    if (Math.min(a, b) >= enter) {
      enter = Math.min(a, b)
      normal = [0, 0, 0]
      normal[i] = -step[i]
    }
    exit = Math.min(exit, Math.max(a, b))
  }
  if (enter >= exit || !isFinite(exit)) return null
  const p = add(origin, scale(dir, enter + 1e-6))
  const cell = axes.map(i => clamp(Math.floor(p[i]), 0, box.size[i] - 1)) as Vec
  const next = axes.map(i => !step[i] ? Infinity :
    (cell[i] + (step[i] > 0 ? 1 : 0) - origin[i]) / dir[i])
  while (inside(cell, box.size)) {
    const id = box.get(...cell)
    if (id) return { cell, normal, distance: enter, id }
    let i = next[0] < next[1] ? 0 : 1
    if (next[2] < next[i]) i = 2
    if (floor && i === 1 && cell[1] === 0 && step[1] === -1)
      return { cell, normal: [0, 1, 0], distance: next[1], id: 0 }
    cell[i] += step[i]
    enter = next[i]
    next[i] += Math.abs(1 / dir[i])
    normal = [0, 0, 0]
    normal[i] = -step[i]
  }
  return null
}

export function hitSprite(s: Sprite, eye: Vec, direction: Vec) {
  const local = (v: Vec) => s.basis.map(axis => dot(axis, v)) as Vec
  const center: Vec = [.5, .5, .5]
  const costume = current(s)
  const origin = add(add(costume.origin, center), local(sub(eye, add(s.position, center))))
  return cast(costume.box, origin, local(direction))
}
