import { VoxelBox } from './project.ts'
import type { Backdrop, Costume, Sprite } from './project.ts'
import type { Program } from './script/program.ts'

export type Asset =
  | { kind: 'sprite', value: Sprite }
  | { kind: 'costume', value: Costume }
  | { kind: 'backdrop', value: Backdrop }

export function uniqueName(items: { name: string }[], desired: string) {
  const names = new Set(items.map(item => item.name.trim().toLowerCase()))
  const base = desired.trim().slice(0, 48)
  let result = base
  for (let i = 2; names.has(result.toLowerCase()); i++) {
    const suffix = ' ' + i
    result = base.slice(0, 48 - suffix.length) + suffix
  }
  return result
}

export function copyCostume(c: Costume, name = c.name): Costume {
  return { name, origin: [...c.origin], box: new VoxelBox(c.box.size, c.box.data.slice()) }
}

export function copySprite(s: Sprite): Sprite {
  return {
    ...s, position: [...s.position], basis: structuredClone(s.basis),
    costumes: s.costumes.map(c => copyCostume(c)), scripts: structuredClone(s.scripts),
  }
}

// Only static backdrop menus identify a particular backdrop. A computed
// argument or a string in a variable must keep its original meaning.
export function renameBackdrop(program: Program, old: string, replacement: string) {
  const matches = (v: unknown) => typeof v === 'string' && v.trim().toLowerCase() === old.trim().toLowerCase()
  let changed = false
  const result = structuredClone(program)
  function visit(blocks: Program[number]['blocks']) {
    for (const b of blocks) {
      if (b.op === 'backdrop' || b.op === 'onBackdrop') {
        if (b.args && matches(b.args[0])) { b.args[0] = replacement; changed = true }
        if (b.defaults && matches(b.defaults[0])) { b.defaults[0] = replacement; changed = true }
      }
      if (b.body) visit(b.body)
      if (b.otherwise) visit(b.otherwise)
    }
  }
  for (const stack of result) visit(stack.blocks)
  return changed ? result : program
}
