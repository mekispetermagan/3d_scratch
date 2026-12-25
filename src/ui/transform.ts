import type { Editor } from '../model/editor.ts'
import { axes, same } from '../model/geometry.ts'
import type { Vec } from '../model/geometry.ts'
import { current } from '../model/project.ts'
import { canRotate, fitMargins, reorient, resize, translate } from '../model/transform.ts'
import type { Boundary } from '../model/transform.ts'
import { btn, dims, el, escapeText } from './layout.ts'
import type { Workspace } from './workspace.ts'

const letters = 'XYZ'

function vector(group: string, label: string) {
  return `<div class="triple">${axes.map(i => `<label class="xyz">${letters[i]}
    <input type="number" step="1" value="0" name="${group}-${i}" aria-label="${label} ${letters[i]}">
    </label>`).join('')}</div>`
}

function controls(costume: boolean) {
  return `<div class="heading">
    <h2 id="transform-title">Transform ${costume ? 'costume' : 'backdrop'}</h2>
    ${btn('reset-box', 'undo', 'Reset all changes', 'Reset', 'link')}
  </div>
  <div class="transform-controls">
    <h3>Rotate 90°</h3>
    <div class="triple">${axes.map(i => btn('turn-box:' + i, 'rotate', 'Rotate around ' + letters[i], letters[i], 'xyz')).join('')}</div>
    <small>Shift-click to reverse the turn.</small>
    <h3>Flip</h3>
    <div class="triple">${axes.map(i => btn('flip-box:' + i, 'flip', 'Flip along ' + letters[i], letters[i], 'xyz')).join('')}</div>
    <small id="orientation-hint"></small>
    <section>
      <h3>Translate</h3>
      ${vector('move', 'Move along')}
      <div class="boundary" role="group" aria-label="At the edge of the box">
        <button data-action="boundary:keep">Keep size</button>
        <button data-action="boundary:crop">Crop</button>
        ${costume ? '<button data-action="boundary:extend">Extend</button>' : ''}
      </div>
      <small id="boundary-hint"></small>
    </section>
    ${costume ? `<section>
      <div class="heading"><h3>Resize</h3>${btn('fit-box', 'fit', 'Fit to content', 'Fit to content', 'link')}</div>
      <small>Positive adds layers. Negative removes them.</small>
      <h4>Negative faces</h4>${vector('low', 'Negative face')}
      <h4>Positive faces</h4>${vector('high', 'Positive face')}
    </section>` : ''}
  </div>
  <div class="transform-result" aria-live="polite">
    <div><span>Size</span><b id="new-size"></b></div>
    ${costume ? '<div><span>Origin</span><b id="new-origin"></b></div>' : ''}
    <p id="transform-status"></p>
  </div>
  <div class="actions"><button data-action="cancel-box">Cancel</button>
    ${btn('apply-box', 'check', 'Apply changes', 'Apply', 'accent')}</div>`
}

// The panel occupies the inspector while the main viewport remains available
// for orbit and zoom. Only Apply passes the final geometry to the editor.
export function transformDialog(editor: Editor, workspace: Workspace) {
  const original = editor.transformSource
  const costume = editor.editing
  const name = costume ? current(editor.sprite!).name : editor.project.backdrop.name
  const panel = document.createElement('dialog')
  panel.id = 'transform-panel'
  panel.setAttribute('aria-labelledby', 'transform-title')
  panel.innerHTML = controls(costume)
  const hud = document.createElement('div')
  hud.id = 'transform-hud'
  hud.innerHTML = `<div class="floating"><b id="preview-label">Preview</b><span>${escapeText(name)}</span>
    <i></i>${btn('frame-box', 'fit', 'Frame the entire box')}</div>
    <div class="floating">Drag to orbit · Scroll to zoom</div>`
  el('workspace').append(hud)
  document.querySelector('main')!.append(panel)
  workspace.startTransform()
  panel.show()

  const button = (action: string) => panel.querySelector<HTMLButtonElement>('[data-action="' + action + '"]')!
  const input = (group: string, i: number) => panel.querySelector<HTMLInputElement>('[name="' + group + '-' + i + '"]')!
  const read = (group: string) => axes.map(i => input(group, i).valueAsNumber) as Vec
  const restricted = !costume && axes.some(i => !canRotate(original.box.size, i))
  if (restricted) for (const i of axes) button('turn-box:' + i).disabled = !canRotate(original.box.size, i)
  el('orientation-hint').textContent = costume ? 'Turns and flips move the origin with the voxels.'
    : restricted ? 'A turn needs equal dimensions on the other two axes.' : 'Only this backdrop changes. Sprites stay in place.'

  let oriented = original
  let mode: Boundary = 'keep'
  let shown = original
  const moved = () => translate(oriented, read('move'), mode)

  function update(frame = false) {
    for (const b of panel.querySelectorAll('button[data-action^="boundary:"]')) {
      b.setAttribute('aria-pressed', String(b.getAttribute('data-action') === 'boundary:' + mode))
    }
    el('boundary-hint').textContent = {
      keep: costume ? 'Move artwork relative to the origin. Keep every voxel inside.' : 'Keep all occupied voxels inside the stage.',
      crop: 'Discard voxels that move outside the box.',
      extend: 'Grow only the faces that the artwork crosses.',
    }[mode]
    const beforeResize = moved()
    if (costume) button('fit-box').disabled = typeof beforeResize === 'string'
    const result = !costume || typeof beforeResize === 'string' ? beforeResize
      : resize(beforeResize, { low: read('low'), high: read('high') })
    const next = typeof result === 'string' ? original : result
    const error = typeof result === 'string' ? result : editor.validateTransform(next)
    workspace.previewTransform(next, frame || !same(next.box.size, shown.box.size))
    shown = next
    el('preview-label').textContent = typeof result === 'string' ? 'Original' : 'Preview'
    el('new-size').textContent = dims(original.box.size) + (same(next.box.size, original.box.size) ? '' : ' → ' + dims(next.box.size))
    if (next.origin) el('new-origin').textContent = next.origin.join(', ')
    const n = next.discarded
    const status = el('transform-status')
    status.textContent = error || (n ? n.toLocaleString() + (n === 1 ? ' voxel' : ' voxels') + ' will be discarded.' : 'All voxels kept')
    status.className = error ? 'error' : n ? 'warning' : ''
    button('apply-box').disabled = !!error || next.box === original.box
  }

  hud.onclick = event => {
    event.stopPropagation()
    if ((event.target as Element).closest('button')) workspace.previewTransform(shown, true)
  }
  panel.oninput = () => update()
  panel.onclick = event => {
    event.stopPropagation()
    const action = (event.target as Element).closest('button')?.dataset.action
    if (!action) return
    const [cmd, value] = action.split(':')
    switch (cmd) {
      case 'cancel-box': panel.close(); return
      case 'apply-box': panel.close('apply'); return
      case 'reset-box':
        oriented = original
        mode = 'keep'
        for (const field of panel.querySelectorAll('input')) field.value = '0'
        break
      case 'boundary': mode = value as Boundary; break
      case 'turn-box': case 'flip-box': {
        const result = reorient(oriented, cmd === 'turn-box' ? 'rotate' : 'flip', Number(value), event.shiftKey)
        if (typeof result === 'string') return
        oriented = result
        break
      }
      case 'fit-box': {
        const shape = moved()
        if (typeof shape === 'string' || !shape.origin) return
        const margins = fitMargins(shape.box, shape.origin)
        for (const i of axes) {
          input('low', i).valueAsNumber = margins.low[i]
          input('high', i).valueAsNumber = margins.high[i]
        }
        break
      }
    }
    update()
  }
  panel.onclose = () => {
    panel.remove()
    hud.remove()
    workspace.endTransform(panel.returnValue === 'apply' ? shown : undefined)
  }
  update(costume)
  input('move', 0).select()
}
