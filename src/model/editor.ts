import type { Program } from './script/program.ts'
import { add, inside, quarterTurn, same, volume } from './geometry.ts'
import type { Vec } from './geometry.ts'
import {
  byteCount, current, worldCell, fits, fittedPosition, makeCostume, makeSprite, validSize, VoxelBox,
  MAX_BYTES, MAX_COSTUME, MAX_COSTUMES, MAX_SPRITES, MAX_BACKDROPS
} from './project.ts'
import type { Backdrop, Costume, Project, Sprite } from './project.ts'
import { copyCostume, copySprite, uniqueName, renameBackdrop } from './assets.ts'
import type { Asset } from './assets.ts'
import { reorient } from './transform.ts'
import type { Shape, Transform } from './transform.ts'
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

  private patch<T extends object>(target: T, updates: Partial<T>, after = this.selection, bytes = 0) {
    const old: Partial<T> = {}
    for (const key in updates) old[key] = target[key]
    this.change(forward => Object.assign(target, forward ? updates : old), after, undefined, bytes)
  }

  rename(target: Project | Sprite | Costume | Backdrop, name: string) {
    const trimmed = name.trim().slice(0, 48)
    if (!trimmed || trimmed === target.name) return
    const p = this.project
    if (!('box' in target) || !p.backdrops.includes(target)) {
      this.patch(target, { name: trimmed })
      return
    }
    const before = target.name
    if (uniqueName(p.backdrops.filter(b => b !== target), trimmed) !== trimmed) return 'That backdrop name is already in use.'
    const updates = [p, ...p.sprites].flatMap(owner => {
      const scripts = owner.scripts
      if (!scripts) return []
      const next = renameBackdrop(scripts, before, trimmed)
      return next === scripts ? [] : [{ owner, scripts, next }]
    })
    this.change(forward => {
      target.name = forward ? trimmed : before
      for (const u of updates) u.owner.scripts = forward ? u.next : u.scripts
    }, this.selection, undefined, updates.reduce((n, u) => n + 2 * JSON.stringify(u.scripts).length, 0))
  }

  switchBackdrop(index: number) {
    const p = this.project
    if (!p.backdrops[index] || index === p.activeBackdrop) return
    this.patch(p, { activeBackdrop: index })
  }

  addBackdrop(name: string, source?: VoxelBox) {
    const p = this.project
    if (p.backdrops.length >= MAX_BACKDROPS) return 'The stage already has 64 backdrops.'
    if (source && !same(source.size, p.stage.size)) return 'Backdrop must match the stage size of ' + p.stage.size.join(' × ') + '.'
    const bytes = p.stage.data.length
    if (byteCount(p) + bytes > MAX_BYTES) return 'The project is at its voxel limit.'
    const backdrop = { name: uniqueName(p.backdrops, name), box: new VoxelBox(p.stage.size, source?.data.slice()) }
    this.patch(p, { backdrops: [...p.backdrops, backdrop], activeBackdrop: p.backdrops.length },
      { sprite: null, editing: false }, bytes)
  }

  deleteBackdrop(index: number) {
    const p = this.project
    if (p.backdrops.length === 1) return 'The stage needs at least one backdrop.'
    if (!p.backdrops[index]) return
    const backdrops = p.backdrops.filter((_, i) => i !== index)
    const activeBackdrop = index === p.activeBackdrop
      ? Math.min(index, backdrops.length - 1) : backdrops.indexOf(p.backdrop)
    this.patch(p, { backdrops, activeBackdrop }, this.selection, p.stage.data.length)
  }

  get transformSource(): Shape {
    return { box: this.box, origin: this.editing ? current(this.sprite!).origin : undefined, discarded: 0 }
  }

  validateTransform({ box, origin }: Shape) {
    const p = this.project
    if (!this.editing) {
      if (origin || !same(box.size, p.stage.size)) return 'Backdrops share the stage dimensions.'
      return
    }
    if (!origin || !inside(origin, box.size) || !validSize(box.size, MAX_COSTUME)) return 'Invalid costume size or origin.'
    if (byteCount(p) - this.box.data.length + box.data.length > MAX_BYTES) return 'The project is at its voxel limit.'
    const s = this.sprite!
    const costumes = s.costumes.map(c => c === current(s) ? { ...c, box, origin } : c)
    if (!fits({ ...s, costumes }, p.stage.size)) return outside
  }

  applyTransform(result: Shape) {
    const error = this.validateTransform(result)
    if (error) return error
    const { box, origin } = result
    const bytes = Math.max(this.box.data.length, box.data.length)
    if (origin) this.patch(current(this.sprite!), { box, origin }, this.selection, bytes)
    else this.patch(this.project.backdrop, { box }, this.selection, bytes)
  }

  transform(action: Transform, axis: number, reverse = false) {
    const result = reorient(this.transformSource, action, axis, reverse)
    return typeof result === 'string' ? result : this.applyTransform(result)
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
      ? { ...copySprite(copy), name: uniqueName(p.sprites, name), position, visible: true }
      : makeSprite(uniqueName(p.sprites, name), position, makeCostume('Costume 1', size))
    return this.insertSprite(sprite, !copy, bytes)
  }

  private insertSprite(sprite: Sprite, editing: boolean, bytes: number) {
    const p = this.project
    const fit = fittedPosition(sprite, p.stage.size)
    if (!fit) return outside
    sprite.position = fit
    this.patch(p, { sprites: [...p.sprites, sprite] }, { sprite, editing }, bytes)
  }

  importAsset(asset: Asset) {
    const p = this.project
    switch (asset.kind) {
      case 'backdrop': return this.addBackdrop(asset.value.name, asset.value.box)
      case 'costume':
        if (!this.sprite) return 'Select a sprite before importing a costume.'
        return this.insertCostume(asset.value)
      case 'sprite': {
        if (p.sprites.length >= MAX_SPRITES) return 'The stage already has 64 sprites.'
        const bytes = asset.value.costumes.reduce((n, c) => n + c.box.data.length, 0)
        if (byteCount(p) + bytes > MAX_BYTES) return 'The project is at its voxel limit.'
        const sprite = copySprite(asset.value)
        sprite.name = uniqueName(p.sprites, sprite.name)
        return this.insertSprite(sprite, false, bytes)
      }
    }
  }

  deleteSprite(s: Sprite) {
    const bytes = s.costumes.reduce((n, c) => n + c.box.data.length, 0)
    this.patch(this.project, { sprites: this.project.sprites.filter(a => a !== s) }, { sprite: null, editing: false }, bytes)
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

  duplicate(asset?: Asset): string | void {
    const s = this.sprite
    if (!asset) {
      if (!s) asset = { kind: 'backdrop', value: this.project.backdrop }
      else if (this.editing) asset = { kind: 'costume', value: current(s) }
      else asset = { kind: 'sprite', value: s }
    }
    const name = asset.value.name.slice(0, 43) + ' copy'
    switch (asset.kind) {
      case 'sprite': return this.addSprite(name, current(asset.value).box.size, add(asset.value.position, [2, 0, 2]), asset.value)
      case 'costume': return this.insertCostume({ ...asset.value, name })
      case 'backdrop': return this.addBackdrop(name, asset.value.box)
    }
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
    if (copy) return this.insertCostume({ ...current(s), name })
    const c = makeCostume(uniqueName(s.costumes, name), size)
    this.patch(s, { costumes: [...s.costumes, c], active: s.costumes.length }, { sprite: s, editing: true }, c.box.data.length)
  }

  private insertCostume(source: Costume) {
    const s = this.sprite
    if (!s) return 'Select a sprite first.'
    if (s.costumes.length >= MAX_COSTUMES) return 'This sprite already has 32 costumes.'
    const bytes = source.box.data.length
    if (byteCount(this.project) + bytes > MAX_BYTES) return 'The project is at its voxel limit.'
    const c = copyCostume(source, uniqueName(s.costumes, source.name))
    const costumes = [...s.costumes, c], active = s.costumes.length
    const position = fittedPosition({ ...s, costumes, active }, this.project.stage.size)
    if (!position) return outside
    this.patch(s, { costumes, active, position }, { sprite: s, editing: true }, bytes)
  }

  deleteCostume(index = this.sprite?.active) {
    const s = this.sprite
    if (!s || s.costumes.length === 1) return
    if (index === undefined || !s.costumes[index]) return
    const costumes = s.costumes.filter((_, i) => i !== index)
    const active = index === s.active ? Math.min(index, costumes.length - 1) : costumes.indexOf(current(s))
    if (!fits({ ...s, costumes, active }, this.project.stage.size)) return outside
    this.patch(s, { costumes, active }, this.selection, s.costumes[index].box.data.length)
  }

  switchCostume(active: number) {
    const s = this.sprite
    if (!s || !s.costumes[active] || s.active === active) return
    if (!fits({ ...s, active }, this.project.stage.size)) return outside
    this.patch(s, { active })
  }
}
