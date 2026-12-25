import type { Program } from './script/program.ts'
import { add, inside, quarterTurn, same, volume } from './geometry.ts'
import type { Vec } from './geometry.ts'
import {
  byteCount, current, worldCell, fits, fittedPosition, makeCostume, makeSprite, validSize, VoxelBox,
  MAX_BYTES, MAX_COSTUME, MAX_COSTUMES, MAX_SPRITES
} from './project.ts'
import type { Costume, Project, Sprite } from './project.ts'
import { previewChanges } from './changes.ts'

interface Selection { sprite: Sprite | null, editing: boolean }
interface Command {
  apply: (forward: boolean) => void
  before: Selection
  after: Selection
  revision: number
  previous: number
  bytes: number
  cell?: Vec
}

export const outside = "That would put the sprite outside the stage."

function copyCostume(c: Costume, name: string): Costume {
  return { name, origin: [...c.origin], box: new VoxelBox(c.box.size, c.box.data.slice()) }
}

export class Editor {
  readonly project: Project
  private selection: Selection = { sprite: null, editing: false }
  private undoStack: Command[] = []
  private redoStack: Command[] = []
  private serial = 0
  private revision = 0
  private saved = 0
  onChange: (cell?: Vec) => void = () => { }

  constructor(project: Project) {
    this.project = project
  }

  get sprite() { return this.selection.sprite }
  get editing() { return this.selection.editing }
  get box() { return this.editing ? current(this.sprite!).box : this.project.stage }
  get dirty() { return this.saved !== this.revision }
  get canUndo() { return this.undoStack.length > 0 }
  get canRedo() { return this.redoStack.length > 0 }
  markSaved() { this.saved = this.revision }

  select(sprite: Sprite | null, editing = false) {
    if (sprite && !this.project.sprites.includes(sprite)) return
    this.selection = { sprite, editing: !!sprite && editing }
    this.onChange()
  }

  // Commands store only changed values. A voxel edit retains a byte and its
  // coordinate instead of snapshotting two million cells for every click.
  private change(apply: Command['apply'], after = this.selection, cell?: Vec, bytes = 0) {
    const command: Command = {
      apply, before: this.selection, after, cell, bytes,
      revision: ++this.serial, previous: this.revision
    }
    this.undoStack.push(command)
    if (this.undoStack.length > 256) this.undoStack.shift()
    let total = this.undoStack.reduce((sum, c) => sum + c.bytes, 0)
    while (total > MAX_BYTES && this.undoStack.length > 1) total -= this.undoStack.shift()!.bytes
    this.redoStack.length = 0
    this.run(command, true)
  }

  setScripts(target: Project | Sprite, scripts: Program) {
    if ('costumes' in target ? !this.project.sprites.includes(target) : target !== this.project) return
    const before = target.scripts
    const bytes = 2 * (JSON.stringify(before ?? []).length + JSON.stringify(scripts).length)
    this.change(forward => { target.scripts = forward ? scripts : before }, this.selection, undefined, bytes)
  }

  keepPreview(preview: Project) {
    const changes = previewChanges(this.project, preview)
    if (changes) this.change(changes.apply, this.selection, undefined, changes.bytes)
    return !!changes
  }

  private run(command: Command, forward: boolean) {
    const previous = this.box
    command.apply(forward)
    // A terrain edit can be undone after selecting another sprite. Leave
    // that selection alone unless we need to open a different voxel box.
    const selection = forward ? command.after : command.before
    if (!command.cell || selection.editing || this.editing) this.selection = selection
    this.revision = forward ? command.revision : command.previous
    this.onChange(previous === this.box ? command.cell : undefined)
  }

  undo() {
    const c = this.undoStack.pop()
    if (c) { this.redoStack.push(c); this.run(c, false) }
  }
  redo() {
    const c = this.redoStack.pop()
    if (c) { this.undoStack.push(c); this.run(c, true) }
  }

  private patch<T extends object>(target: T, updates: Partial<T>, after = this.selection) {
    const old: Partial<T> = {}
    for (const key in updates) old[key] = target[key]
    this.change(forward => Object.assign(target, forward ? updates : old), after)
  }

  rename(target: Project | Sprite | Costume, name: string) {
    const trimmed = name.trim().slice(0, 48)
    if (trimmed && trimmed !== target.name) this.patch(target, { name: trimmed })
  }

  setVoxel(cell: Vec, id: number) {
    const box = this.box
    if (!inside(cell, box.size)) return 'Outside the editable box.'
    if (!Number.isInteger(id) || id < 0 || id > 255) return 'Invalid material.'
    const old = box.get(...cell)
    if (id === old) return
    if (id && this.editing) {
      const s = this.sprite!
      if (!inside(worldCell(s, cell), this.project.stage.size)) return outside
    }
    this.change(forward => box.set(cell, forward ? id : old), this.selection, cell)
  }

  setOrigin(origin: Vec) {
    const s = this.sprite
    if (!s || !this.editing) return
    const c = current(s)
    if (!inside(origin, c.box.size)) return 'Choose a voxel inside the costume.'
    if (same(origin, c.origin)) return
    const previous = c.origin
    c.origin = origin
    const ok = fits(s, this.project.stage.size)
    c.origin = previous
    if (!ok) return outside
    this.patch(c, { origin })
  }

  addSprite(name: string, size: Vec, position: Vec, copy?: Sprite) {
    const p = this.project
    if (p.sprites.length >= MAX_SPRITES) return 'The stage already has 64 sprites.'
    if (!validSize(size, MAX_COSTUME)) return 'Choose a costume size from 1 to 64 per axis.'
    const bytes = copy ? copy.costumes.reduce((n, c) => n + c.box.data.length, 0) : volume(size)
    if (byteCount(p) + bytes > MAX_BYTES) return 'The project is at its voxel limit.'
    const sprite: Sprite = copy
      ? { ...copy, name, position, visible: true, costumes: copy.costumes.map(c => copyCostume(c, c.name)) }
      : makeSprite(name, position, makeCostume('Costume 1', size))
    const fit = fittedPosition(sprite, p.stage.size)
    if (!fit) return outside
    sprite.position = fit
    this.patch(p, { sprites: [...p.sprites, sprite] }, { sprite, editing: !copy })
  }

  deleteSprite(s: Sprite) {
    this.patch(this.project, { sprites: this.project.sprites.filter(a => a !== s) }, { sprite: null, editing: false })
  }

  toggle(s: Sprite) { this.patch(s, { visible: !s.visible }) }

  position(position: Vec) {
    const s = this.sprite
    if (!s || same(s.position, position)) return
    if (!fits({ ...s, position }, this.project.stage.size)) return outside
    this.patch(s, { position })
  }

  move(delta: Vec) {
    if (this.sprite) return this.position(add(this.sprite.position, delta))
  }

  duplicate() {
    const s = this.sprite
    if (!s) return
    const item = this.editing ? current(s) : s
    const name = item.name.slice(0, 43) + ' copy'
    const size = current(s).box.size
    return this.editing
      ? this.addCostume(name, size, true)
      : this.addSprite(name, size, add(s.position, [2, 0, 2]), s)
  }

  turn(axis: number, sign: 1 | -1) {
    const s = this.sprite
    if (!s) return
    const basis = quarterTurn(s.basis, axis, sign)
    if (!fits({ ...s, basis }, this.project.stage.size)) return outside
    this.patch(s, { basis })
  }

  addCostume(name: string, size: Vec, copy = false) {
    const s = this.sprite
    if (!s) return
    if (s.costumes.length >= MAX_COSTUMES) return 'This sprite already has 32 costumes.'
    if (!validSize(size, MAX_COSTUME)) return 'Choose a costume size from 1 to 64 per axis.'
    if (byteCount(this.project) + volume(size) > MAX_BYTES) return 'The project is at its voxel limit.'
    const c = copy ? copyCostume(current(s), name) : makeCostume(name, size)
    this.patch(s, { costumes: [...s.costumes, c], active: s.costumes.length }, { sprite: s, editing: true })
  }

  deleteCostume() {
    const s = this.sprite
    if (!s || s.costumes.length === 1) return
    const costumes = s.costumes.filter((_, i) => s.active !== i)
    const active = Math.min(s.active, costumes.length - 1)
    if (!fits({ ...s, costumes, active }, this.project.stage.size)) return outside
    this.patch(s, { costumes, active })
  }

  switchCostume(active: number) {
    const s = this.sprite
    if (!s || !s.costumes[active] || s.active === active) return
    if (!fits({ ...s, active }, this.project.stage.size)) return outside
    this.patch(s, { active })
  }
}
