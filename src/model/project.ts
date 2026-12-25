import type { Program } from './script/program.ts'
import { add, axes, clamp, identity, inside, rotate, sub, volume } from './geometry.ts'
import type { Axes, Bounds, Vec } from './geometry.ts'

export const MAX_STAGE = 256
export const MAX_COSTUME = 64
export const MAX_BACKDROPS = 64
export const MAX_SPRITES = 64
export const MAX_COSTUMES = 32
export const MAX_BYTES = 32 * 1024 * 1024

export function validSize(size: Vec, limit: number) {
  return size.length === 3 && size.every(n => Number.isInteger(n) && n >= 1 && n <= limit)
}

// Z is contiguous, matching noa's chunk storage. Zero always means air.
export class VoxelBox {
  readonly size: Vec
  readonly data: Uint8Array
  private bounds: Bounds | null | undefined
  revision = 0

  constructor(size: Vec, data?: Uint8Array) {
    if (!validSize(size, MAX_STAGE) || (data && data.length !== volume(size))) {
      throw new Error('Invalid voxel dimensions')
    }
    this.size = [...size]
    this.data = data ?? new Uint8Array(volume(size))
  }

  index(x: number, y: number, z: number) {
    return (x * this.size[1] + y) * this.size[2] + z
  }

  get(x: number, y: number, z: number) {
    const [w, h, d] = this.size
    if (x < 0 || y < 0 || z < 0 || x >= w || y >= h || z >= d ||
      !Number.isInteger(x) || !Number.isInteger(y) || !Number.isInteger(z)) return 0
    return this.data[this.index(x, y, z)]
  }

  set(p: Vec, id: number) {
    if (!inside(p, this.size) || !Number.isInteger(id) || id < 0 || id > 255) return false
    const index = this.index(...p)
    if (this.data[index] === id) return false
    this.data[index] = id
    this.bounds = undefined
    this.revision++
    return true
  }

  // Inclusive, order-independent corners. Intersect with the box instead of
  // clamping both endpoints, which would paint a face on a complete miss.
  fill(a: Vec, b: Vec, id: number) {
    if (!Number.isInteger(id) || id < 0 || id > 255 || !a.every(Number.isInteger) || !b.every(Number.isInteger)) return 0
    const lo = axes.map(i => Math.max(0, Math.min(a[i], b[i])))
    const hi = axes.map(i => Math.min(this.size[i] - 1, Math.max(a[i], b[i])))
    if (axes.some(i => hi[i] < lo[i])) return 0
    const depth = hi[2] - lo[2] + 1
    for (let x = lo[0]; x <= hi[0]; x++) for (let y = lo[1]; y <= hi[1]; y++) {
      const start = this.index(x, y, lo[2])
      this.data.fill(id, start, start + depth)
    }
    this.bounds = undefined
    this.revision++
    return (hi[0] - lo[0] + 1) * (hi[1] - lo[1] + 1) * depth
  }

  replaceData(data: Uint8Array) {
    if (data.length !== this.data.length) throw new Error('Voxel size mismatch')
    this.data.set(data)
    this.bounds = undefined
    this.revision++
  }

  // Apply a validated history delta without holding the entire preview alive.
  applyDelta(indices: Uint32Array, values: Uint8Array) {
    if (!indices.length) return
    for (let i = 0; i < indices.length; i++) this.data[indices[i]] = values[i]
    this.bounds = undefined
    this.revision++
  }

  occupied(): Bounds | null {
    if (this.bounds !== undefined) return this.bounds
    const min: Vec = [...this.size], max: Vec = [-1, -1, -1]
    const [, h, d] = this.size
    for (let i = 0; i < this.data.length; i++) {
      if (!this.data[i]) continue
      const x = Math.floor(i / (h * d)), y = Math.floor(i / d) % h, z = i % d
      min[0] = Math.min(min[0], x)
      min[1] = Math.min(min[1], y)
      min[2] = Math.min(min[2], z)
      max[0] = Math.max(max[0], x)
      max[1] = Math.max(max[1], y)
      max[2] = Math.max(max[2], z)
    }
    this.bounds = max[0] < 0 ? null : { min, max }
    return this.bounds
  }
}

export interface Costume { name: string, origin: Vec, box: VoxelBox }
export interface Sprite {
  scripts?: Program
  name: string
  position: Vec
  basis: Axes
  costumes: Costume[]
  active: number
  visible: boolean
}
export interface Backdrop { name: string, box: VoxelBox }

export class Project {
  scripts?: Program
  name: string
  backdrops: Backdrop[]
  activeBackdrop: number
  sprites: Sprite[]

  constructor(name: string, backdrops: Backdrop[], sprites: Sprite[] = [], active = 0) {
    this.name = name
    this.backdrops = backdrops
    this.activeBackdrop = active
    this.sprites = sprites
  }

  get backdrop() { return this.backdrops[this.activeBackdrop] }
  get stage() { return this.backdrop.box }
}

export function makeCostume(name: string, size: Vec): Costume {
  return { name, box: new VoxelBox(size), origin: [Math.floor(size[0] / 2), 0, Math.floor(size[2] / 2)] }
}

export function makeSprite(name: string, position: Vec, costume: Costume): Sprite {
  return { name, position, basis: identity(), costumes: [costume], active: 0, visible: true }
}

export const current = (s: Sprite) => s.costumes[s.active]

export function worldCell(s: Sprite, p: Vec): Vec {
  return add(s.position, rotate(s.basis, sub(p, current(s).origin)))
}

// A quarter turn is a signed axis permutation, so two opposite corners suffice.
export function spriteBounds(s: Sprite): Bounds {
  const b = current(s).box.occupied()
  if (!b) return { min: [...s.position], max: [...s.position] }
  const a = worldCell(s, b.min), z = worldCell(s, b.max)
  return {
    min: axes.map(i => Math.min(a[i], z[i])) as Vec,
    max: axes.map(i => Math.max(a[i], z[i])) as Vec,
  }
}

export function fits(s: Sprite, size: Vec) {
  const { min, max } = spriteBounds(s)
  return inside(s.position, size) && inside(min, size) && inside(max, size)
}

export function fittedPosition(s: Sprite, size: Vec): Vec | null {
  const { min, max } = spriteBounds(s)
  const position = axes.map(i => clamp(s.position[i], Math.max(0, s.position[i] - min[i]),
    Math.min(size[i] - 1, size[i] - 1 + s.position[i] - max[i]))) as Vec
  return fits({ ...s, position }, size) ? position : null
}

export function byteCount(p: Project) {
  return p.backdrops.reduce((n, b) => n + b.box.data.length, 0) + p.sprites.reduce((total, s) =>
    total + s.costumes.reduce((n, c) => n + c.box.data.length, 0), 0)
}

export function newProject(name: string, size: Vec, floor: boolean): Project {
  const stage = new VoxelBox(size)
  if (floor) {
    for (let x = 0; x < size[0]; x++) for (let z = 0; z < size[2]; z++) stage.set([x, 0, z], 1)
  }
  return new Project(name, [{ name: 'Backdrop 1', box: stage }])
}
