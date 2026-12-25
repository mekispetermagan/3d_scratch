import { readProgram } from './script/program.ts'
import { axes, inside, validRotation, volume } from './geometry.ts'
import type { Vec, Axes } from './geometry.ts'
import { MAX_STAGE, MAX_BYTES, MAX_COSTUME, MAX_COSTUMES, MAX_SPRITES, VoxelBox, fits, validSize } from './project.ts'
import type { Project } from './project.ts'

const magic = '3DSC2'
const headerLimit = 4 * 1024 * 1024
export const fileLimit = headerLimit + MAX_BYTES + 9

// Versioned UTF-8 header, then raw stage and costume bytes in display order.
export function encode(p: Project) {
  const buffers: Uint8Array[] = [p.stage.data]
  const meta = {
    name: p.name, scripts: p.scripts && readProgram(p.scripts), size: p.stage.size,
    sprites: p.sprites.map(s => ({
      ...s, scripts: s.scripts && readProgram(s.scripts), costumes: s.costumes.map(c => {
        buffers.push(c.box.data)
        return { name: c.name, origin: c.origin, size: c.box.size }
      })
    })),
  }
  const encoder = new TextEncoder()
  const header = encoder.encode(JSON.stringify(meta))
  check(header.length <= headerLimit)
  const bytes = new Uint8Array(9 + header.length + buffers.reduce((n, b) => n + b.length, 0))
  bytes.set(encoder.encode(magic))
  new DataView(bytes.buffer).setUint32(5, header.length, true)
  bytes.set(header, 9)
  let offset = 9 + header.length
  for (const data of buffers) { bytes.set(data, offset); offset += data.length }
  return bytes
}

function check(condition: unknown): asserts condition {
  if (!condition) throw new Error('Invalid or incomplete 3D Scratch project.')
}
function name(v: unknown) {
  check(typeof v === 'string' && v.trim().length && v.length <= 48)
  return v
}
function vector(v: unknown): Vec {
  check(Array.isArray(v) && v.length === 3 && v.every(Number.isSafeInteger))
  return [v[0], v[1], v[2]]
}

export function decode(buffer: ArrayBuffer): Project {
  const decoder = new TextDecoder()
  check(buffer.byteLength >= 9 && buffer.byteLength <= fileLimit)
  const version = decoder.decode(new Uint8Array(buffer, 0, 5))
  check(version === magic || version === '3DSC1')
  const length = new DataView(buffer).getUint32(5, true)
  let offset = 9 + length
  check(length <= headerLimit && offset <= buffer.byteLength)
  const meta = JSON.parse(decoder.decode(new Uint8Array(buffer, 9, length)))
  function box(dimensions: unknown, limit: number) {
    const size = vector(dimensions)
    check(validSize(size, limit))
    const count = volume(size)
    check(offset + count <= buffer.byteLength && offset + count - 9 - length <= MAX_BYTES)
    const data = new Uint8Array(buffer, offset, count).slice()
    offset += count
    return new VoxelBox(size, data)
  }
  check(meta && Array.isArray(meta.sprites) && meta.sprites.length <= MAX_SPRITES)
  const stage = box(meta.size, MAX_STAGE)
  const project: Project = { name: name(meta.name), stage, sprites: [] }
  if (version === magic && meta.scripts !== undefined) project.scripts = readProgram(meta.scripts)
  for (const s of meta.sprites) {
    check(s && Array.isArray(s.costumes) && s.costumes.length > 0 && s.costumes.length <= MAX_COSTUMES)
    check(typeof s.visible === 'boolean' && Number.isInteger(s.active) && s.active >= 0 && s.active < s.costumes.length)
    check(Array.isArray(s.basis) && s.basis.length === 3)
    const basis = axes.map(i => vector(s.basis[i])) as Axes
    check(validRotation(basis))
    const costumes = []
    for (const c of s.costumes) {
      check(c)
      const b = box(c.size, MAX_COSTUME)
      const origin = vector(c.origin)
      check(inside(origin, b.size))
      costumes.push({ name: name(c.name), origin, box: b })
    }
    const sprite: Project['sprites'][number] = { name: name(s.name), position: vector(s.position), basis, costumes, active: s.active, visible: s.visible }
    if (version === magic && s.scripts !== undefined) sprite.scripts = readProgram(s.scripts)
    check(fits(sprite, stage.size))
    project.sprites.push(sprite)
  }
  check(offset === buffer.byteLength)
  return project
}
