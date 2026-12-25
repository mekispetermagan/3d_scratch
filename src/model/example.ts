import { foxScripts, beeScripts, islandScripts } from './script/island.ts'
import { makeCostume, makeSprite, newProject } from './project.ts'
import type { Project, VoxelBox } from './project.ts'
import type { Vec } from './geometry.ts'

function cuboid(box: VoxelBox, [x, y, z]: Vec, [w, h, d]: Vec, id: number) {
  for (let i = 0; i < w; i++) for (let j = 0; j < h; j++) for (let k = 0; k < d; k++)
    box.set([x + i, y + j, z + k], id)
}

function fox(sitting: boolean) {
  const c = makeCostume(sitting ? 'Sit' : 'Stand', [13, 12, 14])
  c.origin = [6, 0, 5]
  const fill = (p: Vec, size: Vec, id: number) => cuboid(c.box, p, size, id)
  const h = sitting ? 0 : 1
  for (const x of [4, 7]) for (const z of [3, 7]) fill([x, 0, z], [2, 2, 2], 27)
  fill([4, h + 1, 3], [5, 4, 6], 19)
  fill([5, h + 1, 3], [3, 4, 1], 16)
  fill([3, h + 4, 1], [7, 4, 5], 19)
  fill([3, h + 4, 1], [7, 1, 2], 16)
  for (const x of [3, 8]) {
    fill([x, h + 5, 1], [2, 1, 1], 16)
    fill([x, h + 8, 2], [2, 2, 2], 27)
    fill([x, h + 8, 2], [2, 1, 1], 19)
  }
  for (const x of [4, 8]) fill([x, h + 6, 1], [1, 1, 1], 17)
  fill([5, h + 4, 0], [3, 2, 2], 16)
  fill([6, h + 5, 0], [1, 1, 1], 17)
  fill([7, 2, 7], [3, 3, 3], 18)
  fill([9, 3, 8], [3, 3, 3], 19)
  fill([10, 5, 8], [3, 2, 3], 16)
  if (sitting) fill([4, 0, 6], [5, 2, 3], 19)
  return c
}

function bee(up: boolean) {
  const c = makeCostume(up ? 'Wings up' : 'Wings down', [11, 8, 9])
  c.origin = [5, 2, 4]
  const fill = (p: Vec, size: Vec, id: number) => cuboid(c.box, p, size, id)
  fill([3, 1, 1], [5, 4, 6], 20)
  for (const z of [3, 5]) fill([3, 1, z], [5, 4, 1], 27)
  for (const x of [3, 7]) {
    fill([x, 2, 1], [1, 2, 1], 17)
    fill([x, 0, 2], [1, 1, 4], 27)
    fill([x, 5, 1], [1, 1, 1], 27)
  }
  for (const x of [0, 7]) {
    fill([x, 4, 3], [4, 1, 3], 25)
    fill([x === 0 ? 0 : 9, up ? 5 : 3, 3], [2, 1, 3], 24)
  }
  fill([5, 2, 7], [1, 1, 1], 17)
  return c
}

function mushroom() {
  const c = makeCostume('Spotted', [9, 9, 9])
  c.origin = [4, 0, 4]
  const fill = (p: Vec, size: Vec, id: number) => cuboid(c.box, p, size, id)
  fill([3, 0, 3], [3, 4, 3], 16)
  fill([1, 3, 1], [7, 2, 7], 23)
  fill([2, 5, 2], [5, 1, 5], 23)
  fill([3, 6, 3], [3, 1, 3], 23)
  for (const p of [[2, 4, 1], [5, 4, 1], [7, 4, 3], [7, 3, 6], [5, 5, 5], [2, 5, 3], [3, 6, 4]] as Vec[])
    c.box.set(p, 25)
  return c
}

function cabin(stage: VoxelBox) {
  const block = (x: number, y: number, z: number, w: number, h: number, d: number, id: number) =>
    cuboid(stage, [x + 52, y + 10, z + 65], [w, h, d], id)
  block(-1, 0, -1, 15, 1, 13, 3)
  block(0, 1, 0, 13, 7, 11, 9)
  block(1, 1, 1, 11, 7, 9, 0)
  for (const x of [0, 12]) for (const z of [0, 10]) block(x, 1, z, 1, 7, 1, 4)
  block(0, 7, 0, 13, 1, 11, 27)
  for (let i = 0; i < 8; i++) {
    block(i, 8 + i, 0, 13 - i * 2, 1, 11, 9)
    for (const x of [i - 1, 13 - i]) {
      block(x, 7 + i, -1, 1, 1, 13, 27)
      block(x, 8 + i, -2, 1, 1, 15, 11)
      block(x, 7 + i, -2, 1, 1, 1, 18)
    }
  }
  block(5, 1, 0, 3, 5, 1, 26)
  block(6, 1, 0, 1, 5, 1, 4)
  block(7, 3, -1, 1, 1, 1, 20)
  block(4, 6, -1, 5, 1, 2, 27)
  for (const x of [4, 8]) block(x, 1, -1, 1, 5, 1, 4)
  block(5, 0, -2, 3, 1, 1, 9)
  for (const x of [1, 9]) {
    block(x, 3, 0, 3, 3, 1, 33)
    block(x, 4, 0, 3, 1, 1, 26)
    block(x + 1, 3, 0, 1, 3, 1, 26)
    block(x, 2, -1, 3, 1, 1, 4)
  }
  block(5, 9, 0, 3, 3, 1, 27)
  block(6, 9, 0, 1, 2, 1, 33)
  for (const z of [2, 6]) {
    block(12, 3, z, 1, 3, 3, 33)
    block(12, 4, z, 1, 1, 3, 26)
    block(12, 3, z + 1, 1, 3, 1, 26)
    block(13, 2, z, 1, 1, 3, 4)
  }
  block(9, 10, 7, 2, 7, 2, 8)
  block(9, 16, 7, 2, 1, 2, 12)
  block(9, 18, 7, 1, 1, 1, 41)
  block(10, 20, 7, 2, 2, 2, 41)
  block(12, 23, 7, 3, 2, 2, 41)
}

// A small handmade scene in a full-size, otherwise empty stage.
export function example(): Project {
  const project = newProject('Pinebrook Island', [128, 128, 128], false)
  project.scripts = structuredClone(islandScripts)
  const stage = project.stage
  let seed = 375
  const rand = () => (seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296
  const stream = (z: number) => 70 + Math.round(2 * Math.sin(z * .25))
  for (let x = 36; x < 92; x++) for (let z = 40; z < 88; z++) {
    const r = Math.pow(Math.abs((x - 64) / 25), 3) + Math.pow(Math.abs((z - 64) / 20), 3)
    const edge = 1 + .06 * Math.sin(z * .8) + .06 * Math.sin(x * .48) + .09 * Math.cos((x + z) * .7)
    if (r > edge) continue
    const river = Math.abs(x - stream(z))
    const path = (x >= 56 && x <= 59 && z < 66 && z >= 57) || (x >= 57 && x <= 81 && z >= 56 && z <= 58)
    const hill = (z > 75 && river > 4) || (x < 49 && z > 55) || (x > 76 && z > 62)
    const top = river <= 2 ? 8 : hill ? (z > 79 || x < 45 || (x > 79 && z > 68) ? 13 : 11) : 9
    const bottom = Math.floor(1 + r * 4 + rand() * 1.7)
    for (let y = bottom; y <= top; y++) {
      const id = y === top ? (river <= 2 ? (rand() < .12 ? 37 : 6) : river === 3 || path ? 7 : 1)
        : y > top - 3 ? 2 : rand() > .5 ? 12 : 3
      stage.set([x, y, z], id)
    }
    if (river <= 2 && r > .72 && (z < 48 || z > 80)) {
      for (let y = 0; y < 8; y++) stage.set([x, y, z], rand() < .15 ? 37 : 6)
    }
    if (path || river < 5 || (x >= 50 && x <= 66 && z >= 62 && z < 78) || (x >= 56 && x < 70 && z < 56)) continue
    if (rand() < .084) {
      stage.set([x, top + 1, z], 28)
      if (rand() < .7) stage.set([x, top + 2, z], [20, 25, 23, 43][Math.floor(rand() * 4)])
    }
  }
  for (const [x, y, z, h] of [[45, 12, 60, 11], [47, 12, 74, 16], [53, 14, 80, 11], [77, 12, 65, 11],
  [81, 14, 73, 14], [84, 14, 68, 9], [42, 14, 66, 8], [49, 10, 48, 8], [82, 10, 54, 9], [65, 14, 80, 13]]) {
    cuboid(stage, [x, y - 2, z], [2, h, 2], 4)
    for (let i = 3; i < h; i++) {
      const d = Math.max(0, Math.floor((h - i) * .32) - (i % 4 === 2 ? 1 : 0))
      for (let a = -d; a <= d + 1; a++) for (let b = -d; b <= d + 1; b++) {
        if (d >= 2 && Math.abs(a - .5) + Math.abs(b - .5) > d * 1.7) continue
        stage.set([x + a, y + i, z + b], i % 4 === 3 ? 30 : 5)
      }
    }
    stage.set([x, y + h, z], 5)
  }
  cabin(stage)
  for (let x = 66; x <= 76; x++) {
    cuboid(stage, [x, 10, 55], [1, 1, 5], 9)
    for (const z of [55, 59]) {
      stage.set([x, 12, z], 4)
      if (x % 5 === 1) cuboid(stage, [x, 8, z], [1, 6, 1], 4)
    }
  }
  const pip = makeSprite('Fox', [60, 10, 51], fox(false))
  pip.scripts = structuredClone(foxScripts)
  pip.costumes.push(fox(true))
  const buzz = makeSprite('Bee', [78, 20, 59], bee(true))
  buzz.scripts = structuredClone(beeScripts)
  buzz.costumes.push(bee(false))
  project.sprites.push(pip, buzz, makeSprite('Mushroom', [51, 10, 55], mushroom()))
  return project
}
