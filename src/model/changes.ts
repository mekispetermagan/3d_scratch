import { same } from './geometry.ts'
import type { Project, Sprite, VoxelBox } from './project.ts'

function pose({ position, basis, active, visible }: Sprite) {
  return { position, basis, active, visible }
}

function differences(a: VoxelBox, b: VoxelBox) {
  let count = 0
  for (let i = 0; i < a.data.length; i++) if (a.data[i] !== b.data[i]) count++
  const indices = new Uint32Array(count)
  const before = new Uint8Array(count)
  const after = new Uint8Array(count)
  for (let i = 0, n = 0; i < a.data.length; i++) {
    if (a.data[i] === b.data[i]) continue
    indices[n] = i
    before[n] = a.data[i]
    after[n++] = b.data[i]
  }
  return { indices, before, after }
}

// A script can change stage cells and sprite poses, never the scene structure.
// Capture all differences as one reversible command.
export function previewChanges(project: Project, preview: Project) {
  const stage = project.stage
  const { indices, before, after } = differences(stage, preview.stage)
  const changes = project.sprites.flatMap((s, i) => {
    const a = pose(s), b = pose(preview.sprites[i])
    if (a.active === b.active && a.visible === b.visible && same(a.position, b.position) &&
      a.basis.every((axis, j) => same(axis, b.basis[j]))) return []
    return [{ s, a, b }]
  })
  if (!indices.length && !changes.length) return null
  return {
    bytes: indices.byteLength + before.byteLength + after.byteLength,
    apply(forward: boolean) {
      stage.applyDelta(indices, forward ? after : before)
      for (const { s, a, b } of changes) Object.assign(s, forward ? b : a)
    },
  }
}
