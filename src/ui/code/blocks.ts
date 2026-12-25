import { swatch } from '../../view/tiles.ts'
import * as Scratch from 'scratch-blocks'
import { palette } from '../../model/palette.ts'
import { directions, vocabulary } from '../../model/script/vocabulary.ts'
import type { Op, Slot } from '../../model/script/vocabulary.ts'

const styles: Record<string, [string, string, string, string]> = {
  Motion: ['motion', '#4C97FF', '#4280D7', '#3373CC'],
  Looks: ['looks', '#9966FF', '#855CD6', '#774DCB'],
  Events: ['event', '#FFBF00', '#E6AC00', '#CC9900'],
  Control: ['control', '#FFAB19', '#EC9C13', '#CF8B17'],
  Sensing: ['sensing', '#43B9D9', '#39A8CA', '#298CAE'],
  Operators: ['operators', '#54BC52', '#43AA40', '#389438'],
  Variables: ['data', '#FF8C1A', '#FF8000', '#DB6E00'],
  Lists: ['data_lists', '#FF661A', '#E64D00', '#C64700'],
  Voxels: ['pen', '#0AB491', '#0DA481', '#0A866F'],
  'My Blocks': ['more', '#FF6680', '#FF4D6A', '#E64D65'],
}
export const colour = (category: string) => styles[category][1]
const blockStyles = Object.fromEntries(Object.values(styles).map(([key, colourPrimary, colourSecondary, colourTertiary]) =>
  [key, { colourPrimary, colourSecondary, colourTertiary }]))
blockStyles.textField = { colourPrimary: '#FFFFFF', colourSecondary: '#FFFFFF', colourTertiary: '#FFFFFF' }
for (const key of ['pen', 'motion', 'control', 'sensing', 'looks']) {
  blockStyles[key + '_selected'] = { ...blockStyles[key], colourPrimary: blockStyles[key].colourTertiary }
}
export const theme = new Scratch.Theme('default', blockStyles)

// Reuse native Scratch definitions, including C-shaped blocks, wherever the
// input structure matches. Only the adapter needs to know Scratch input IDs.
const native: Partial<Record<Op, string[]>> = {
  flag: ['event_whenflagclicked'], click: ['event_whenthisspriteclicked'],
  cloned: ['control_start_as_clone'], deleteClone: ['control_delete_this_clone'],
  next: ['looks_nextcostume'], show: ['looks_show'], hide: ['looks_hide'],
  wait: ['control_wait', 'DURATION'], repeat: ['control_repeat', 'TIMES'],
  if: ['control_if', 'CONDITION'], ifElse: ['control_if_else', 'CONDITION'],
  forever: ['control_forever'], until: ['control_repeat_until', 'CONDITION'],
  waitUntil: ['control_wait_until', 'CONDITION'],
  add: ['operator_add', 'NUM1', 'NUM2'], sub: ['operator_subtract', 'NUM1', 'NUM2'],
  mul: ['operator_multiply', 'NUM1', 'NUM2'], div: ['operator_divide', 'NUM1', 'NUM2'],
  random: ['operator_random', 'FROM', 'TO'], mod: ['operator_mod', 'NUM1', 'NUM2'],
  gt: ['operator_gt', 'OPERAND1', 'OPERAND2'], lt: ['operator_lt', 'OPERAND1', 'OPERAND2'],
  eq: ['operator_equals', 'OPERAND1', 'OPERAND2'], not: ['operator_not', 'OPERAND'],
  and: ['operator_and', 'OPERAND1', 'OPERAND2'], or: ['operator_or', 'OPERAND1', 'OPERAND2'],
  join: ['operator_join', 'STRING1', 'STRING2'], length: ['operator_length', 'STRING'],
  contains: ['operator_contains', 'STRING1', 'STRING2'], letter: ['operator_letter_of', 'LETTER', 'STRING'],
  round: ['operator_round', 'NUM'],
}

export const operations = Object.keys(vocabulary) as Op[]
export const typeOf = (op: Op, sprite: boolean) => op === 'click' && !sprite
  ? 'event_whenstageclicked' : native[op]?.[0] ?? 'voxel_' + op
export const inputName = (op: Op, i: number) => native[op]?.[i + 1] ?? 'ARG' + i
export const fromType = new Map(operations.map(op => [typeOf(op, true), op]))
fromType.set('event_whenstageclicked', 'click')

export function inline(slot: Slot) {
  return typeof slot === 'object' && !('menu' in slot)
}

const options = (values: readonly string[]) => values.map(v => [v, v])
function argument(slot: Slot, i: number) {
  const name = 'ARG' + i
  if (typeof slot === 'object') {
    if ('field' in slot) return { type: 'field_input', name, text: slot.field }
    if (!('menu' in slot)) return { type: 'field_dropdown', name, options: options(slot) }
  }
  return { type: 'input_value', name, check: slot === false ? 'Boolean' : null }
}

function register(type: string, label: string, args: object[], category: string, shape: string) {
  Scratch.Blocks[type] = {
    init(this: Scratch.Block) {
      const extensions = ['colours_' + styles[category][0], shape]
      if (type === 'voxel_define') {
        this.jsonInit({ message0: label + ' %2', args0: [...args, { type: 'input_end_row' }], extensions,
          message1: '%1 run without frame advancement',
          args1: [{ type: 'field_checkbox', name: 'FAST', checked: false }] })
      } else if (type === 'voxel_fill') {
        this.jsonInit({ message0: 'fill box from x %1 y %2 z %3 %4', args0: [...args.slice(0, 3), { type: 'input_end_row' }], extensions,
          message1: 'to x %1 y %2 z %3 %4', args1: [...args.slice(3, 6), { type: 'input_end_row' }],
          message2: 'with %1', args2: args.slice(6) })
      } else this.jsonInit({ message0: label, args0: args, extensions })
    },
  }
}

Scratch.ScratchMsgs.setLocale('en')
for (const op of operations) {
  if (native[op] || op === 'onBackdrop') continue
  const { label, category, slots, shape } = vocabulary[op]
  const extension = { hat: 'shape_hat',
    command: 'shape_statement', end: 'shape_end', string: 'output_string', number: 'output_number', boolean: 'output_boolean' }
  register(typeOf(op, true), label, slots.map(argument), category, extension[shape])
}
register('direction_menu', '%1', [{ type: 'field_dropdown', name: 'VALUE', options: options(directions) }], 'Motion', 'output_string')
register('material_menu', '%1', [{ type: 'field_dropdown', name: 'VALUE',
  options: () => palette.map((p, i) => {
    const entry = document.createElement('span')
    entry.className = 'voxel-swatch'
    entry.title = entry.textContent = p.name + ' · ' + i
    entry.style.setProperty('--swatch', swatch(i))
    return [entry, String(i)]
  }) }], 'Voxels', 'output_number')

type References = Record<'backdrop' | 'source' | 'target', Set<string>>

export function registerMenus(names: () => string[], sprite: () => boolean, backdrops: () => string[], links: () => References) {
  function choices(key: keyof References, available: string[]) {
    const values = new Set(available)
    const result = options([...values])
    for (const ref of links()[key]) {
      if (!values.has(ref)) {
        const exists = available.some(n => n.trim().toLowerCase() === ref.trim().toLowerCase())
        result.push([exists ? ref : ref + ' (missing)', ref])
      }
    }
    return result
  }
  const backdropMenu = { type: 'field_dropdown', options: () => choices('backdrop', backdrops()) }
  register('backdrop_menu', '%1', [{ ...backdropMenu, name: 'VALUE' }], 'Looks', 'output_string')
  register(typeOf('onBackdrop', false), vocabulary.onBackdrop.label,
    [{ ...backdropMenu, name: inputName('onBackdrop', 0) }], 'Events', 'shape_hat')
  function menu(key: 'source' | 'target', category: string, prefix: () => string[]) {
    register(key + '_menu', '%1', [{ type: 'field_dropdown', name: 'VALUE',
      options: () => choices(key, [...prefix(), ...names()]) }], category, 'output_string')
  }
  menu('source', 'Control', () => sprite() || !names().length ? ['myself'] : [])
  menu('target', 'Sensing', () => ['any sprite'])
}
