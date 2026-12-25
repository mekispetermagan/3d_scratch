import { palette } from '../model/palette.ts'
import type { VoxelBox } from '../model/project.ts'

const cache = new WeakMap<VoxelBox, { revision: number, url: string }>()

// Small orthographic previews only need the three front-most faces per cell.
export function thumbnail(box: VoxelBox) {
  const saved = cache.get(box)
  if (saved?.revision === box.revision) return saved.url
  const b = box.occupied()
  if (!b) return ''
  const c = document.createElement('canvas')
  c.width = c.height = 112
  const g = c.getContext('2d')!
  const [l, h, k] = b.min
  const [r, t, f] = b.max
  const scale = 106 / Math.max((r - l + 1) * .86 + (f - k + 1) * .5, (t - h + 1) * .9 + (r - l + 1) * .24 + (f - k + 1) * .41)
  g.translate(56, 56)
  g.scale(scale, scale)
  g.lineWidth = .65 / scale
  const dx = (r + l + 1) / 2, dy = (t + h + 1) / 2, dz = (k + f + 1) / 2
  function vertex(x: number, y: number, z: number) {
    g.lineTo((x - dx) * .86 + (z - dz) * .5, (x - dx) * .24 - (z - dz) * .41 - (y - dy) * .9)
  }
  function face(id: number, shade: number) {
    const n = parseInt(palette[id].color.slice(1), 16)
    const rgb = [16, 8, 0].map(bit => Math.round((n >> bit & 255) * shade))
    g.fillStyle = g.strokeStyle = 'rgb(' + rgb.join() + ')'
    g.closePath()
    g.fill()
    g.stroke()
  }
  for (let z = f; z >= k; z--) for (let x = l; x <= r; x++) for (let y = h; y <= t; y++) {
    const id = box.get(x, y, z)
    if (!id) continue
    if (!box.get(x, y, z - 1)) {
      g.beginPath()
      vertex(x, y, z); vertex(x + 1, y, z); vertex(x + 1, y + 1, z); vertex(x, y + 1, z)
      face(id, .94)
    }
    if (!box.get(x + 1, y, z)) {
      g.beginPath()
      vertex(x + 1, y, z); vertex(x + 1, y, z + 1); vertex(x + 1, y + 1, z + 1); vertex(x + 1, y + 1, z)
      face(id, .69)
    }
    if (!box.get(x, y + 1, z)) {
      g.beginPath()
      vertex(x, y + 1, z); vertex(x + 1, y + 1, z); vertex(x + 1, y + 1, z + 1); vertex(x, y + 1, z + 1)
      face(id, 1.08)
    }
  }
  const url = c.toDataURL()
  cache.set(box, { revision: box.revision, url })
  return url
}
