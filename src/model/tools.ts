import { add, inside } from './geometry.ts'
import type { Vec } from './geometry.ts'
import { cast, hitSprite } from './picking.ts'
import type { Hit } from './picking.ts'
import type { Sprite, VoxelBox } from './project.ts'

export type Tool = 'build' | 'paint' | 'pick' | 'pan' | 'origin'
export type Gesture = 'primary' | 'secondary' | 'sample'

type Target =
  | { kind: 'sprite', sprite: Sprite, material: number }
  | { kind: 'terrain', hit: Hit }
  | { kind: 'sky' }

type Intent =
  | { kind: 'select', sprite: Sprite }
  | { kind: 'pick', material: number }
  | { kind: 'origin', cell: Vec }
  | { kind: 'edit', cell: Vec, material: number }
  | { kind: 'miss' | 'inside' | 'onSprite' | 'none' }

export function aim(box: VoxelBox, sprites: Sprite[], eye: Vec, ray: Vec, hidden?: Sprite): Target {
  const block = cast(box, eye, ray, true)
  let nearest = block?.distance ?? Infinity
  let target: Target = block ? { kind: 'terrain', hit: block } : { kind: 'sky' }
  for (const sprite of sprites) {
    if (!sprite.visible || sprite === hidden) continue
    const hit = hitSprite(sprite, eye, ray)
    if (hit && hit.distance <= nearest) {
      nearest = hit.distance
      target = { kind: 'sprite', sprite, material: hit.id }
    }
  }
  return target
}

export function intent(target: Target, tool: Tool, gesture: Gesture, material: number): Intent {
  if (tool === 'pan' && gesture === 'primary') return { kind: 'none' }
  if (target.kind === 'sky') return { kind: 'miss' }
  if (gesture === 'sample' || (gesture === 'primary' && tool === 'pick')) {
    const id = target.kind === 'sprite' ? target.material : target.hit.id
    return id ? { kind: 'pick', material: id } : { kind: 'none' }
  }
  if (target.kind === 'sprite') {
    return gesture === 'primary' ? { kind: 'select', sprite: target.sprite } : { kind: 'onSprite' }
  }
  const { cell, id, normal } = target.hit
  if (gesture === 'secondary') {
    if (id && !normal.some(Boolean)) return { kind: 'inside' }
    return { kind: 'edit', cell: id ? add(cell, normal) : cell, material }
  }
  if (tool === 'origin') return { kind: 'origin', cell }
  if (tool === 'paint') return { kind: 'edit', cell, material }
  return id ? { kind: 'edit', cell, material: 0 } : { kind: 'none' }
}

export function spawnPoint(box: VoxelBox, eye: Vec, forward: Vec): Vec {
  const hit = cast(box, eye, forward, true)
  if (hit && hit.id) {
    const adjacent = add(hit.cell, hit.normal)
    if (inside(adjacent, box.size)) return adjacent
  }
  if (hit) return hit.cell
  return [Math.floor(box.size[0] / 2), 0, Math.floor(box.size[2] / 2)]
}
