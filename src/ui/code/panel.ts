import * as Scratch from 'scratch-blocks'
import type { Editor } from '../../model/editor.ts'
import type { Project, Sprite } from '../../model/project.ts'
import { Runtime } from '../../model/script/runtime.ts'
import type { Program, Stack } from '../../model/script/program.ts'
import { capture, clickedStack, menuReferences, toolbox, workspaceState } from './adapter.ts'
import { theme, registerMenus } from './blocks.ts'
import { el } from '../layout.ts'

export class CodePanel {
  private ws: Scratch.WorkspaceSvg
  private target?: Project | Sprite
  private program?: Program
  private editor?: Editor
  private sprite: boolean
  private names: string[]
  private backdrops: string[]
  private links = menuReferences()
  private scroll = new WeakMap<Project | Sprite, [number, number]>()
  private pending = 0
  private notify: (message: string) => void

  constructor(editor: Editor, notify: (message: string) => void, play: (stack: Stack) => void) {
    this.notify = notify
    this.sprite = !!editor.sprite
    this.names = editor.project.sprites.map(s => s.name)
    this.backdrops = editor.project.backdrops.map(b => b.name)
    registerMenus(() => this.names, () => this.sprite, () => this.backdrops, () => this.links)
    const host = el('blocks')
    this.ws = Scratch.inject(host, {
      media: import.meta.env.DEV ? '/node_modules/scratch-blocks/media/' : '/blocks/',
      toolbox: toolbox(this.sprite, this.names[0], this.backdrops[0]), theme, sounds: false, comments: false, collapse: false,
      trashcan: false, maxBlocks: 3000,
      grid: { spacing: 32, length: 2, colour: '#c4ccda', snap: false },
      zoom: { controls: true, wheel: true, startScale: .7, minScale: .3, maxScale: 1.4, scaleSpeed: 1.15 },
      move: { scrollbars: true, drag: true, wheel: false },
    })
    new ResizeObserver(() => {
      if (host.clientWidth) Scratch.svgResize(this.ws)
    }).observe(host)
    this.ws.addChangeListener(event => {
      if (!document.body.classList.contains('coding')) return
      if (event instanceof Scratch.Events.Click && event.blockId && !Scratch.WidgetDiv.isVisible() &&
        !Scratch.DropDownDiv.isVisible() && this.editor && !el('coding').inert) {
        const block = this.ws.getBlockById(event.blockId)
        if (!block || block.isShadow() || !this.flush()) return
        const stack = clickedStack(block)
        if (block.outputConnection) {
          const { project, sprite } = this.editor
          const index = sprite ? project.sprites.indexOf(sprite) : -1
          const value = new Runtime(project).inspect(index, stack.blocks[0])
          Scratch.reportValue(block.id, String(value))
        } else play(stack)
        return
      }
      if (event.isUiEvent || !event.recordUndo) return
      clearTimeout(this.pending)
      this.pending = window.setTimeout(() => this.flush(), 60)
    })
  }

  sync(editor: Editor) {
    const target = editor.sprite ?? editor.project
    el('coding-for').textContent = editor.sprite?.name ?? 'Stage'
    const names = editor.project.sprites.map(s => s.name)
    const backdrops = editor.project.backdrops.map(b => b.name)
    const update = backdrops.length !== this.backdrops.length || backdrops.some((n, i) => n !== this.backdrops[i]) ||
      this.sprite !== !!editor.sprite || names.length !== this.names.length ||
      names.some((n, i) => n !== this.names[i])
    if (!update && target === this.target && target.scripts === this.program) return
    if (this.target) this.scroll.set(this.target, [this.ws.scrollX, this.ws.scrollY])
    this.editor = editor
    this.target = target
    this.program = target.scripts
    this.links = menuReferences(this.program)
    Scratch.Events.disable()
    try {
      if (update) {
        this.names = names
        this.backdrops = backdrops
        this.sprite = !!editor.sprite
        this.ws.updateToolbox(toolbox(this.sprite, names[0], backdrops[0]))
        // Scratch's continuous toolbox intentionally ignores refreshSelection.
        const palette = this.ws.getToolbox() as Scratch.IToolbox & { forceRerender(): void }
        palette.forceRerender()
        this.ws.getFlyout()?.scrollToStart()
      }
      Scratch.serialization.workspaces.load(workspaceState(this.program ?? [], this.sprite), this.ws)
      this.ws.clearUndo()
      this.ws.scroll(...(this.scroll.get(target) ?? [0, 0]))
    } finally { Scratch.Events.enable() }
  }

  flush(force = false) {
    clearTimeout(this.pending)
    if (!this.target || !this.editor || (!this.pending && !force)) return true
    try {
      const blocks = capture(this.ws)
      this.pending = 0
      if (JSON.stringify(blocks) !== JSON.stringify(this.program ?? [])) {
        this.program = blocks
        this.editor.setScripts(this.target, blocks)
      }
      return true
    } catch (error) {
      console.warn(error)
      this.notify('Script too large or invalid. Undo the last block edit.')
      return false
    }
  }

  undoBlock() { this.ws.undo(false) }
}
