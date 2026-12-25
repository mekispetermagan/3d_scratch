import type { Project, Sprite } from '../project.ts'
import { Actor, Stage, copyForPlayback } from './stage.ts'
import { execute } from './commands.ts'
import type { Block, Program, Stack, Value } from './program.ts'
import { Data, evaluate, FPS, inputs, name, number, truth } from './values.ts'
import type { Environment, Subject } from './values.ts'
import { keyCodes, vocabulary } from './vocabulary.ts'

export const MAX_CLONES = 300
const MAX_THREADS = 2048
const MAX_STEPS = 128

interface Target extends Subject {
  sprite?: Sprite
  scripts: Program
  dead?: boolean
  running?: Map<Stack, Thread>
  queued?: Map<Stack, Thread>
}
interface Thread {
  target: Target
  script: Stack
  run: Generator<number>
  wake: number
  done: boolean
}

export interface Events {
  keys?: ReadonlySet<string>
  pressed?: ReadonlySet<string>
  clicks?: readonly (Sprite | undefined)[]
}

// tick() is the only clock. Within a tick, command effects are immediately
// visible to later scripts. New receivers and clones run on the next tick.
export class Runtime implements Environment {
  readonly preview: Project
  readonly stage: Stage
  readonly global = new Data()
  readonly random: () => number
  frame = 0
  timerStart = 1
  anyKey = false
  stopped = false
  private targets: Target[]
  private threads = new Set<Thread>()
  private queued = new Set<Thread>()
  private singleStack = false
  private lastId = 0
  private originalCount: number
  private previous: ReadonlySet<string> = new Set()

  constructor(project: Project, random: () => number = Math.random) {
    this.random = random
    this.preview = copyForPlayback(project)
    this.stage = new Stage(this.preview, 0)
    this.originalCount = project.sprites.length
    this.targets = [{ scripts: project.scripts ?? [], cloneId: 0, local: new Data() },
      ...this.preview.sprites.map((sprite, i) => ({
        sprite, actor: this.stage.actors[i], scripts: sprite.scripts ?? [], cloneId: 0, local: new Data(),
      }))]
  }

  // The target index matches the project sprite array, with -1 for stage.
  inspect(index: number, expression: Block) {
    return evaluate(expression, this, this.targets[index + 1], [])
  }

  startStack(index: number, script: Stack) {
    this.singleStack = true
    this.launch(this.targets[index + 1], script, 1)
  }

  get cloneCount() { return this.preview.sprites.length - this.originalCount }

  touching(self: Subject, other: string) {
    return this.targets.some(t => !t.dead && self !== t && t.actor && (other === 'any sprite' || name(t.actor.name) === other) &&
      self.actor?.touching(t.actor))
  }

  private launch(target: Target, script: Stack, wake: number) {
    // Keep at most one pending activation per hat. Do not interrupt a
    // receiver before it has had its turn if the sender broadcasts every tick.
    const queued = target.queued ??= new Map()
    const old = queued.get(script)
    if (old) return old
    if (this.queued.size >= MAX_THREADS) return
    const code = vocabulary[script.blocks[0].op].shape === 'hat' ? script.blocks.slice(1) : script.blocks
    const thread: Thread = { target, script, wake, done: false, run: this.sequence(target, code, [], 0) }
    queued.set(script, thread)
    this.queued.add(thread)
    return thread
  }

  private cancel(thread: Thread) {
    thread.done = true
    if (this.threads.delete(thread)) thread.target.running?.delete(thread.script)
    if (this.queued.delete(thread)) thread.target.queued?.delete(thread.script)
  }

  tick({ keys = new Set<string>(), pressed, clicks = [] }: Events = {}) {
    if (this.stopped) return
    this.frame++
    this.stage.updateKeys(keys)
    this.anyKey = keys.size > 0
    const down = pressed ?? new Set([...keys].filter(k => !this.previous.has(k)))
    this.previous = keys
    if (this.frame === 1 || down.size || clicks.length) this.dispatch(down, clicks)
    this.advance()
    this.targets = this.targets.filter(t => !t.dead)
  }

  private dispatch(down: ReadonlySet<string>, clicks: readonly (Sprite | undefined)[]) {
    for (const target of this.targets) {
      for (const script of target.scripts) {
        const hat = script.blocks[0]
        const key = hat.op === 'key' ? String(hat.args![0]) : ''
        if ((hat.op === 'flag' && this.frame === 1 && !this.singleStack) ||
            (hat.op === 'click' && clicks.includes(target.sprite)) ||
            (key && (key === 'any' ? down.size > 0 : down.has(keyCodes.get(key)!)))) {
          this.launch(target, script, this.frame)
        }
      }
    }
  }

  private advance() {
    for (const t of this.queued) {
      this.queued.delete(t)
      t.target.queued!.delete(t.script)
      const running = t.target.running ??= new Map()
      const old = running.get(t.script)
      if (old) this.cancel(old)
      if (this.threads.size >= MAX_THREADS) { t.done = true; continue }
      running.set(t.script, t)
      this.threads.add(t)
    }
    for (const t of this.threads) {
      if (t.wake > this.frame) continue
      for (let i = 0; i < MAX_STEPS && !t.done; i++) {
        const step = t.run.next()
        if (step.done || step.value < 0) { this.cancel(t); break }
        if (step.value > 0) { t.wake = this.frame + step.value; break }
      }
    }
  }

  private broadcast(message: string) {
    const receivers: Thread[] = []
    for (const target of this.targets) {
      if (target.dead) continue
      for (const script of target.scripts) {
        const hat = script.blocks[0]
        if (hat.op !== 'receive' || name(String(hat.args![0])) !== message) continue
        const thread = this.launch(target, script, this.frame + 1)
        if (thread) receivers.push(thread)
      }
    }
    return receivers
  }

  private clone(self: Target, source: string) {
    if (this.cloneCount >= MAX_CLONES) return
    const parent = source === 'myself' ? self
      : this.targets.find(t => !t.cloneId && t.actor && name(t.actor.name) === source)
    if (!parent?.sprite) return
    const sprite = { ...parent.sprite }
    const target = { sprite, actor: new Actor(sprite, this.stage), scripts: parent.scripts,
      local: parent.local.copy(), cloneId: ++this.lastId }
    this.preview.sprites.push(sprite)
    this.targets.push(target)
    for (const script of target.scripts) {
      if (script.blocks[0].op === 'cloned') this.launch(target, script, this.frame + 1)
    }
  }

  private remove(target: Target) {
    if (!target.cloneId || !target.sprite) return
    target.dead = true
    this.preview.sprites.splice(this.preview.sprites.indexOf(target.sprite), 1)
    for (const t of target.running?.values() ?? []) this.cancel(t)
    for (const t of target.queued?.values() ?? []) this.cancel(t)
  }

  stop() {
    this.stopped = true
    for (const t of this.threads) this.cancel(t)
    for (const t of this.queued) this.cancel(t)
    this.preview.sprites.length = this.originalCount
    this.targets.length = this.originalCount + 1
  }

  // A zero yield consumes one instruction of the per-thread budget. Positive
  // yields suspend for that many ticks. Empty loops therefore also yield.
  private *sequence(self: Target, blocks: Block[], params: Value[], depth: number): Generator<number> {
    for (const block of blocks) {
      const args = inputs(block, this, self, params)
      const [a, b, c] = args
      const body = block.body ?? []
      switch (block.op) {
        case 'if': case 'ifElse':
          yield* this.sequence(self, truth(a) ? body : block.otherwise ?? [], params, depth)
          break
        case 'repeat': case 'forever': case 'until': {
          let count = block.op === 'repeat' ? Math.round(number(a)) : Infinity
          let finished = block.op === 'until' && truth(a)
          while (count-- > 0 && !finished) {
            yield* this.sequence(self, body, params, depth)
            yield 1
            if (block.op === 'until') finished = truth(evaluate(block.args![0], this, self, params))
          }
          break
        }
        case 'waitUntil':
          if (!truth(a)) do { yield 1 } while (!truth(evaluate(block.args![0], this, self, params)))
          break
        case 'wait': yield Math.max(1, Math.ceil(number(a) * FPS)); break
        case 'frames': yield Math.max(1, Math.round(number(a))); break
        case 'clone': this.clone(self, name(a)); break
        case 'deleteClone': this.remove(self); return
        case 'send': case 'sendWait': {
          const pending = this.broadcast(name(a))
          if (block.op === 'sendWait') while (pending.some(t => !t.done)) yield 1
          break
        }
        case 'stop':
          if (a === 'all') this.stop()
          else yield -1
          return
        case 'call': {
          const procedure = self.scripts.find(({ blocks: [hat] }) =>
            hat.op === 'define' && name(String(hat.args![0])) === name(a))
          if (procedure && depth < 32) {
            yield 0
            yield* this.sequence(self, procedure.blocks.slice(1), [b, c], depth + 1)
          }
          break
        }
        default: execute(block.op, args, this, self)
      }
      yield 0
    }
  }
}
