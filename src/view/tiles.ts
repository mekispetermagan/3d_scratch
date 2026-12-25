import { palette } from '../model/palette.ts'

const tiles = new Map<number, string>()

// Small seamless pixel tiles are shared by the world, costumes and UI.
export function tile(id: number) {
  if (tiles.has(id)) return tiles.get(id)!
  const { color, pattern } = palette[id === -1 ? 2 : id]
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 16
  const c = canvas.getContext('2d')!
  let seed = 126 + id
  const random = () => (seed = Math.imul(1664525, seed) + 1013904223 >>> 0) / 4294967296
  const rect = (col: string, x: number, y: number, w = 1, h = 1) => {
    c.fillStyle = col
    c.fillRect(x, y, w, h)
  }
  rect(color, 0, 0, 16, 16)
  if (id === -1) {
    for (let i = 0; i < 16; i++) rect(palette[1].color, i, 0, 1, 3 + Math.floor(random() * 4))
  }
  if (pattern === 'brick' || pattern === 'tile' || pattern === 'boards') {
    for (let y = 0; y < 16; y += 4) {
      rect(pattern === 'brick' ? '#ffebc888' : '#37131565', 0, y, 16, 1)
      rect('#fff4ce38', 0, y + 1, 16, 1)
      for (let x = y % 8; x < 16; x += pattern === 'boards' ? 16 : 8) rect('#3f0e1159', x, y + 1, 1, 3)
    }
  }
  const lines = pattern === 'wave' || pattern === 'boards'
  for (let n = 0; n < (lines ? 16 : pattern === 'leaf' ? 84 : 49); n++) {
    const x = Math.floor(random() * 16), y = Math.floor(random() * 16)
    const col = random() > .5 ? '#fffbd524' : '#281b3524'
    const w = lines ? 4 : pattern === 'stone' ? 3 : 1 + Math.floor(random() * 2)
    const h = pattern === 'bark' ? 6 : pattern === 'leaf' || pattern === 'stone' ? 2 : 1
    rect(col, x, y, w, h)
    if (x + w > 16) rect(col, x - 16, y, w, h)
    if (y + h > 16) rect(col, x, y - 16, w, h)
  }
  if (pattern === 'birch') for (let i = 0; i < 6; i++) rect('#64595b', Math.floor(random() * 14), i * 3, 3, 1)
  const url = canvas.toDataURL()
  tiles.set(id, url)
  return url
}

export function swatch(id: number) {
  return palette[id].pattern ? 'url(' + tile(id) + ')' : palette[id].color
}
