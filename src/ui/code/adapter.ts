import type * as Scratch from 'scratch-blocks'
import type { Block, Program, Value } from '../../model/script/program.ts'
import { initial, readProgram } from '../../model/script/program.ts'
import type { Op, Slot } from '../../model/script/vocabulary.ts'
import { hasBody, vocabulary } from '../../model/script/vocabulary.ts'
import { colour, fromType, inline, inputName, operations, typeOf } from './blocks.ts'

type State = Scratch.serialization.blocks.State

function shadow(slot: Slot, value: Value): State | undefined {
  if (slot === false) return
  if (typeof slot === 'object' && 'menu' in slot) return {
    type: slot.menu + '_menu', fields: { VALUE: String(value) },
  }
  if (typeof slot === 'number') return { type: 'math_number', fields: { NUM: value } }
  return { type: 'text', fields: { TEXT: value } }
}

function state(b: Block, sprite: boolean) {
  const result: State = { type: typeOf(b.op, sprite) }
  const inputs = result.inputs = {} as NonNullable<State['inputs']>
  const fields = result.fields = {} as NonNullable<State['fields']>
  if (b.op === 'define') fields.FAST = !!b.fast
  vocabulary[b.op].slots.forEach((slot, i) => {
    const key = inputName(b.op, i)
    const value = b.args?.[i] ?? initial(slot)
    if (inline(slot)) fields[key] = value
    else if (typeof value === 'object') inputs[key] = { shadow: shadow(slot, b.defaults?.[i] ?? initial(slot)), block: state(value, sprite) }
    else if (slot !== false) inputs[key] = { shadow: shadow(slot, value) }
  })
  if (b.body?.length) inputs.SUBSTACK = { block: chain(b.body, sprite) }
  if (b.otherwise?.length) inputs.SUBSTACK2 = { block: chain(b.otherwise, sprite) }
  return result
}

function chain(blocks: Block[], sprite: boolean): State {
  let top: State | undefined
  for (let i = blocks.length - 1; i >= 0; i--) {
    const next = state(blocks[i], sprite)
    if (top) next.next = { block: top }
    top = next
  }
  return top!
}

// Blockly rejects a value absent from a dropdown and silently selects the
// first option. Retain external names when assets travel between projects.
export function menuReferences(program: Program = []) {
  const links = { backdrop: new Set<string>(), source: new Set<string>(), target: new Set<string>() }
  const menus: Partial<Record<Op, keyof typeof links>> = {
    backdrop: 'backdrop', onBackdrop: 'backdrop', clone: 'source', touching: 'target',
  }
  function visit(block: Block) {
    const key = menus[block.op]
    if (key) {
      const arg = block.args?.[0]
      const name = typeof arg === 'string' ? arg : block.defaults?.[0]
      if (typeof name === 'string') links[key].add(name)
    }
    for (const arg of block.args ?? []) if (typeof arg === 'object') visit(arg)
    block.body?.forEach(visit)
    block.otherwise?.forEach(visit)
  }
  for (const stack of program) stack.blocks.forEach(visit)
  return links
}

export function toolbox(sprite: boolean, firstSprite: string | undefined, firstBackdrop: string) {
  const categories = new Map<string, Scratch.utils.toolbox.BlockInfo[]>()
  for (const op of operations) {
    const definition = vocabulary[op]
    if (definition.sprite && !sprite) continue
    const category = definition.category
    if (!categories.has(category)) categories.set(category, [])
    const block: Block = { op }
    if (op === 'backdrop' || op === 'onBackdrop') block.args = [firstBackdrop]
    if (op === 'clone' && !sprite) {
      if (!firstSprite) continue
      block.args = [firstSprite]
    }
    categories.get(category)!.push({ kind: 'block', ...state(block, sprite) })
  }
  return { kind: 'categoryToolbox', contents: [...categories].map(([name, contents]) =>
    ({ kind: 'category', name, colour: colour(name), contents })) }
}

export function workspaceState(program: Program, sprite: boolean) {
  return { blocks: { languageVersion: 0, blocks: program.map(({ x, y, blocks }) =>
    ({ x, y, ...chain(blocks, sprite) })) } }
}

function read(b: Scratch.Block): Block {
  const op = fromType.get(b.type)
  if (!op) throw new Error('Unsupported block ' + b.type)
  const result: Block = { op }
  if (op === 'define' && b.getFieldValue('FAST') === 'TRUE') result.fast = true
  const slots = vocabulary[op].slots
  if (slots.length) result.args = slots.map((slot, i) => {
    const key = inputName(op, i)
    if (inline(slot)) return String(b.getFieldValue(key))
    const input = b.getInputTargetBlock(key)
    if (!input) return initial(slot)
    if (!input.isShadow()) {
      const fields = b.getInput(key)?.connection?.getShadowState()?.fields
      const old = fields?.NUM ?? fields?.TEXT ?? fields?.VALUE
      if (old !== undefined && slot !== false && old !== initial(slot)) {
        const previous = typeof slot === 'number' ? Number(old) : String(old)
        if (previous !== initial(slot)) (result.defaults ??= {})[i] = previous
      }
      return read(input)
    }
    if (typeof slot === 'number') return Number(input.getFieldValue('NUM')) || 0
    return String(input.getFieldValue(typeof slot === 'string' ? 'TEXT' : 'VALUE'))
  })
  if (hasBody(op)) result.body = sequence(b.getInputTargetBlock('SUBSTACK'))
  if (op === 'ifElse') result.otherwise = sequence(b.getInputTargetBlock('SUBSTACK2'))
  return result
}

function sequence(block: Scratch.Block | null) {
  const blocks = []
  for (let b = block; b; b = b.getNextBlock()) blocks.push(read(b))
  return blocks
}

export function capture(ws: Scratch.WorkspaceSvg) {
  return readProgram(ws.getTopBlocks(true).filter(b => !b.isInsertionMarker()).map(b => {
    const { x, y } = b.getRelativeToSurfaceXY()
    return { x: Math.round(x), y: Math.round(y), blocks: sequence(b) }
  }))
}

export function clickedStack(block: Scratch.Block) {
  const blocks = block.outputConnection ? [read(block)] : sequence(block.getRootBlock())
  return readProgram([{ x: 0, y: 0, blocks }])[0]
}
