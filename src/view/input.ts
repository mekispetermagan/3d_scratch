import type { Viewport } from './viewport.ts'
import type { Vec } from '../model/geometry.ts'
import type { Sprite, VoxelBox } from '../model/project.ts'
import { aim, intent } from '../model/tools.ts'
import type { Tool } from '../model/tools.ts'

export interface Actions {
  playing: () => boolean
  coding: () => boolean
  click: (sprite?: Sprite) => void
  box: () => VoxelBox
  sprites: () => Sprite[]
  tool: () => Tool
  material: () => number
  pick: (id: number) => void
  put: (p: Vec, id: number) => void
  select: (s: Sprite) => void
  origin: (p: Vec) => void
  slot: (step: number) => void
  hover: (cell?: Vec, sprite?: Sprite) => void
  message: (text: string) => void
  lock: (locked: boolean) => void
}

export function connectInput(host: HTMLElement, view: Viewport, a: Actions) {
  const cam = view.camera
  const keys = new Set<string>()
  let mouse: [number, number] | null = null
  let drag: { x: number, y: number, button: number, started: boolean, pan: boolean } | null = null
  const locked = () => document.pointerLockElement === host
  const canLock = () => cam.mode === 'fly' || cam.mode === 'first'

  function hit() {
    const rect = host.getBoundingClientRect()
    const [x, y] = mouse ?? [rect.width / 2 + rect.left, rect.height / 2 + rect.top]
    const ray = locked() ? cam.forward : cam.ray((x - rect.left) * 2 / rect.width - 1, 1 - (y - rect.top) * 2 / rect.height)
    return aim(a.box(), a.sprites(), cam.eye, ray, cam.mode === 'first' ? cam.subject : undefined)
  }

  function edit(button: number) {
    if (a.playing() || a.coding()) {
      if (button === 0) {
        const target = hit()
        a.click(target.kind === 'sprite' ? target.sprite : undefined)
      }
      return
    }
    const gesture = button === 0 ? 'primary' : button === 1 ? 'sample' : 'secondary'
    const result = intent(hit(), a.tool(), gesture, a.material())
    switch (result.kind) {
      case 'select': requestRelease(); a.select(result.sprite); break
      case 'pick': a.pick(result.material); break
      case 'edit': a.put(result.cell, result.material); break
      case 'origin': a.origin(result.cell); break
      case 'miss': a.message('Aim at a block or the floor to build.'); break
      case 'inside': a.message('Fly out of the block first.'); break
      case 'onSprite': a.message('Select the sprite and edit its costume to build on it.'); break
    }
  }

  function requestRelease() {
    if (locked()) document.exitPointerLock()
  }

  function requestLock() {
    host.focus({ preventScroll: true })
    if (!host.requestPointerLock) { a.message('Drag to look around.'); return }
    host.requestPointerLock()?.catch(() => a.message('Click inside the view to capture the mouse.'))
  }
  document.addEventListener('pointerlockchange', () => {
    drag = null
    mouse = null
    keys.clear()
    a.lock(locked())
  })
  host.addEventListener('contextmenu', e => e.preventDefault())
  host.addEventListener('mousedown', e => {
    if (e.button > 2) return
    host.focus({ preventScroll: true })
    e.preventDefault()
    if (locked()) { edit(e.button); return }
    mouse = [e.clientX, e.clientY]
    if (!a.playing() && canLock() && e.button === 0 && typeof host.requestPointerLock === 'function') { requestLock(); return }
    drag = {
      x: e.clientX, y: e.clientY, button: e.button, started: false,
      pan: e.shiftKey || e.button === 1 || a.tool() === 'pan'
    }
  })
  host.addEventListener('mouseleave', () => { mouse = null })
  window.addEventListener('mousemove', e => {
    if (locked()) { cam.look(e.movementX * .002, e.movementY * .002); return }
    if (host.contains(e.target as Node)) mouse = [e.clientX, e.clientY]
    if (!drag) return
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y
    if (!drag.started && Math.hypot(dx, dy) < 4) return
    drag.started = true
    if (drag.pan && cam.mode === 'orbit') cam.pan(-dx / host.clientHeight, dy / host.clientHeight)
    else if (canLock()) cam.look(dx * .005, dy * .005)
    else cam.look(dx * .006, dy * .006)
    drag.x = e.clientX
    drag.y = e.clientY
  })
  window.addEventListener('mouseup', e => {
    if (drag && !drag.started && host.contains(e.target as Node)) edit(drag.button)
    drag = null
  })
  host.addEventListener('wheel', e => {
    e.preventDefault()
    if (!e.deltaY) return
    if (a.playing()) cam.zoom(e.deltaY)
    else if (locked() || canLock() || e.altKey) a.slot(Math.sign(e.deltaY))
    else cam.zoom(Math.sign(e.deltaY) * Math.min(140, Math.abs(e.deltaY) * (e.deltaMode === 1 ? 32 : 1)))
  }, { passive: false })
  window.addEventListener('blur', () => { keys.clear(); drag = null; mouse = null })
  window.addEventListener('keydown', e => {
    if (a.playing() || (a.coding() && !locked()) || document.querySelector('dialog[open]') || e.ctrlKey || e.metaKey || e.altKey ||
      e.target instanceof HTMLInputElement || cam.mode !== 'fly') return
    if (['KeyW', 'KeyS', 'KeyA', 'KeyD', 'Space', 'ShiftLeft', 'ShiftRight'].includes(e.code)) {
      e.preventDefault()
      keys.add(e.code)
    }
  })
  window.addEventListener('keyup', e => keys.delete(e.code))

  const down = (key: string) => Number(keys.has(key))
  view.frame = dt => {
    if (a.playing()) { keys.clear(); return }
    const box = a.box()
    if (cam.mode !== 'fly' || document.querySelector('dialog[open]')) keys.clear()
    if (keys.size) cam.move(down('KeyD') - down('KeyA'), down('Space') - Math.max(down('ShiftLeft'), down('ShiftRight')),
      down('KeyW') - down('KeyS'), dt * (Math.max(...box.size) > 48 ? .015 : .006), box.size)
    if ((!locked() && !mouse) || drag?.started) { a.hover(); return }
    const target = hit()
    if (target.kind === 'terrain') a.hover(target.hit.cell)
    else a.hover(undefined, target.kind === 'sprite' ? target.sprite : undefined)
  }
  return { requestLock, release: requestRelease }
}
