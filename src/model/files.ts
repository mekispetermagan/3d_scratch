import type { Asset } from './assets.ts'
import { readProgram } from './script/program.ts'
import { axes, inside, validRotation, volume } from './geometry.ts'
import type { Vec, Axes } from './geometry.ts'
import {
  MAX_STAGE, MAX_BYTES, MAX_COSTUME, MAX_COSTUMES, MAX_SPRITES, MAX_BACKDROPS,
  VoxelBox, Project, fits, validSize,
} from './project.ts'
import type { Sprite, Costume, Backdrop } from './project.ts'

const magic = '3DSC3'
const headerLimit = 4 * 1024 * 1024
export const fileLimit = headerLimit + MAX_BYTES + 9

function check(condition: unknown): asserts condition {
  if (!condition) throw new Error('Invalid or incomplete 3D Scratch file.')
}
function name(v: unknown) {
  check(typeof v === 'string' && v.trim().length && v.length <= 48)
  return v
}
function vector(v: unknown): Vec {
  check(Array.isArray(v) && v.length === 3 && v.every(Number.isSafeInteger))
  return [v[0], v[1], v[2]]
}

// All four formats use a five-byte type/version, a length-prefixed UTF-8
// header and byte arrays in the order their metadata is written.
class Writer {
  private buffers: Uint8Array[] = []

  box(item: Backdrop) {
    this.buffers.push(item.box.data)
    return { name: name(item.name), size: item.box.size }
  }

  costume(c: Costume) {
    return { ...this.box(c), origin: c.origin }
  }

  sprite(s: Sprite) {
    return {
      name: name(s.name), position: s.position, basis: s.basis, active: s.active, visible: s.visible,
      scripts: s.scripts && readProgram(s.scripts), costumes: s.costumes.map(c => this.costume(c)),
    }
  }

  finish(version: string, meta: object) {
    const encoder = new TextEncoder()
    const header = encoder.encode(JSON.stringify(meta))
    const count = this.buffers.reduce((n, b) => n + b.length, 0)
    check(header.length <= headerLimit && count <= MAX_BYTES)
    const bytes = new Uint8Array(9 + header.length + count)
    bytes.set(encoder.encode(version))
    new DataView(bytes.buffer).setUint32(5, header.length, true)
    bytes.set(header, 9)
    let offset = 9 + header.length
    for (const data of this.buffers) { bytes.set(data, offset); offset += data.length }
    return bytes
  }
}

export function encode(p: Project) {
  const writer = new Writer()
  return writer.finish(magic, {
    name: name(p.name), size: p.stage.size, scripts: p.scripts && readProgram(p.scripts),
    activeBackdrop: p.activeBackdrop, backdrops: p.backdrops.map(b => writer.box(b)),
    sprites: p.sprites.map(s => writer.sprite(s)),
  })
}

export function encodeAsset(asset: Asset) {
  const writer = new Writer()
  switch (asset.kind) {
    case 'sprite': return writer.finish('3DSP1', writer.sprite(asset.value))
    case 'costume': return writer.finish('3DCO1', writer.costume(asset.value))
    case 'backdrop': return writer.finish('3DBG1', writer.box(asset.value))
  }
}

interface BoxHeader { name: unknown, size: unknown, origin?: unknown }
interface SpriteHeader {
  name: unknown, position: unknown, basis: unknown, active: number, visible: boolean,
  scripts?: unknown, costumes: BoxHeader[]
}

class Reader {
  readonly version: string
  readonly meta: unknown
  private buffer: ArrayBuffer
  private offset: number

  constructor(buffer: ArrayBuffer) {
    const decoder = new TextDecoder('utf-8', { fatal: true })
    check(buffer.byteLength >= 9 && buffer.byteLength <= fileLimit)
    this.buffer = buffer
    this.version = decoder.decode(new Uint8Array(buffer, 0, 5))
    const length = new DataView(buffer).getUint32(5, true)
    this.offset = 9 + length
    check(length <= headerLimit && this.offset <= buffer.byteLength && buffer.byteLength - this.offset <= MAX_BYTES)
    this.meta = JSON.parse(decoder.decode(new Uint8Array(buffer, 9, length)))
    check(this.meta && typeof this.meta === 'object')
  }

  box(dimensions: unknown, limit: number) {
    const size = vector(dimensions)
    check(validSize(size, limit))
    const count = volume(size)
    check(this.offset + count <= this.buffer.byteLength)
    const data = new Uint8Array(this.buffer, this.offset, count).slice()
    this.offset += count
    return new VoxelBox(size, data)
  }

  costume(c: BoxHeader): Costume {
    const box = this.box(c.size, MAX_COSTUME)
    const origin = vector(c.origin)
    check(inside(origin, box.size))
    return { name: name(c.name), origin, box }
  }

  sprite(s: SpriteHeader, size: Vec): Sprite {
    check(s && Array.isArray(s.costumes) && s.costumes.length > 0 && s.costumes.length <= MAX_COSTUMES)
    check(typeof s.visible === 'boolean' && Number.isInteger(s.active) && s.active >= 0 && s.active < s.costumes.length)
    const columns = s.basis
    check(Array.isArray(columns) && columns.length === 3)
    const basis = axes.map(i => vector(columns[i])) as Axes
    check(validRotation(basis))
    const sprite: Sprite = {
      name: name(s.name), position: vector(s.position), basis, active: s.active, visible: s.visible,
      costumes: s.costumes.map(c => this.costume(c)),
    }
    if (this.version !== '3DSC1' && s.scripts !== undefined) sprite.scripts = readProgram(s.scripts)
    check(fits(sprite, size))
    return sprite
  }

  finish() { check(this.offset === this.buffer.byteLength) }
}

export function decode(buffer: ArrayBuffer): Project {
  const reader = new Reader(buffer)
  check([magic, '3DSC2', '3DSC1'].includes(reader.version))
  const meta = reader.meta as {
    name: unknown, size: unknown, activeBackdrop: number, backdrops: BoxHeader[], scripts?: unknown, sprites: SpriteHeader[]
  }
  check(Array.isArray(meta.sprites) && meta.sprites.length <= MAX_SPRITES)
  const size = vector(meta.size)
  check(validSize(size, MAX_STAGE))
  let backdrops: Backdrop[]
  let active = 0
  if (reader.version === magic) {
    check(Array.isArray(meta.backdrops) && meta.backdrops.length && meta.backdrops.length <= MAX_BACKDROPS)
    active = meta.activeBackdrop
    check(Number.isInteger(active) && active >= 0 && active < meta.backdrops.length)
    backdrops = meta.backdrops.map(item => {
      const box = reader.box(item.size, MAX_STAGE)
      check(axes.every(i => box.size[i] === size[i]))
      return { name: name(item.name), box }
    })
    check(new Set(backdrops.map(b => b.name.trim().toLowerCase())).size === backdrops.length)
  } else {
    backdrops = [{ name: 'Backdrop 1', box: reader.box(size, MAX_STAGE) }]
  }
  const project = new Project(name(meta.name), backdrops, meta.sprites.map(s => reader.sprite(s, size)), active)
  if (reader.version !== '3DSC1' && meta.scripts !== undefined) project.scripts = readProgram(meta.scripts)
  reader.finish()
  return project
}

export function decodeAsset(buffer: ArrayBuffer): Asset {
  const reader = new Reader(buffer)
  let asset: Asset
  switch (reader.version) {
    case '3DSP1':
      asset = { kind: 'sprite', value: reader.sprite(reader.meta as SpriteHeader, [MAX_STAGE, MAX_STAGE, MAX_STAGE]) }
      break
    case '3DCO1':
      asset = { kind: 'costume', value: reader.costume(reader.meta as BoxHeader) }
      break
    case '3DBG1': {
      const meta = reader.meta as BoxHeader
      asset = { kind: 'backdrop', value: { name: name(meta.name), box: reader.box(meta.size, MAX_STAGE) } }
      break
    }
    default: throw new Error('Unknown asset type.')
  }
  reader.finish()
  return asset
}
