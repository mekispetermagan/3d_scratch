export interface Material { name: string, color: string, pattern?: string }

// One shared palette per file format version. Indices 1–15 are original tiles.
export const palette: Material[] = [
  { name: 'Air', color: '#000000' },
  { name: 'Grass', color: '#8bc94e', pattern: 'grass' },
  { name: 'Soil', color: '#955d3f', pattern: 'grain' },
  { name: 'Granite', color: '#9097a9', pattern: 'stone' },
  { name: 'Oak', color: '#98603b', pattern: 'bark' },
  { name: 'Pine', color: '#238661', pattern: 'leaf' },
  { name: 'Water', color: '#27b9df', pattern: 'wave' },
  { name: 'Sand', color: '#ffda91', pattern: 'grain' },
  { name: 'Brick', color: '#c55b43', pattern: 'brick' },
  { name: 'Pine boards', color: '#d29051', pattern: 'boards' },
  { name: 'Snow', color: '#eef9ff', pattern: 'grain' },
  { name: 'Red tile', color: '#eb5034', pattern: 'tile' },
  { name: 'Slate', color: '#515569', pattern: 'stone' },
  { name: 'Shrub', color: '#56b94b', pattern: 'leaf' },
  { name: 'Limestone', color: '#e4c08e', pattern: 'brick' },
  { name: 'Birch', color: '#e7dfc8', pattern: 'birch' },
  ...[
    ['Marshmallow', 'fff9e6'], ['Ink', '212134'], ['Russet', 'a33c23'], ['Tangerine', 'ff792e'],
    ['Lemon', 'ffd43a'], ['Honey', 'ffa121'], ['Blush', 'fa8798'], ['Scarlet', 'ef3645'],
    ['Sky', '80dfff'], ['Milk', 'ffffff'], ['Walnut', '673328'], ['Dark oak', '48272b'],
    ['Fern', '368646'], ['Pistachio', 'ace753'], ['Spruce', '0d6150'], ['Mint', '38d9ae'],
    ['Clay', 'ce5336'], ['Sunlight', 'fff084'], ['Grape', '9159da'], ['Lagoon', '1389c4'],
    ['Cove', '147ba1'], ['Dew', '94f3f5'], ['Peach', 'ffc794'], ['Pollen', 'ffb647'],
    ['Stone', '79788a'], ['Smoke', 'f3f8fa'], ['Black', '08091b'], ['Lilac', 'd1a2fc'],
    ['Chestnut', 'bc7440'], ['Cyan', '45cbd0'], ['Bark', '764830'], ['Shadow', '484059'],
  ].map(([name, hex]) => ({ name, color: '#' + hex })),
]

const hex = (n: number) => Math.round(n).toString(16).padStart(2, '0')
for (let i = 0; i < 16; i++) {
  const c = hex((15 - i) * 17)
  palette.push({ name: 'Grey ' + (i + 1), color: '#' + c + c + c })
}
for (const lightness of [.91, .79, .69, .58, .47, .38, .28, .18]) {
  for (let i = 0; i < 24; i++) {
    const color = [0, 8, 4].map(n => {
      const k = (n + i / 2) % 12
      const a = .84 * Math.min(lightness, 1 - lightness)
      return hex(255 * (lightness - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))))
    }).join('')
    palette.push({ name: '#' + color.toUpperCase(), color: '#' + color })
  }
}
export const defaultSlots = [1, 2, 3, 4, 5, 6, 7, 8, 9]
