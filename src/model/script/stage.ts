import { point, turnLocal, directionName, forward } from './orientation.ts'
import { add, axes, dot, inside, quarterTurn, rotate, sub } from '../geometry.ts'
import type { Vec } from '../geometry.ts'
import { current, fits, spriteBounds, worldCell, Project, VoxelBox } from '../project.ts'
import type { Sprite } from '../project.ts'

type Axis = 'x' | 'y' | 'z'
const directions: Record<string, Vec> = {
  forward: [0, 0, -1], back: [0, 0, 1], left: [1, 0, 0], right: [-1, 0, 0], up: [0, 1, 0], down: [0, -1, 0],
}
type Direction = 'forward' | 'back' | 'left' | 'right' | 'up' | 'down'

function someVoxel(stage: Stage, sprite: Sprite, test: (p: Vec, id: number) => boolean) {
  const box = current(sprite).box
  const b = box.occupied()
  if (!b) return false
  for (let x = b.min[0]; x <= b.max[0]; x++)
    for (let y = b.min[1]; y <= b.max[1]; y++)
      for (let z = b.min[2]; z <= b.max[2]; z++) {
        stage.scannedCells++
        const id = box.get(x, y, z)
        if (id && test(worldCell(sprite, [x, y, z]), id)) return true
      }
  return false
}

export class Actor {
  private sprite: Sprite
  private stage: Stage

  constructor(sprite: Sprite, stage: Stage) {
    this.sprite = sprite
    this.stage = stage
  }

  get name() { return this.sprite.name }
  get position(): Vec { return [...this.sprite.position] }
  get costume() { return this.sprite.active }
  get costumeName() { return current(this.sprite).name }
  get direction() { return directionName(forward(this.sprite.basis)) }
  get up() { return directionName(this.sprite.basis[1]) }
  get count() { return this.sprite.costumes.length }
  get visible() { return this.sprite.visible }
  get bounds() { return spriteBounds(this.sprite) }

  goTo(position: Vec) {
    if (!fits({ ...this.sprite, position }, this.stage.size)) return false
    this.sprite.position = [...position]
    return true
  }

  move(delta: Vec) { return this.goTo(add(this.position, delta)) }

  // Local forward is -Z. Left and right are from the actor's perspective.
  step(direction: Direction, distance = 1) {
    const delta = rotate(this.sprite.basis, directions[direction])
    return this.move(delta.map(v => v * distance) as Vec)
  }

  nearby(direction: string): Vec {
    if (!Object.hasOwn(directions, direction)) return this.position
    return add(this.position, rotate(this.sprite.basis, directions[direction]))
  }

  point(direction: string, roof?: string) {
    return this.orient(point(this.sprite.basis, direction, roof))
  }

  rotateLocal(action: 'yaw' | 'pitch' | 'roll', way: string) {
    return this.orient(turnLocal(this.sprite.basis, action, way))
  }

  turn(axis: Axis, sign: 1 | -1 = 1) {
    return this.orient(quarterTurn(this.sprite.basis, 'xyz'.indexOf(axis), sign))
  }

  private orient(basis: Sprite['basis']) {
    if (!fits({ ...this.sprite, basis }, this.stage.size)) return false
    this.sprite.basis = basis
    return true
  }

  wear(index: number) {
    if (!Number.isInteger(index) || !this.sprite.costumes[index]) return false
    if (!fits({ ...this.sprite, active: index }, this.stage.size)) return false
    this.sprite.active = index
    return true
  }

  nextCostume() { return this.wear((this.costume + 1) % this.count) }
  show() { this.sprite.visible = true }
  hide() { this.sprite.visible = false }

  atEdge() {
    const { min, max } = this.bounds
    return axes.some(i => min[i] === 0 || max[i] === this.stage.size[i] - 1)
  }

  touchingTerrain() {
    return someVoxel(this.stage, this.sprite, p => !!this.stage.read(p))
  }

  touching(other: Actor) {
    const a = this.bounds, b = other.bounds
    if (axes.some(i => a.min[i] > b.max[i] || b.min[i] > a.max[i])) return false
    const c = current(other.sprite)
    return someVoxel(this.stage, this.sprite, p => {
      const delta = sub(p, other.position)
      const local = other.sprite.basis.map(axis => dot(axis, delta)) as Vec
      return !!c.box.get(...add(c.origin, local))
    })
  }

  stamp() {
    someVoxel(this.stage, this.sprite, (p, id) => {
      this.stage.write(p, id)
      return false
    })
  }
}

// Scripts see only this API. Costume geometry is shared read-only. Mutable
// poses and stage bytes belong to a disposable preview until explicitly kept.
export class Stage {
  readonly actors: readonly Actor[]
  readonly selected: Actor | undefined
  // Cumulative counters let the scheduler bound costly stamps, collision
  // checks and bulk fills independently of how many blocks requested them.
  scannedCells = 0
  filledCells = 0
  private preview: Project
  private dirty: Vec[] | null = []
  private keys: ReadonlySet<string> = new Set()

  constructor(preview: Project, selected: number) {
    this.preview = preview
    this.actors = preview.sprites.map(s => new Actor(s, this))
    this.selected = this.actors[selected]
  }
  private get box() { return this.preview.stage }
  get backdropName() { return this.preview.backdrop.name }
  get backdropNumber() { return this.preview.activeBackdrop + 1 }
  nextBackdrop() {
    return this.switchBackdrop(this.backdropNumber % this.preview.backdrops.length + 1)
  }

  switchBackdrop(value: string | number) {
    const key = String(value).trim().toLowerCase()
    const byName = typeof value === 'string'
      ? this.preview.backdrops.findIndex(b => b.name.trim().toLowerCase() === key) : -1
    const index = byName >= 0 ? byName : Number(value) - 1
    if (!Number.isInteger(index) || !this.preview.backdrops[index] || index === this.preview.activeBackdrop) return false
    this.preview.activeBackdrop = index
    this.dirty = null
    return true
  }

  fill(a: Vec, b: Vec, id: number) {
    const cells = this.box.fill(a, b, id)
    this.filledCells += cells
    if (cells) this.dirty = null
    return cells
  }

  get size(): Vec { return [...this.box.size] }
  keyPressed(code: string) { return this.keys.has(code) }
  updateKeys(keys: ReadonlySet<string>) { this.keys = keys }
  find(name: string) { return this.actors.find(s => s.name === name) }
  read(p: Vec) { return inside(p, this.box.size) ? this.box.get(...p) : undefined }
  write(p: Vec, id: number) {
    if (!this.box.set(p, id)) return false
    // Large stamps invalidate the full stage. Stop retaining individual
    // coordinates once the consumer would refresh every chunk anyway.
    if (this.dirty && this.dirty.length >= 2048) this.dirty = null
    this.dirty?.push([...p])
    return true
  }

  takeChanges() {
    const changes = this.dirty
    this.dirty = []
    return changes
  }
}

export interface Macro {
  name: string
  description: string
  needsSprite?: boolean
  controls?: string
  run(stage: Stage): Generator<number, void>
}

export function copyForPlayback(original: Project): Project {
  const backdrops = original.backdrops.map(({ name, box }) =>
    ({ name, box: new VoxelBox(box.size, box.data.slice()) }))
  return new Project(original.name, backdrops, original.sprites.map(s => ({ ...s })), original.activeBackdrop)
}

export class Playback {
  readonly preview: Project
  readonly stage: Stage
  private iterator: Generator<number, void>

  constructor(macro: Macro, original: Project, selected: Sprite | null) {
    this.preview = copyForPlayback(original)
    const index = selected ? original.sprites.indexOf(selected) : 0
    this.stage = new Stage(this.preview, index)
    this.iterator = macro.run(this.stage)
  }

  // The host chooses how to wait. Tests can advance the generator immediately.
  advance(keys: ReadonlySet<string> = new Set()) {
    this.stage.updateKeys(keys)
    const { done, value } = this.iterator.next()
    if (done) return null
    if (!Number.isFinite(value) || value < 0) throw new Error('Expected a non-negative wait in seconds.')
    return value
  }
}
