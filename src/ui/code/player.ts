import type { Stack } from '../../model/script/program.ts'
import type { Sprite } from '../../model/project.ts'
import type { Editor } from '../../model/editor.ts'
import { Runtime } from '../../model/script/runtime.ts'
import { FPS } from '../../model/script/values.ts'
import { btn, el } from '../layout.ts'
import type { Workspace } from '../workspace.ts'

export class BlockPlayer {
  private timer = 0
  private runtime?: Runtime
  private held = new Set<string>()
  private taps = new Set<string>()
  private clicks: (Sprite | undefined)[] = []
  get active() { return !!this.runtime }

  constructor() {
    window.addEventListener('keydown', e => {
      if (!this.runtime || this.runtime.stopped || e.ctrlKey || e.metaKey || e.altKey || e.key === 'Escape') return
      e.preventDefault()
      this.held.add(e.code)
      if (!e.repeat) this.taps.add(e.code)
    })
    window.addEventListener('keyup', e => this.held.delete(e.code))
    window.addEventListener('blur', () => { this.held.clear(); this.taps.clear() })
  }

  private clear() {
    clearTimeout(this.timer)
    this.held.clear()
    this.taps.clear()
    this.clicks = []
  }

  start(editor: Editor, w: Workspace, stack?: Stack) {
    const runtime = this.runtime = new Runtime(editor.project)
    if (stack) runtime.startStack(editor.sprite ? editor.project.sprites.indexOf(editor.sprite) : -1, stack)
    document.body.classList.add('block-play')
    w.startScript(runtime.preview, sprite => {
      if (!runtime.stopped) this.clicks.push(sprite)
    })
    el('transport').innerHTML = '<div><small id="clock"></small></div>' +
      btn('stop', 'stop', 'Stop project') + btn('restore', 'undo', 'Discard changes (Esc)', 'Restore') +
      btn('keep', 'check', 'Keep changes as one edit', 'Keep', 'accent')
    const clock = el('clock')
    // Track an absolute deadline. Coalesce drawing on slow devices and avoid
    // trying to replay minutes of missed ticks after tab suspension.
    let deadline = performance.now()
    const step = () => {
      const now = performance.now()
      if (now - deadline > 200) deadline = now
      try {
        while (deadline <= now && !runtime.stopped) {
          runtime.tick({ keys: new Set([...this.held, ...this.taps]), pressed: this.taps, clicks: this.clicks })
          this.taps.clear()
          this.clicks = []
          deadline += 1000 / FPS
        }
        if (runtime.stopped) { this.stop(w); return }
        w.scriptFrame(runtime.preview, runtime.stage.takeChanges())
        const count = runtime.cloneCount
        clock.textContent = 'Frame ' + runtime.frame + (count ? ' · ' + count + (count === 1 ? ' clone' : ' clones') : '')
        this.timer = window.setTimeout(step, Math.max(1, Math.ceil(deadline - performance.now())))
      } catch (error) {
        console.error(error)
        this.finish(editor, w, false)
        w.notify('Playback interrupted. Your project is unchanged.')
      }
    }
    step()
  }

  stop(w: Workspace) {
    const r = this.runtime
    if (!r) return
    this.clear()
    r.stop()
    w.scriptFrame(r.preview, r.stage.takeChanges())
    el('clock').textContent = 'Stopped · ' + r.frame
    document.querySelectorAll<HTMLButtonElement>('[data-action=stop]').forEach(b => b.disabled = true)
  }

  finish(editor: Editor, w: Workspace, keep: boolean) {
    const r = this.runtime
    if (!r) return
    this.clear()
    r.stop()
    this.runtime = undefined
    document.body.classList.remove('block-play')
    const changed = keep && editor.keepPreview(r.preview)
    w.endScript()
    if (keep) w.notify(changed ? 'Changes kept · Undo with Ctrl Z' : 'No changes to keep')
  }
}
