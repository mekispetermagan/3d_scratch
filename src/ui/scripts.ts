import { macros } from '../model/script/macros.ts'
import { Playback } from '../model/script/stage.ts'
import type { Editor } from '../model/editor.ts'
import { icon } from './icons.ts'
import { btn, el, escapeText } from './layout.ts'
import { modal } from './dialogs.ts'
import type { Workspace } from './workspace.ts'

export function scriptMenu(editor: Editor) {
  const subject = editor.sprite ?? editor.project.sprites[0]
  modal('Scripts', `
    <p>${subject ? 'Target · ' + escapeText(subject.name) : 'Add a sprite to try motion scripts.'}</p>
    <div class="scripts">
      ${macros.map((m, i) => `<button data-action="run:${i}" ${m.needsSprite && !subject ? 'disabled' : ''}>
        ${icon('play')}<span><strong>${escapeText(m.name)}</strong><small>${escapeText(m.description)}</small></span>
      </button>`).join('')}
    </div>
    <small>Preview a script, then keep or discard the changes.</small>
  `)
}

// Wall-clock timing and DOM updates live here. The runtime itself only
// advances a generator and returns the requested delay to its host.
export class ScriptPlayer {
  private timer = 0
  private playback?: Playback
  private held = new Set<string>()
  private taps = new Set<string>()
  get running() { return !!this.playback }

  constructor() {
    window.addEventListener('keydown', e => {
      if (!this.running || e.ctrlKey || e.metaKey || e.altKey || e.key === 'Escape') return
      if (e.key.startsWith('Arrow') || e.key.startsWith('Page') || e.code === 'Space') e.preventDefault()
      this.held.add(e.code)
      this.taps.add(e.code)
    })
    window.addEventListener('keyup', e => this.held.delete(e.code))
    window.addEventListener('blur', () => this.clearKeys())
  }

  private clearKeys() {
    this.held.clear()
    this.taps.clear()
  }

  start(index: number, editor: Editor, w: Workspace) {
    const macro = macros[index]
    const playback = this.playback = new Playback(macro, editor.project, editor.sprite)
    w.startScript(playback.preview)
    el('transport').innerHTML = `
      <div><strong>${escapeText(macro.name)}</strong><small id="state">${escapeText(macro.controls ?? 'Running…')}</small></div>
      ${btn('restore', 'undo', 'Discard script changes (Esc)', 'Restore')}
      ${btn('keep', 'check', 'Keep script changes', 'Keep', 'accent')}`
    const step = () => {
      try {
        const delay = playback.advance(new Set([...this.held, ...this.taps]))
        this.taps.clear()
        w.scriptFrame(playback.preview, playback.stage.takeChanges())
        if (delay === null) el('state').textContent = 'Preview finished'
        else this.timer = window.setTimeout(step, Math.max(16, delay * 1000))
      } catch (error) {
        this.finish(editor, w, false)
        console.error(error)
        w.notify('Script stopped. Your project is unchanged.')
      }
    }
    step()
  }

  finish(editor: Editor, w: Workspace, keep: boolean) {
    if (!this.playback) return
    clearTimeout(this.timer)
    this.clearKeys()
    const preview = this.playback.preview
    this.playback = undefined
    const saved = keep && editor.keepPreview(preview)
    w.endScript()
    if (keep) w.notify(saved ? 'Changes kept · Undo with Ctrl Z' : 'No changes to keep')
  }
}
