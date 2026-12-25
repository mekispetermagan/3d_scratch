import type { Editor } from '../model/editor.ts'
import type { Asset } from '../model/assets.ts'
import { encode, encodeAsset } from '../model/files.ts'
import { canRotate } from '../model/transform.ts'
import { confirmDialog, modal, nameDialog } from './dialogs.ts'
import { btn, el, escapeText } from './layout.ts'

export const extensions = { sprite: '.3dsprite', costume: '.3dcostume', backdrop: '.3dbackdrop' }
export const allFiles = ['.3dscratch', ...Object.values(extensions)].join(',')

export function download(editor: Editor, asset?: Asset) {
  const title = asset ? asset.value.name : editor.project.name
  const filename = title.replace(/[^\p{L}\p{N} _.-]/gu, '_') + (asset ? extensions[asset.kind] : '.3dscratch')
  const data = asset ? encodeAsset(asset) : encode(editor.project)
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([data], { type: 'application/octet-stream' }))
  a.download = filename
  a.click()
  window.setTimeout(() => URL.revokeObjectURL(a.href), 30000)
  return filename
}

export function assetAt(editor: Editor, kind: string, index?: number): Asset | undefined {
  const p = editor.project, s = editor.sprite
  switch (kind) {
    case 'backdrop': {
      const value = p.backdrops[index ?? p.activeBackdrop]
      if (value) return { kind, value }
      break
    }
    case 'sprite': {
      const value = index === undefined ? s : p.sprites[index]
      if (value) return { kind, value }
      break
    }
    case 'costume': {
      const value = s?.costumes[index ?? s.active]
      if (value) return { kind, value }
    }
  }
}

export function assetMenu(editor: Editor, asset: Asset, x: number, y: number) {
  const menu = el('asset-menu')
  const allowDelete = asset.kind === 'sprite' || (asset.kind === 'costume'
    ? editor.sprite!.costumes.length > 1 : editor.project.backdrops.length > 1)
  menu.innerHTML = '<strong>' + escapeText(asset.value.name) + '</strong>' +
    btn('asset-duplicate', 'copy', 'Duplicate ' + asset.kind, 'Duplicate') +
    btn('asset-rename', 'pencil', 'Rename ' + asset.kind, 'Rename') +
    btn('asset-save', 'download', 'Save ' + asset.kind, 'Save ' + asset.kind) +
    (allowDelete ? btn('asset-delete', 'trash', 'Delete ' + asset.kind, 'Delete', 'danger') : '')
  menu.showPopover()
  menu.style.left = Math.max(6, Math.min(x, innerWidth - menu.offsetWidth - 8)) + 'px'
  menu.style.top = Math.max(6, Math.min(y, innerHeight - menu.offsetHeight - 8)) + 'px'
  menu.querySelector('button')!.focus({ preventScroll: true })
}

export function editAsset(action: string, editor: Editor, asset: Asset, notify: (message?: string | void) => void) {
  const { kind, value } = asset
  if (action === 'asset-duplicate') notify(editor.duplicate(asset))
  if (action === 'asset-rename') nameDialog('Rename ' + kind, value.name, n => notify(editor.rename(value, n)))
  if (action === 'asset-delete') {
    confirmDialog('Delete ' + kind + '?', 'Remove ' + value.name + ' from this project?', 'Delete', () => {
      switch (asset.kind) {
        case 'sprite': editor.deleteSprite(asset.value); break
        case 'costume': notify(editor.deleteCostume(editor.sprite?.costumes.indexOf(asset.value))); break
        case 'backdrop': notify(editor.deleteBackdrop(editor.project.backdrops.indexOf(asset.value))); break
      }
    })
  }
}

export function transformDialog(editor: Editor) {
  const { box, editing } = editor
  const axes = ['X', 'Y', 'Z']
  const d = modal(editing ? 'Transform costume' : 'Transform backdrop', `
    <p>${editing ? 'The origin moves with the voxels.' : 'Only the current backdrop changes. Sprites stay in place.'}</p>
    <h3>Rotate 90°</h3>
    <div class="triple">${axes.map((axis, i) => btn('turn-box:' + i, 'rotate', 'Rotate around ' + axis, axis, 'xyz')).join('')}</div>
    <p class="hint">Shift-click to reverse the rotation.</p>
    <h3>Flip</h3>
    <div class="triple">${axes.map((axis, i) => btn('flip-box:' + i, 'flip', 'Flip along ' + axis, axis, 'xyz')).join('')}</div>
    ${!editing && axes.some((_, i) => !canRotate(box.size, i))
      ? '<p class="hint">Backdrop rotation requires matching dimensions on the other two axes.</p>' : ''}
  `)
  if (!editing) {
    d.querySelectorAll<HTMLButtonElement>('[data-action^="turn-box:"]').forEach((button, i) => {
      button.disabled = !canRotate(box.size, i)
    })
  }
}
