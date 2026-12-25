import { same } from './geometry.ts'
import type { Project, Sprite, VoxelBox } from './project.ts'

function pose({ position, basis, active, visible }: Sprite) {
  return { position, basis, active, visible }
}

function differences(a: VoxelBox, b: VoxelBox) {
  let count = 0
  for (let i = 0; i < a.data.length; i++) if (a.data[i] !== b.data[i]) count++
  if (!count) return null
  // A bulk fill can touch millions of cells. Store dense changes as two
  // byte arrays instead of spending six bytes for each changed cell.
  if (count * 6 >= a.data.length * 2) {
    const before = a.data.slice(), after = b.data.slice()
    return {
      bytes: before.byteLength + after.byteLength,
      apply: (forward: boolean) => a.replaceData(forward ? after : before),
    }
  }
  const indices = new Uint32Array(count)
  const before = new Uint8Array(count)
  const after = new Uint8Array(count)
  for (let i = 0, n = 0; i < a.data.length; i++) {
    if (a.data[i] === b.data[i]) continue
    indices[n] = i
    before[n] = a.data[i]
    after[n++] = b.data[i]
  }
  return {
    bytes: indices.byteLength + before.byteLength + after.byteLength,
    apply: (forward: boolean) => a.applyDelta(indices, forward ? after : before),
  }
}

// A preview never changes project structure. Keep edits from every visited
// backdrop, the final selection and original sprite poses as a single command.
export function previewChanges(project: Project, preview: Project) {
  const start = project.activeBackdrop, end = preview.activeBackdrop
  const terrain = project.backdrops.map(({ box }, i) => differences(box, preview.backdrops[i].box))
    .filter(change => change !== null)
  const changes = project.sprites.flatMap((s, i) => {
    const a = pose(s), b = pose(preview.sprites[i])
    if (a.active === b.active && a.visible === b.visible && same(a.position, b.position) &&
      a.basis.every((axis, j) => same(axis, b.basis[j]))) return []
    return [{ s, a, b }]
  })
  if (!terrain.length && !changes.length && start === end) return null
  return {
    bytes: terrain.reduce((n, change) => n + change.bytes, 0),
    apply(forward: boolean) {
      project.activeBackdrop = forward ? end : start
      for (const change of terrain) change.apply(forward)
      for (const { s, a, b } of changes) Object.assign(s, forward ? b : a)
    },
  }
}
