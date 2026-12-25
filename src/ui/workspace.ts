import { directionName, forward } from '../model/script/orientation.ts'
import { current } from '../model/project.ts'
import type { Project, Sprite, VoxelBox } from '../model/project.ts'
import type { Editor } from '../model/editor.ts'
import { Camera } from '../model/camera.ts'
import type { Mode } from '../model/camera.ts'
import type { Vec } from '../model/geometry.ts'
import { defaultSlots } from '../model/palette.ts'
import { Viewport } from '../view/viewport.ts'
import { Guides } from '../view/guides.ts'
import { connectInput } from '../view/input.ts'
import type { Shape } from '../model/transform.ts'
import type { Tool } from '../model/tools.ts'
import { btn, dims, el, escapeText, hotbar, inspector, modes, previewCell, renderScene } from './layout.ts'
import { icon } from './icons.ts'

export class Workspace {
  readonly view = new Viewport(el('view'))
  private guides = new Guides(this.view.noa)
  private editor!: Editor
  private box?: VoxelBox
  private stageCamera?: Camera
  private scriptCamera?: Camera
  private transformCamera?: Camera
  private running?: Project
  private clicked?: (sprite?: Sprite) => void
  coding = false
  onRefresh?: () => void
  beforeSelect?: () => boolean
  private input: ReturnType<typeof connectInput>
  private preview?: { timer: number, actor: Sprite }
  private toastTimer = 0
  private thumbTimer = 0
  private lastHover = ''
  private grid = false
  private bounds = false
  private slots = [...defaultSlots]
  private tool: Tool = 'build'
  slot = 0

  constructor(editor: Editor) {
    this.input = connectInput(el('view'), this.view, {
      playing: () => !!this.scriptCamera || !!this.transformCamera,
      coding: () => this.coding,
      box: () => this.running?.stage ?? this.editor.box,
      click: sprite => {
        if (this.transformCamera) return
        if (this.clicked) this.clicked(sprite)
        else if (!this.running && sprite && this.beforeSelect?.() !== false) this.editor.select(sprite)
      },
      sprites: () => this.running?.sprites ?? (this.editor.editing ? [] : this.editor.project.sprites),
      material: () => this.material, tool: () => this.transformCamera ? 'build' : this.tool,
      pick: id => this.choose(id),
      put: (p, id) => this.notify(this.editor.setVoxel(p, id)),
      select: s => this.editor.select(s),
      origin: p => { this.notify(this.editor.setOrigin(p)); this.setTool('build') },
      slot: step => this.selectSlot(this.slot + step),
      hover: (cell, sprite) => {
        const value = sprite ? sprite.name : cell ? 'X  ' + cell[0] + '    Y  ' + cell[1] + '    Z  ' + cell[2] : dims(this.editor.box.size)
        if (value === this.lastHover) return
        this.lastHover = value
        el('coords').textContent = value
        this.guides.target(cell)
      },
      message: msg => this.notify(msg),
      lock: locked => { el('crosshair').hidden = !locked; this.hints() },
    })
    this.open(editor)
  }

  get material() { return this.slots[this.slot] }
  get cam() { return this.view.camera }

  open(editor: Editor) {
    this.stopPreview()
    this.input.release()
    this.editor = editor
    this.box = undefined
    this.stageCamera = undefined
    editor.onChange = p => this.refresh(p)
    this.refresh()
    hotbar(this.slots, this.slot)
  }

  notify(msg?: string | void) {
    if (!msg) return
    const tip = el('toast')
    tip.textContent = msg
    tip.hidden = false
    clearTimeout(this.toastTimer)
    this.toastTimer = window.setTimeout(() => tip.hidden = true, 2600)
  }

  selectSlot(slot: number) {
    this.slot = (slot + 9) % 9
    if (this.tool === 'pick' || this.tool === 'pan') this.setTool('build')
    hotbar(this.slots, this.slot)
    document.querySelectorAll<HTMLElement>('#details [data-action^="material:"]').forEach(b => {
      b.setAttribute('aria-pressed', String(b.dataset.action === 'material:' + this.material))
    })
  }
  choose(id: number) {
    this.slots[this.slot] = id
    this.selectSlot(this.slot)
  }

  setTool(tool: Tool) {
    this.tool = tool
    el('view').dataset.tool = tool
    document.querySelectorAll<HTMLElement>('[data-action^="tool:"]').forEach(b =>
      b.setAttribute('aria-pressed', String(b.dataset.action === 'tool:' + tool)))
    this.hints()
  }

  private hints() {
    const locked = !!document.pointerLockElement
    let nav = 'Drag to orbit'
    if (this.cam.mode === 'fly') nav = locked ? 'WASD fly · Space ↑ Shift ↓ · Esc release' : 'Click to fly'
    if (this.cam.mode === 'first') nav = locked ? 'Esc to release' : 'Click to look'
    const left = { build: 'remove', paint: 'paint', pan: 'pan', pick: 'pick', origin: 'set origin' }[this.tool]
    el('hints').innerHTML = `<span>${icon('mouse')}${nav}</span><span>Left ${left}</span><span>Right place</span>`
  }

  private drawGuides() {
    const { editing, box, sprite } = this.editor
    this.guides.update(box, this.grid, this.bounds,
      !editing && !this.cam.subject && !this.preview ? sprite : null,
      editing ? current(sprite!).origin : undefined)
    for (const [action, value] of [['grid', this.grid], ['bounds', this.bounds]]) {
      document.querySelector('[data-action="' + action + '"]')!.setAttribute('aria-pressed', String(value))
    }
  }

  toggle(action: string) {
    if (action === 'grid') this.grid = !this.grid
    if (action === 'bounds') this.bounds = !this.bounds
    if (action === 'expand') {
      const focused = document.body.classList.toggle('focus')
      document.querySelector('[data-action="expand"]')!.innerHTML = icon(focused ? 'collapse' : 'expand')
    }
    this.drawGuides()
  }

  private cameraControls() {
    const [svg, title] = modes[this.cam.mode]
    el('camera').innerHTML = icon(svg) + title + icon('down')
    el('cameras').innerHTML =
      btn('mode:orbit', 'orbit', 'Orbit', 'Orbit view') + btn('mode:fly', 'fly', 'Free flight', 'Free flight <kbd>F</kbd>') +
      btn('mode:whole', 'expand', 'Whole box', this.editor.editing ? 'Whole costume' : 'Whole stage') +
      (this.editor.editing ? '' : btn('mode:first', 'eye', 'First person', 'First person') + btn('mode:follow', 'camera', 'Follow sprite', 'Follow sprite'))
    this.hints()
    this.drawGuides()
  }

  cameraMenu(open: boolean) {
    el('cameras').hidden = !open
    el('camera').setAttribute('aria-expanded', String(open))
  }

  camera(mode: Mode | 'whole' | 'frame') {
    this.stopPreview()
    const { sprite, editing, box, project } = this.editor
    if (mode !== 'fly' && mode !== 'first') this.input.release()
    if (mode === 'fly') {
      this.cam.fly(true)
    } else if (mode === 'first' || mode === 'follow') {
      const subject = sprite || project.sprites.find(s => s.visible)
      if (!subject || editing) { this.notify('Add or select a sprite first.'); return }
      if (!sprite) this.editor.select(subject)
      this.cam.attach(subject, mode)
    } else {
      this.cam.orbit(box, mode === 'whole', mode === 'frame' && !editing && sprite ? sprite : undefined)
      if (mode === 'whole') this.bounds = true
    }
    this.displaySprites()
    this.cameraControls()
    if (mode === 'fly' || mode === 'first') this.input.requestLock()
  }

  release() { this.input.release() }

  startTransform() {
    this.transformCamera = Object.assign(new Camera(), this.cam)
    this.guides.target()
    document.body.classList.add('transforming')
    document.querySelector('header')!.inert = true
  }

  previewTransform({ box, origin }: Shape, frame: boolean) {
    this.view.terrain.show(box)
    this.guides.update(box, !!origin || this.grid, true, null, origin)
    if (frame || this.cam.mode !== 'orbit') {
      this.cam.aspect = el('view').clientWidth / Math.max(1, el('view').clientHeight)
      this.cam.orbit(box, true, undefined, this.cam.mode === 'orbit')
    } else if (!origin && box !== this.editor.box) this.cam.include(box.occupied())
  }

  endTransform(result?: Shape) {
    document.body.classList.remove('transforming')
    document.querySelector('header')!.inert = false
    Object.assign(this.cam, this.transformCamera)
    this.transformCamera = undefined
    if (result) {
      if (!result.origin) this.cam.include(result.box.occupied())
      this.notify(this.editor.applyTransform(result))
    }
    this.view.terrain.show(this.editor.box)
    this.drawGuides()
  }

  startScript(preview: Project, click?: (sprite?: Sprite) => void) {
    this.running = preview
    this.clicked = click
    this.scriptCamera = Object.assign(new Camera(), this.cam)
    if (this.cam.subject && (this.cam.mode === 'first' || this.cam.mode === 'follow')) {
      const index = this.editor.project.sprites.indexOf(this.cam.subject)
      this.cam.attach(preview.sprites[index], this.cam.mode)
    } else if (this.cam.mode !== 'orbit') this.cam.orbit(preview.stage)
    this.view.terrain.show(preview.stage)
    this.guides.target()
    this.guides.update(preview.stage, this.grid, this.bounds, null)
    document.body.classList.add('playing')
    document.querySelectorAll<HTMLElement>('header,aside,.bottom,#coding').forEach(e =>
      e.inert = !click || e.tagName !== 'HEADER')
    if (click) {
      document.querySelectorAll<HTMLElement>('header > :not(.run-buttons)').forEach(e => e.inert = true)
      document.querySelector<HTMLButtonElement>('header [data-action=stop]')!.disabled = false
    }
    el('view').focus()
  }

  scriptFrame(preview: Project, changes: Vec[] | null) {
    if (changes === null) this.view.terrain.show(preview.stage)
    else for (const cell of changes) this.view.terrain.update(cell)
    this.cam.track()
    this.properties(preview)
    this.view.sprites.sync(preview.sprites, this.cam.mode === 'first' ? this.cam.subject : undefined)
  }

  endScript() {
    document.body.classList.remove('playing')
    this.running = undefined
    this.clicked = undefined
    document.querySelectorAll<HTMLElement>('header,header > *,aside,.bottom,#coding').forEach(e => e.inert = false)
    el('transport').replaceChildren()
    const aspect = this.cam.aspect
    if (this.scriptCamera?.mode !== 'orbit') Object.assign(this.cam, this.scriptCamera)
    this.cam.aspect = aspect
    this.scriptCamera = undefined
    this.view.terrain.show(this.editor.project.stage)
    this.refresh()
  }

  properties(project = this.editor.project) {
    if (!this.coding) return
    const index = this.editor.sprite ? this.editor.project.sprites.indexOf(this.editor.sprite) : -1
    const sprite = project.sprites[index]
    const info = sprite ? sprite.position.map((v, i) => 'XYZ'[i] + ' ' + v).concat([
      'Facing ' + directionName(forward(sprite.basis)), 'Up ' + directionName(sprite.basis[1]),
      'Costume ' + (sprite.active + 1),
    ]) : [project.backdrop.name, dims(project.stage.size), project.sprites.length + ' sprites']
    const text = '<strong>' + escapeText(sprite?.name ?? 'Stage') + '</strong>' +
      info.map(v => '<span>' + escapeText(v) + '</span>').join('')
    if (el('properties').innerHTML !== text) el('properties').innerHTML = text
  }

  private displaySprites() {
    const sprites = this.editor.project.sprites
    const list = this.preview ? sprites.map(s => s === this.editor.sprite ? this.preview!.actor : s) : sprites
    this.view.sprites.sync(this.editor.editing ? [] : list, this.cam.mode === 'first' ? this.cam.subject : undefined)
  }

  private details() {
    inspector(this.editor.project, this.editor.sprite, this.editor.editing, this.material, !!this.preview)
  }

  stopPreview() {
    if (!this.preview) return
    clearInterval(this.preview.timer)
    this.preview = undefined
    this.displaySprites()
    this.drawGuides()
    this.details()
  }

  play() {
    if (this.preview) { this.stopPreview(); return }
    const s = this.editor.sprite
    if (!s || this.editor.editing) return
    if (this.cam.mode === 'first') this.camera('follow')
    const actor = { ...s, visible: true }
    const step = () => {
      actor.active = (actor.active + 1) % actor.costumes.length
      this.displaySprites()
      el('details').querySelectorAll('button.outfit').forEach((b, i) => b.setAttribute('aria-pressed', String(i === actor.active)))
    }
    this.preview = { actor, timer: window.setInterval(step, 500) }
    this.details()
    this.drawGuides()
    step()
  }

  refreshTitle() {
    const e = this.editor
    el('title').innerHTML = `<span>${escapeText(e.project.name)}</span>${e.dirty ? '<em title="Unsaved changes"></em>' : ''}${icon('pencil')}`
    document.title = (e.dirty ? '• ' : '') + e.project.name + ' · 3D Scratch'
    for (const action of ['undo', 'redo']) {
      const b = document.querySelector<HTMLButtonElement>('[data-action="' + action + '"]')!
      b.disabled = action === 'undo' ? !e.canUndo : !e.canRedo
    }
  }

  private refresh(cell?: Vec) {
    this.stopPreview()
    const { project, sprite, box, editing } = this.editor
    document.querySelector<HTMLButtonElement>('[data-action="scripts"]')!.disabled = editing
    document.querySelector<HTMLButtonElement>('header [data-action=flag]')!.disabled = editing
    document.querySelector<HTMLButtonElement>('header [data-action=stop]')!.disabled = !this.running
    this.refreshTitle()
    this.properties()
    this.onRefresh?.()
    clearTimeout(this.thumbTimer)
    if (box === this.box && cell) {
      this.view.terrain.update(cell)
      this.thumbTimer = window.setTimeout(() => previewCell(box, editing), 220)
      return
    }
    const changed = box !== this.box
    const switchingBackdrop = changed && !!this.box && !editing && !this.stageCamera
    if (!changed) this.view.terrain.show(box)
    if (changed) {
      this.input.release()
      if (editing && this.box && !this.stageCamera) this.stageCamera = Object.assign(new Camera(), this.cam)
      this.view.terrain.show(box)
      if (!editing && this.stageCamera) {
        const aspect = this.cam.aspect
        Object.assign(this.cam, this.stageCamera)
        this.cam.aspect = aspect
        this.stageCamera = undefined
      } else if (!switchingBackdrop) this.cam.orbit(box, editing && !!box.occupied())
      this.box = box
      this.grid = editing || !box.occupied()
      this.bounds = editing
      this.lastHover = ''
    }
    if (this.cam.subject && !editing) {
      if (!sprite) this.cam.orbit(box)
      else if (this.cam.subject !== sprite) this.cam.attach(sprite, this.cam.mode === 'first' ? 'first' : 'follow')
      else this.cam.track()
    }
    this.displaySprites()
    this.cameraControls()
    renderScene(project, sprite, editing)
    this.details()
    this.setTool(changed && !switchingBackdrop ? 'build' : this.tool)
    el('context').hidden = !editing
    if (editing) el('context').innerHTML = btn('back', 'back', 'Return to stage', escapeText(current(sprite!).name))
  }
}
