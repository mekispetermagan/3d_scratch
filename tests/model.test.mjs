import test from 'node:test'
import assert from 'node:assert/strict'
import { add, axes, identity, quarterTurn, rotate, validRotation, cellCenter, inside } from '../.local/test/model/geometry.js'
import { newProject, makeSprite, makeCostume, current, fits, worldCell, spriteBounds, fittedPosition, VoxelBox } from '../.local/test/model/project.js'
import { cast, hitSprite } from '../.local/test/model/picking.js'
import { Camera } from '../.local/test/model/camera.js'
import { example } from '../.local/test/model/example.js'
import { palette } from '../.local/test/model/palette.js'

test('128 cubed uses 2 MiB and accepts every palette index', () => {
  const box = new VoxelBox([128, 128, 128])
  assert.equal(box.data.byteLength, 2 * 1024 * 1024)
  assert.equal(palette.length, 256)
  assert.ok(palette.every(m => /^#[0-9a-f]{6}$/i.test(m.color)))
  for (let n = 0; n < 256; n++) {
    const cell = [127, n >> 7, n % 128]
    box.set(cell, n)
    assert.equal(box.get(...cell), n)
  }
  assert.equal(box.get(126, 127, 127), 0)
})

test('rectangular indexing and bounds, including the last face on each axis', () => {
  const box = new VoxelBox([2, 3, 7])
  assert.equal(box.occupied(), null)
  box.set([1, 0, 6], 12)
  box.set([0, 2, 2], 15)
  assert.deepEqual(box.occupied(), { min: [0, 0, 2], max: [1, 2, 6] })
  for (const p of [[0, 0, 7], [-1, 0, 0], [1, 3, 1], [0.2, 0, 0], [NaN, 0, 0]]) assert.ok(!box.set(p, 1))
  assert.ok(!box.set([1, 0, 6], 256))
  assert.equal(box.get(1, 0, 6), 12)
  box.set([1, 0, 6], 0)
  assert.deepEqual(box.occupied(), { min: [0, 2, 2], max: [0, 2, 2] })
  assert.throws(() => new VoxelBox([0, 1, 1]))
  assert.throws(() => new VoxelBox([1, 2, 3], new Uint8Array(5)))
})

function orientations() {
  const values = new Map([['' + identity(), identity()]])
  for (const basis of values.values()) for (const i of axes) {
    const result = quarterTurn(basis, i, 1)
    if (!values.has('' + result)) values.set('' + result, result)
  }
  return [...values.values()]
}

test('rotations yield exactly 24 orthogonal right-handed bases and are reversible', () => {
  assert.equal(orientations().length, 24)
  for (const basis of orientations()) {
    assert.ok(validRotation(basis))
    for (const i of axes) {
      const next = quarterTurn(basis, i, 1)
      assert.deepEqual(quarterTurn(next, i, -1), basis)
      assert.deepEqual(quarterTurn(quarterTurn(quarterTurn(next, i, 1), i, 1), i, 1), basis)
    }
  }
  assert.deepEqual(rotate(quarterTurn(identity(), 1, 1), [1, 2, 3]), [3, 2, -1])
  assert.equal(validRotation([[1, 0, 0], [0, 1, 0], [0, 0, -1]]), false)
})

test('rotated sparse costume bounds match exhaustive cell transforms', () => {
  const c = makeCostume('Test', [9, 8, 7])
  c.origin = [3, 0, 5]
  const points = [[1, 2, 0], [7, 4, 0], [0, 7, 6]]
  points.forEach(p => c.box.set(p, 255))
  const s = makeSprite('A', [5, 3, 2], c)
  for (const basis of orientations()) {
    s.basis = basis
    const cells = points.map(p => worldCell(s, p))
    const b = spriteBounds(s)
    for (const i of axes) {
      assert.equal(b.min[i], Math.min(...cells.map(p => p[i])))
      assert.equal(b.max[i], Math.max(...cells.map(p => p[i])))
    }
    const size = [10, 9, 10]
    assert.equal(fits(s, size), cells.every(p => inside(p, size)))
    assert.ok(fits({ ...s, position: fittedPosition(s, size) }, size))
    assert.equal(fittedPosition(s, [2, 2, 2]), null)
  }
})

test('cast takes the nearest occupied cell and reports the entry normal', () => {
  const box = new VoxelBox([5, 4, 3])
  box.set([3, 1, 1], 14)
  box.set([4, 1, 1], 9)
  assert.deepEqual(cast(box, [-1, 1.5, 1.5], [1, 0, 0]), { cell: [3, 1, 1], distance: 4, normal: [-1, 0, 0], id: 14 })
  assert.deepEqual(cast(box, [8, 1.5, 1.5], [-1, 0, 0]), { cell: [4, 1, 1], distance: 3, normal: [1, 0, 0], id: 9 })
  assert.equal(cast(box, [5, 6, 1], [0, -1, 0], true), null)
  assert.equal(cast(box, [1, 5, 1], [0, -1, 0]), null)
  assert.deepEqual(cast(box, [1, 5, 1], [0, -1, 0], true), { cell: [1, 0, 1], distance: 5, normal: [0, 1, 0], id: 0 })
  assert.equal(cast(box, [0, 0, 0], [0, 0, 0]), null)
})

test('all orientations pick the correct voxel relative to the pivot', () => {
  const c = makeCostume('Block', [9, 6, 8])
  c.box.set([2, 1, 7], 16)
  const s = makeSprite('A', [10, 10, 10], c)
  for (const basis of orientations()) {
    s.basis = basis
    const center = cellCenter(worldCell(s, [2, 1, 7]))
    const hit = hitSprite(s, add(center, [0, 0, -20]), [0, 0, 1])
    assert.equal(hit.id, 16)
    assert.equal(hit.distance, 19.5)
  }
})

test('initial empty view lets the user place the first voxel', () => {
  const camera = new Camera()
  for (const size of [[16, 16, 16], [128, 128, 128], [16, 8, 6]]) {
    const box = new VoxelBox(size)
    camera.orbit(box)
    assert.equal(cast(box, camera.eye, camera.ray(0, 0), true)?.cell[1], 0)
  }
})

test('fly, follow, first person and whole stage use the same camera math', () => {
  const camera = new Camera()
  const p = example(), s = p.sprites[0]
  camera.orbit(p.stage, true)
  const eye = camera.eye
  camera.fly()
  assert.deepEqual(camera.eye, eye)
  camera.move(0, 1, 0, 3, p.stage.size)
  assert.deepEqual(camera.eye, add(eye, [0, 3, 0]))
  camera.attach(s, 'first')
  assert.equal(camera.distance, 0)
  assert.equal(camera.forward[2], -1)
  camera.attach(s, 'follow')
  const target = camera.target
  s.position[2] += 3
  camera.track()
  assert.deepEqual(camera.target, add(target, [0, 0, 3]))
  assert.ok(camera.distance > 0)
})

test('sample on a 128³ stage has valid sprites and independent costumes', () => {
  const p = example()
  assert.equal(p.sprites.length, 3)
  for (const s of p.sprites) for (let active = 0; active < s.costumes.length; active++) {
    assert.ok(fits({ ...s, active }, p.stage.size))
    assert.ok(current({ ...s, active }).box.occupied())
  }
  assert.equal(newProject('X', [4, 6, 8], true).stage.get(3, 0, 7), 1)
})
