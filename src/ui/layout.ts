import { icon, logo } from './icons.ts'
import type { Icon } from './icons.ts'
import type { Mode } from '../model/camera.ts'
import type { Tool } from '../model/tools.ts'
import { palette } from '../model/palette.ts'
import { swatch } from '../view/tiles.ts'
import { current } from '../model/project.ts'
import type { Project, Sprite, VoxelBox } from '../model/project.ts'
import { thumbnail } from './thumb.ts'
import type { Vec } from '../model/geometry.ts'

export const el = (id: string) => document.getElementById(id)!
export const escapeText = (value: string) => value.replaceAll('&', '&amp;').replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;')
export const btn = (action: string, symbol: Icon, title: string, label = '', style = '') =>
  `<button data-action="${action}" title="${title}" aria-label="${title}" class="${style}">${icon(symbol)}${label}</button>`
const tools: [Tool, Icon, string][] = [
  ['build', 'cube', 'Build · Left remove, right place (B)'], ['paint', 'brush', 'Paint · Left recolor (P)'],
  ['pick', 'pick', 'Pick material (I)'], ['pan', 'hand', 'Pan view (H)'],
]
export const modes: Record<Mode, [Icon, string]> = {
  orbit: ['orbit', 'Orbit view'], fly: ['fly', 'Free flight'], first: ['eye', 'First person'], follow: ['camera', 'Follow sprite'],
}
export const dims = (size: Vec) => size.join(' × ')

export function layout() {
  document.body.innerHTML = `
    <header>
      <div class="brand">${logo}<b>3D Scratch</b></div>
      <i></i>
      <button id="title" data-action="rename" title="Rename project"></button>
      <div class="switch" aria-label="Workspace">
        ${btn('build', 'cube', 'Build mode', 'Build')}${btn('code', 'code', 'Code mode', 'Code')}
      </div>
      <div class="history">
        ${btn('undo', 'undo', 'Undo (Ctrl Z)')}${btn('redo', 'redo', 'Redo (Ctrl Shift Z)')}
      </div>
      ${btn('scripts', 'play', 'Preview a TypeScript script', '<span>Macros</span>', 'secondary')}
      <i></i>
      ${btn('new', 'new', 'New project', '<span>New</span>')}
      ${btn('open', 'folder', 'Open project or asset (Ctrl O)', '<span>Open</span>')}
      ${btn('save', 'save', 'Save project (Ctrl S)', 'Save', 'accent')}
      <i></i>
      <div class="run-buttons">
        ${btn('flag', 'flag', 'Run project from the beginning')}${btn('stop', 'stop', 'Stop project')}
      </div>
      <input type="file" id="file" hidden>
    </header>
    <main>
      <section id="coding">
        <div id="blocks"></div>
        <div id="code-footer">${icon('code')}<strong id="coding-for"></strong>
          <span>Drag blocks together · Run with the green flag</span>
          ${btn('code-help','help','Coding guide','Guide')}</div>
      </section>
      <div id="divider" role="separator" aria-label="Resize code area" tabindex="0" aria-orientation="vertical"></div>
      <section id="workspace">
        <div id="view" tabindex="0" role="application" aria-label="Voxel editor. Drag to orbit, right click to place, left click to remove. Press F to fly, question mark for help."></div>
        <div class="top-left">
          <div class="floating" id="camera-bar">
            <button data-action="cameras" id="camera" aria-haspopup="true" aria-expanded="false"></button>
            <i></i>${btn('frame', 'fit', 'Frame the selection or building (Home)')}
          </div>
          <div class="floating" id="cameras" hidden></div>
        </div>
        <div class="floating top-right">
          ${btn('grid', 'grid', 'Toggle ground grid (G)')}
          ${btn('bounds', 'cube', 'Toggle box outline')}
          <i></i>${btn('expand', 'expand', 'Focus the editor (V)')}
        </div>
        <div class="floating vertical" id="tools">
          ${tools.map(([tool, svg, tip]) => btn('tool:' + tool, svg, tip)).join('')}
        </div>
        <div id="context" hidden></div>
        <div id="crosshair" hidden></div>
        <div id="toast" role="status" hidden></div>
        <div id="transport" class="floating" role="status"></div>
        <div id="dock">
          <div id="material-label"></div>
          <div id="hotbar" class="floating"></div>
        </div>
        <div class="bottom">
          <span id="coords"></span><span id="hints"></span>
          <button data-action="help">${icon('key')}Controls</button>
        </div>
      </section>
      <aside>
        <div id="properties"></div>
        <div id="scene"></div>
        <div id="details"></div>
      </aside>
    </main>
    <div id="asset-menu" popover></div>
    <dialog id="modal"></dialog>`
}

const thumb = (box: VoxelBox) => {
  const url = thumbnail(box)
  return `<span class="thumb">${url ? `<img alt="" src="${url}">` : icon('cube')}</span>`
}

export function previewCell(box: VoxelBox, editing: boolean) {
  const target = document.querySelector(editing ? '#scene .row.active .thumb' : '[data-action="stage"] .thumb')
  if (target) target.outerHTML = thumb(box)
  const item = document.querySelector('.outfit[aria-pressed=true][data-asset^="' + (editing ? 'costume' : 'backdrop') + '"] .thumb')
  if (item) item.outerHTML = thumb(box)
}

export function renderScene(project: Project, selected: Sprite | null, editing: boolean) {
  const scene = el('scene')
  const scroll = el('rows')?.scrollTop ?? 0
  scene.innerHTML = editing ? `
    <div class="heading">${btn('back', 'back', 'Back to stage', 'Back to stage', 'back')}</div>
    <div class="rows"><div class="row active"><div class="item">${thumb(current(selected!).box)}
      <div><strong>${escapeText(selected!.name)}</strong><small>Editing costume</small></div>
    </div></div></div>` : `
    <div class="heading"><h2>Scene</h2><div class="group">
      ${btn('import:sprite', 'upload', 'Import sprite')}${btn('sprite', 'plus', 'Add sprite', 'Sprite', 'secondary')}
    </div></div>
    <div id="rows" class="rows">
      <div class="row ${selected ? '' : 'active'}">
        <button class="item" data-action="stage" data-asset="backdrop:${project.activeBackdrop}" title="Right-click for backdrop options">${thumb(project.stage)}
          <div><strong>Stage</strong><small>${escapeText(project.backdrop.name)} · ${dims(project.stage.size)}</small></div>
        </button>
      </div>
      ${project.sprites.map((s, i) => `<div class="row ${s === selected ? 'active' : ''} ${s.visible ? '' : 'muted'}">
        <button data-action="select:${i}" data-asset="sprite:${i}" title="Right-click for sprite options" class="item">
          ${thumb(current(s).box)}
          <div><strong>${escapeText(s.name)}</strong><small>${s.costumes.length} costume${s.costumes.length === 1 ? '' : 's'}</small></div>
        </button>
        ${btn('visible:' + i, s.visible ? 'eye' : 'hidden', s.visible ? 'Hide sprite' : 'Show sprite')}
      </div>`).join('')}
    </div>`
  if (!editing) {
    el('rows').scrollTop = scroll
    el('rows').querySelector('.active')?.scrollIntoView({ block: 'nearest' })
  }
}

export function materialButton(id: number, selected: number, action = 'material:' + id, label = '') {
  const name = palette[id].name
  return `<button class="tile" data-action="${action}" title="${name}" aria-label="${label ? label + ' · ' : ''}${name}"
    aria-pressed="${selected === id}"><span style="background-image:${palette[id].pattern ? swatch(id) : 'none'};background-color:${palette[id].color}"></span>${label ? `<b>${label}</b>` : ''}</button>`
}

export function hotbar(slots: number[], index: number) {
  el('hotbar').innerHTML = slots.map((id, i) => materialButton(id, i === index ? id : -1, 'slot:' + i, String(i + 1))).join('') +
    `<i></i>${btn('palette', 'palette', 'All materials (E)', '<b>E</b>', 'library')}`
  el('material-label').textContent = palette[slots[index]].name
}

function vectorInputs(label: string, action: string, value: Vec) {
  return `<h3>${label}</h3><div class="triple">${value.map((n, i) =>
    `<label class="xyz">${'XYZ'[i]}<input aria-label="${label} ${'XYZ'[i]}" type="number" step="1" value="${n}" data-${action}="${i}"></label>`).join('')}</div>`
}

export function inspector(project: Project, sprite: Sprite | null, editing: boolean, chosen: number, playing: boolean) {
  const details = el('details')
  if (!sprite) {
    details.innerHTML = `
      <div class="heading"><h2>Backdrops</h2><div class="group">
        ${btn('manage:backdrop', 'more', 'Backdrop options')}
        ${btn('import:backdrop', 'upload', 'Import backdrop')}${btn('new-backdrop', 'plus', 'New backdrop')}
      </div></div>
      <div class="outfits backdrops">${project.backdrops.map((b, i) => `<button class="outfit" data-action="backdrop:${i}" data-asset="backdrop:${i}"
        aria-pressed="${project.activeBackdrop === i}" title="${escapeText(b.name)} · Right-click for options">
        ${thumb(b.box)}<span>${escapeText(b.name)}</span></button>`).join('')}</div>
      ${btn('transform', 'flip', 'Transform backdrop', 'Transform backdrop', 'wide')}
      <div class="heading"><h2>Materials</h2><button class="link" data-action="palette">View all ${icon('arrow')}</button></div>
      <h3>Textures</h3>
      <div class="samples">${Array.from({ length: 15 }, (_, i) => materialButton(i + 1, chosen)).join('')}</div>
      <h3>Colors</h3>
      <div class="samples">${[25, 40, 17, 26, 38, 23, 19, 20, 29, 30, 31, 24, 35, 34, 22].map(id => materialButton(id, chosen)).join('')}</div>`
    revealActive(details)
    return
  }
  const s = sprite
  const c = current(s)
  details.innerHTML = `
    <div class="heading">
      <h2>${editing ? 'Costume' : 'Sprite'}</h2>
      <div class="group">
      ${btn('export:' + (editing ? 'costume' : 'sprite'), 'download', editing ? 'Save costume' : 'Save sprite')}
      ${btn('rename-object', 'pencil', 'Rename')}${btn('duplicate', 'copy', 'Duplicate')}
      ${!editing || s.costumes.length > 1 ? btn('delete', 'trash', 'Delete', '', 'danger') : ''}
      </div>
    </div>
    ${editing ? `
      <strong class="name">${escapeText(c.name)}</strong><small>${dims(c.box.size)}</small>
      ${vectorInputs('Origin', 'origin', c.origin)}
      ${btn('tool:origin', 'origin', 'Set origin with a click', 'Pick origin', 'wide')}
      ${btn('transform', 'flip', 'Transform costume', 'Transform costume', 'wide')}
    ` : `
      ${vectorInputs('Position', 'position', s.position)}
      <h3>Rotate 90°</h3>
      <div class="triple">${['X', 'Y', 'Z'].map((axis, i) => btn('rotate:' + i, 'rotate', 'Rotate around ' + axis + ' · Shift to reverse', axis, 'xyz')).join('')}</div>
      <p class="hint">Move with arrow keys. Page Up / Down changes height.</p>
    `}
    <div class="heading sub"><h2>Costumes</h2><div class="group">
      ${!editing && s.costumes.length > 1 ? btn('play', playing ? 'stop' : 'play', playing ? 'Stop preview' : 'Preview animation') : ''}
      ${btn('manage:costume', 'more', 'Costume options')}
      ${btn('import:costume', 'upload', 'Import costume')}${btn('costume', 'plus', 'New costume')}</div></div>
    <div class="outfits">${s.costumes.map((item, i) => `<button class="outfit" data-action="wear:${i}" data-asset="costume:${i}" aria-pressed="${s.active === i}" title="${escapeText(item.name)} · Right-click for options">
      ${thumb(item.box)}<span>${escapeText(item.name)}</span></button>`).join('')}</div>
    ${editing ? btn('back', 'check', 'Done editing', 'Done', 'wide accent') : btn('edit', 'brush', 'Edit costume', 'Edit costume', 'wide accent')}`
  revealActive(details)
}

function revealActive(details: HTMLElement) {
  const item = details.querySelector<HTMLElement>('.outfit[aria-pressed=true]')
  const list = item?.parentElement
  if (!list || !item) return
  list.scrollLeft = item.offsetLeft - list.offsetLeft - (list.clientWidth - item.offsetWidth) / 2
  list.scrollTop = item.offsetTop - list.offsetTop - (list.clientHeight - item.offsetHeight) / 2
}
