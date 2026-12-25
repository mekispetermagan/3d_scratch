import { BlockPlayer } from './code/player.ts'
import type { CodePanel } from './code/panel.ts'
import { codeGuide, resizePanel } from './code/layout.ts'
import { Editor } from '../model/editor.ts'
import { example } from '../model/example.ts'
import type { Asset } from '../model/assets.ts'
import { allFiles, extensions, download, assetAt, assetMenu, editAsset } from './assets.ts'
import { transformDialog } from './transform.ts'
import { decode, decodeAsset, fileLimit } from '../model/files.ts'
import type { Mode } from '../model/camera.ts'
import type { Vec } from '../model/geometry.ts'
import { current, newProject } from '../model/project.ts'
import type { Project } from '../model/project.ts'
import { spawnPoint } from '../model/tools.ts'
import type { Tool } from '../model/tools.ts'
import { Workspace } from './workspace.ts'
import { ScriptPlayer, scriptMenu } from './scripts.ts'
import { el } from './layout.ts'
import { confirmDialog, createDialog, help, library, nameDialog } from './dialogs.ts'

export class App {
  private editor = new Editor(example())
  private workspace = new Workspace(this.editor)
  private player = new ScriptPlayer()
  private blocks = new BlockPlayer()
  private panel?: CodePanel
  private dialog = el('modal') as HTMLDialogElement
  private file = el('file') as HTMLInputElement

  private contextAsset?: Asset

  constructor() {
    resizePanel()
    this.workspace.onRefresh = () => {
      if (!this.workspace.coding) return
      if (this.editor.editing) {
        this.workspace.coding = false
        this.modeButtons()
      } else this.panel?.sync(this.editor)
    }
    this.workspace.beforeSelect = () => !this.workspace.coding || !this.panel || this.panel.flush(true)
    this.modeButtons()
    document.addEventListener('fullscreenchange', () => {
      if (!document.fullscreenElement && document.body.classList.contains('focus')) this.workspace.toggle('expand')
    })
    document.addEventListener('contextmenu', event => {
      const node = (event.target as Element).closest<HTMLElement>('[data-asset]')
      if (!node || this.blocks.active || this.player.running || this.dialog.open) return
      event.preventDefault()
      if (this.workspace.coding && this.panel && !this.panel.flush(true)) return
      const [kind, index] = node.dataset.asset!.split(':')
      this.openMenu(assetAt(this.editor, kind, Number(index)), event.clientX, event.clientY)
    })
    el('asset-menu').addEventListener('toggle', () => {
      if (!el('asset-menu').matches(':popover-open')) this.contextAsset = undefined
    })
    this.file.accept = allFiles
    this.file.onchange = () => this.load()
    window.addEventListener('beforeunload', event => {
      if (this.panel?.flush() === false || this.editor.dirty) { event.preventDefault(); event.returnValue = true }
    })
    document.addEventListener('click', e => {
      const target = e.target as HTMLElement
      const action = target.closest<HTMLElement>('[data-action]')?.dataset.action
      if (action !== 'cameras') this.workspace.cameraMenu(false)
      if (action) this.command(action, e.shiftKey)
    })
    document.addEventListener('change', e => {
      const target = e.target
      if (!(target instanceof HTMLInputElement)) return
      const kind = target.dataset.position ? 'position' : target.dataset.origin ? 'origin' : null
      const s = this.editor.sprite
      if (!kind || !s) return
      const index = Number(target.dataset[kind])
      const old = kind === 'position' ? s.position : current(s).origin
      const value: Vec = [...old]
      value[index] = target.valueAsNumber
      const error = kind === 'position' ? this.editor.position(value) : this.editor.setOrigin(value)
      if (error) {
        this.workspace.notify(error)
        target.value = String(old[index])
      }
    })
    document.addEventListener('keydown', e => this.keyboard(e), true)
  }

  private modeButtons() {
    const coding = this.workspace.coding
    document.body.classList.toggle('coding', coding)
    for (const mode of ['build', 'code']) {
      document.querySelector('[data-action=' + mode + ']')!.setAttribute('aria-pressed', String(coding === (mode === 'code')))
    }
  }

  private async setMode(code: boolean) {
    const w = this.workspace
    w.stopPreview()
    w.release()
    if (this.editor.editing) this.editor.select(this.editor.sprite)
    w.coding = code
    this.modeButtons()
    if (!code) return
    try {
      const { CodePanel } = await import('./code/panel.ts')
      if (!w.coding) return
      this.panel ??= new CodePanel(this.editor, msg => w.notify(msg), stack => {
        if (!this.workspace.coding || this.blocks.active || this.player.running) return
        w.release()
        this.blocks.start(this.editor, w, stack)
      })
      this.panel.sync(this.editor)
      w.properties()
    } catch (error) {
      console.error(error)
      w.coding = false
      this.modeButtons()
      w.notify('Could not open Scratch Blocks.')
    }
  }

  private expand() {
    this.workspace.toggle('expand')
    if (document.fullscreenElement) void document.exitFullscreen()
    else if ((this.workspace.coding || this.blocks.active) && document.body.classList.contains('focus')) {
      document.documentElement.requestFullscreen?.().catch(() => this.workspace.notify('Using the full browser window.'))
    }
  }

  private replace(project: Project) {
    this.editor = new Editor(project)
    this.workspace.open(this.editor)
  }

  private confirmReplace(next: () => void) {
    if (!this.editor.dirty) next()
    else confirmDialog('Discard changes?', 'The current project has unsaved changes.', 'Discard', next)
  }

  private openMenu(asset: Asset | undefined, x: number, y: number) {
    if (!asset) return
    this.workspace.release()
    this.workspace.stopPreview()
    this.contextAsset = asset
    assetMenu(this.editor, asset, x, y)
  }

  private async load() {
    const file = this.file.files?.[0]
    const accept = this.file.accept
    const editor = this.editor
    this.file.value = ''
    if (!file) return
    try {
      if (file.size > fileLimit) throw new Error()
      const data = await file.arrayBuffer()
      if (editor !== this.editor || this.blocks.active || this.player.running) return
      if (accept === allFiles && file.name.toLowerCase().endsWith('.3dscratch')) {
        const project = decode(data)
        this.confirmReplace(() => this.replace(project))
      } else {
        const asset = decodeAsset(data)
        if (accept !== allFiles && extensions[asset.kind] !== accept) throw new Error()
        this.workspace.notify(editor.importAsset(asset))
      }
    } catch {
      this.workspace.notify('Could not open this file. Choose a valid ' + (accept === allFiles ? '3D Scratch project or asset.' : accept + ' file.'))
    }
  }

  private save(asset?: Asset) {
    try {
      const filename = download(this.editor, asset)
      if (!asset) {
        this.editor.markSaved()
        this.workspace.refreshTitle()
      }
      this.workspace.notify('Download started · ' + filename)
    } catch {
      this.workspace.notify('Could not save. Check the project and script size limits.')
    }
  }

  private command(action: string, reverse = false) {
    const [cmd, arg] = action.split(':')
    const index = Number(arg)
    const w = this.workspace
    const e = this.editor
    const s = e.sprite
    const p = e.project
    if (this.blocks.active) {
      if (cmd === 'stop') this.blocks.stop(w)
      if (cmd === 'expand') this.expand()
      if (cmd === 'keep' || cmd === 'restore' || cmd === 'flag') this.blocks.finish(e, w, cmd === 'keep')
      if (cmd !== 'flag') return
    }
    const capture = ['build', 'flag', 'save', 'stage', 'select', 'open', 'new', 'import', 'export', 'manage', 'asset-save'].includes(cmd)
    if (w.coding && this.panel && !this.panel.flush(capture)) {
      if (cmd === 'undo') this.panel.undoBlock()
      return
    }
    if (this.player.running) {
      if (cmd === 'keep' || cmd === 'restore') this.player.finish(e, w, cmd === 'keep')
      return
    }
    if (['open', 'new', 'rename', 'help', 'palette', 'costume', 'sprite', 'delete', 'rename-object', 'scripts',
      'import', 'export', 'duplicate', 'transform', 'new-backdrop'].includes(cmd)) {
      w.release()
      w.stopPreview()
    }
    switch (cmd) {
      case 'code': case 'build': void this.setMode(cmd === 'code'); break
      case 'code-help': codeGuide(); break
      case 'flag':
        w.release()
        w.stopPreview()
        this.blocks.start(e, w)
        break
      case 'close': this.dialog.close(); break
      case 'undo': e.undo(); break
      case 'redo': e.redo(); break
      case 'new':
        this.confirmReplace(() => createDialog('project', 'Untitled', (name, size, grass) => this.replace(newProject(name, size, grass))))
        break
      case 'example': this.dialog.close(); this.replace(example()); break
      case 'open': case 'import':
        this.file.accept = cmd === 'open' ? allFiles : extensions[arg as Asset['kind']]
        this.file.click()
        break
      case 'export': {
        const asset = assetAt(e, arg)
        if (asset) this.save(asset)
        break
      }
      case 'manage': {
        const rect = document.querySelector('[data-action="' + action + '"]')!.getBoundingClientRect()
        this.openMenu(assetAt(e, arg), rect.left, rect.bottom)
        break
      }
      case 'asset-save': case 'asset-duplicate': case 'asset-rename': case 'asset-delete': {
        const asset = this.contextAsset
        this.contextAsset = undefined
        el('asset-menu').hidePopover()
        if (!asset) break
        if (cmd === 'asset-save') this.save(asset)
        else editAsset(cmd, e, asset, msg => w.notify(msg))
        break
      }
      case 'new-backdrop':
        nameDialog('New backdrop', 'Backdrop ' + (p.backdrops.length + 1), n => w.notify(e.addBackdrop(n)), 'Create')
        break
      case 'backdrop': e.switchBackdrop(index); break
      case 'transform': transformDialog(e, w); break
      case 'save': this.save(); break
      case 'rename': nameDialog('Rename project', p.name, n => e.rename(p, n)); break
      case 'help': help(); break
      case 'scripts': scriptMenu(e); break
      case 'run': this.dialog.close(); this.player.start(index, e, w); break
      case 'slot': w.selectSlot(index); break
      case 'material': this.dialog.close(); w.choose(index); break
      case 'palette': library(w.material, w.slot); break
      case 'tool': w.setTool(arg as Tool); break
      case 'grid': case 'bounds': w.toggle(cmd); break
      case 'expand': this.expand(); break
      case 'cameras': w.cameraMenu(el('cameras').hidden); break
      case 'mode': w.camera(arg as Mode | 'whole'); break
      case 'frame': w.camera('frame'); break
      case 'stage': e.select(null); break
      case 'select': e.select(p.sprites[index]); break
      case 'visible': e.toggle(p.sprites[index]); break
      case 'sprite':
        if (w.coding) void this.setMode(false)
        createDialog('sprite', 'Sprite ' + (p.sprites.length + 1), (name, size) =>
          e.addSprite(name, size, spawnPoint(p.stage, w.cam.eye, w.cam.forward)))
        break
      default:
        if (!s) return
        switch (cmd) {
          case 'edit': e.select(s, true); break
          case 'back': e.select(s); break
          case 'rotate': w.notify(e.turn(index, reverse ? -1 : 1)); break
          case 'wear': w.stopPreview(); w.notify(e.switchCostume(index)); break
          case 'play': w.play(); break
          case 'costume':
            createDialog('costume', 'Costume ' + (s.costumes.length + 1), (name, size) => e.addCostume(name, size))
            break
          case 'rename-object': case 'delete': case 'duplicate': {
            const asset = assetAt(e, e.editing ? 'costume' : 'sprite')
            const action = cmd === 'rename-object' ? 'asset-rename' : 'asset-' + cmd
            if (asset) editAsset(action, e, asset, msg => w.notify(msg))
            break
          }
        }
    }
  }

  private keyboard(event: KeyboardEvent) {
    const transform = document.querySelector<HTMLDialogElement>('#transform-panel')
    if (transform) {
      if (event.key === 'Escape') transform.close()
      if ((event.ctrlKey || event.metaKey) && ['s', 'o'].includes(event.key.toLowerCase())) event.preventDefault()
      return
    }
    if (this.dialog.open || el('asset-menu').matches(':popover-open') || event.target instanceof HTMLInputElement || event.altKey) return
    const key = event.key.toLowerCase()
    const mod = event.ctrlKey || event.metaKey
    if (this.player.running || this.blocks.active) {
      if (key === 'escape') this.command('restore')
      if (mod && key === 's') event.preventDefault()
      return
    }
    if (this.workspace.coding && !mod && !['v', 'home', 'f', 'escape'].includes(key)) return
    const shortcuts: Record<string, string> = mod ? {
      z: event.shiftKey ? 'redo' : 'undo', y: 'redo', o: 'open', s: 'save',
    } : {
      '?': 'help', g: 'grid', e: 'palette', home: 'frame', b: 'tool:build', i: 'tool:pick', p: 'tool:paint', h: 'tool:pan', v: 'expand',
      f: this.workspace.cam.mode === 'fly' ? 'mode:orbit' : 'mode:fly',
    }
    if (!mod && key === 'escape') this.workspace.cameraMenu(false)
    if (!mod && /^[1-9]$/.test(key)) shortcuts[key] = 'slot:' + (Number(key) - 1)
    if (Object.hasOwn(shortcuts, key)) {
      if (this.workspace.coding) event.stopImmediatePropagation()
      event.preventDefault()
      if (!event.repeat || mod) this.command(shortcuts[key])
      return
    }
    const movement: Record<string, Vec> = {
      arrowleft: [-1, 0, 0], arrowright: [1, 0, 0], arrowup: [0, 0, 1], arrowdown: [0, 0, -1],
      pageup: [0, 1, 0], pagedown: [0, -1, 0],
    }
    if (!mod && !this.editor.editing && this.editor.sprite && Object.hasOwn(movement, key)) {
      event.preventDefault()
      this.workspace.notify(this.editor.move(movement[key]))
    }
  }
}
