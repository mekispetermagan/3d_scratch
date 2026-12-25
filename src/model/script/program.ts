import { hasBody, isReporter, vocabulary } from './vocabulary.ts'
import type { Op, Slot } from './vocabulary.ts'

export type Value = string | number | boolean
export type Input = Value | Block
export interface Block {
  op: Op
  fast?: boolean
  args?: Input[]
  // Previous literal values behind connected reporters, for later detaching.
  defaults?: Record<number, Value>
  body?: Block[]
  otherwise?: Block[]
}
export interface Stack { x: number, y: number, blocks: Block[] }
export type Program = Stack[]

export function initial(slot: Slot): Value {
  if (typeof slot !== 'object') return slot
  return 'field' in slot ? slot.field : 'menu' in slot ? slot.initial : slot[0]
}

function check(condition: unknown): asserts condition {
  if (!condition) throw new Error('Invalid script')
}

function literal(slot: Slot, arg: unknown): Value {
  if (slot === false) check(arg === false)
  else if (typeof slot === 'number') check(typeof arg === 'number' && Number.isFinite(arg))
  else {
    check(typeof arg === 'string' && arg.length <= 1024)
    if (typeof slot === 'object' && 'menu' in slot) {
      if (slot.menu === 'direction') check(/^[+-][XYZ]$/.test(arg))
      if (slot.menu === 'material') check(/^(0|[1-9]\d{0,2})$/.test(arg) && Number(arg) <= 255)
    }
  }
  return arg
}

// Rebuild a known, bounded grammar before any imported content reaches the
// workspace. Even detached stacks and nested reporters must be safe to edit.
export function readProgram(raw: unknown): Program {
  let remaining = 3000
  function block(b: Block, depth: number): Block {
    check(depth < 48 && --remaining >= 0 && b && typeof b.op === 'string' && Object.hasOwn(vocabulary, b.op))
    const { op } = b
    const { slots } = vocabulary[op]
    check((!slots.length && b.args === undefined) || (Array.isArray(b.args) && b.args.length === slots.length))
    const out: Block = { op }
    if (b.fast !== undefined) {
      check(op === 'define' && typeof b.fast === 'boolean')
      if (b.fast) out.fast = true
    }
    if (slots.length) out.args = slots.map((slot, i) => {
      const arg = b.args![i]
      if (typeof slot === 'object' && !('menu' in slot)) {
        check(typeof arg === 'string' && arg.length <= 1024 && ('field' in slot || slot.includes(arg)))
      } else if (arg && typeof arg === 'object') {
        const expression = block(arg, depth + 1)
        check(isReporter(expression.op) && (slot !== false || vocabulary[expression.op].shape === 'boolean'))
        const previous = b.defaults?.[i]
        if (previous !== undefined) (out.defaults ??= {})[i] = literal(slot, previous)
        return expression
      }
      return literal(slot, arg)
    })
    if (hasBody(op)) out.body = sequence(b.body ?? [], depth + 1)
    if (op === 'ifElse') out.otherwise = sequence(b.otherwise ?? [], depth + 1)
    return out
  }
  function sequence(input: Block[], depth: number): Block[] {
    check(Array.isArray(input) && input.length <= 300)
    return input.map((item, i) => {
      const b = block(item, depth)
      const kind = vocabulary[b.op].shape
      check(kind !== 'hat' || (!i && !depth))
      check(!isReporter(b.op) || (!depth && input.length === 1))
      check(kind !== 'end' || i === input.length - 1)
      return b
    })
  }
  check(Array.isArray(raw) && raw.length <= 1000)
  return raw.map(({ x, y, blocks }) => {
    check(Number.isFinite(x) && Number.isFinite(y) && Math.abs(x) <= 1e6 && Math.abs(y) <= 1e6)
    const stack = sequence(blocks, 0)
    check(stack.length)
    return { x, y, blocks: stack }
  })
}
