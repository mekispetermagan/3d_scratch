import { el, escapeText, btn, materialButton } from './layout.ts'
import type { Vec } from '../model/geometry.ts'

export function modal(title: string, html: string) {
  const d = el('modal') as HTMLDialogElement
  d.innerHTML = `<div class="heading"><h2>${title}</h2>${btn('close', 'close', 'Close')}</div>` + html
  if (!d.open) d.showModal()
  return d
}

export function nameDialog(title: string, previous: string, apply: (value: string) => void, submit = 'Rename') {
  const d = modal(title, `<form>
    <label>Name<input name="name" maxlength="48" value="${escapeText(previous)}" required pattern=".*\\S.*"></label>
    <button class="accent">${submit}</button></form>`)
  d.querySelector('input')!.select()
  d.querySelector('form')!.onsubmit = e => {
    e.preventDefault()
    const value = d.querySelector('input')!.value.trim()
    if (value) { d.close(); apply(value) }
  }
}

export function createDialog(type: 'project' | 'sprite' | 'costume', label: string,
  apply: (name: string, size: Vec, grass: boolean) => string | void) {
  const project = type === 'project'
  const limit = project ? 256 : 64
  const d = modal('New ' + type, `<form>
    <label>Name<input name="name" maxlength="48" value="${escapeText(label)}" required pattern=".*\\S.*"></label>
    <fieldset><legend>${project ? 'Stage' : 'Costume'} dimensions</legend>
      <div class="triple">${['X', 'Y', 'Z'].map(a => `<label class="xyz">${a}<input name="${a}" type="number" min="1" max="${limit}" value="${project ? 128 : 16}" required></label>`).join('')}</div>
      <small>1–${limit} voxels per axis. Y is height.</small>
    </fieldset>
    ${project ? '<label class="check"><input type="checkbox" name="floor" checked> Start with a grass floor</label>' : ''}
    <p class="error" role="alert"></p>
    <button class="accent">Create ${type}</button>
    ${project ? '<button type="button" class="link" data-action="example">Open sample island instead</button>' : ''}
    </form>`)
  const form = d.querySelector('form')!
  form.querySelector('input')!.select()
  form.onsubmit = e => {
    e.preventDefault()
    const fields = new FormData(form)
    const size = ['X', 'Y', 'Z'].map(n => Number(fields.get(n))) as Vec
    const name = String(fields.get('name')).trim()
    if (!name) return
    const message = apply(name, size, fields.has('floor'))
    if (message) form.querySelector('.error')!.textContent = message
    else d.close()
  }
}

export function confirmDialog(title: string, message: string, action: string, apply: () => void) {
  const d = modal(title, `<p>${escapeText(message)}</p>
    <div class="actions"><button data-action="close">Cancel</button><button class="accent" id="confirm">${action}</button></div>`)
  el('confirm').onclick = () => { d.close(); apply() }
}

export function library(chosen: number, slot: number) {
  modal('Materials', `<div class="catalog">
    <p>Choose a material for slot ${slot + 1}.</p>
    ${[['Textures', 1, 15], ['Colors', 16, 47], ['Spectrum', 48, 255]].map(([label, start, end]) =>
    `<h3>${label}</h3><div class="samples">${Array.from({ length: Number(end) - Number(start) + 1 }, (_, i) =>
      materialButton(Number(start) + i, chosen)).join('')}</div>`).join('')}
  </div>`)
}

export function help() {
  const rows = [
    ['Drag', 'Orbit around the scene'], ['Shift + drag or middle drag', 'Pan in orbit view'],
    ['Scroll', 'Zoom in orbit or follow view'], ['Home', 'Frame the selection or build'],
    ['F', 'Switch between free flight and orbit'], ['W A S D', 'Fly in the viewing direction'],
    ['Space / Shift', 'Ascend / descend'], ['Esc', 'Release the mouse in flight'],
    ['Right click', 'Place on a face or the floor'], ['Left click', 'Remove a block or select a sprite'],
    ['Right-click a thumbnail', 'Duplicate, rename, save or delete'],
    ['Middle click', 'Pick a material'], ['B / P / I / H', 'Build, paint, pick, pan'],
    ['1–9 / E', 'Select a slot / open materials'], ['Scroll in flight', 'Change the active slot'],
    ['Arrow keys', 'Move the selected sprite along X and Z'], ['Page Up / Page Down', 'Move the sprite along Y'],
    ['Shift + rotate', 'Turn in the opposite direction'], ['G / V', 'Toggle grid / focus the editor'],
    ['Ctrl Z / Ctrl Shift Z', 'Undo / redo'], ['Ctrl O / Ctrl S', 'Open / save a local project'],
  ]
  modal('Controls', `<div class="controls">${rows.map(([key, desc]) => `<div><b>${key}</b><span>${desc}</span></div>`).join('')}</div>`)
}
