import test from 'node:test'
import assert from 'node:assert/strict'
import { Camera } from '../.local/test/model/camera.js'
import { dot, sub } from '../.local/test/model/geometry.js'
import { Editor } from '../.local/test/model/editor.js'
import { decode, encode } from '../.local/test/model/files.js'
import { current, makeCostume, makeSprite, newProject, VoxelBox, worldCell } from '../.local/test/model/project.js'
import { fitMargins, reorient, resize, translate } from '../.local/test/model/transform.js'

function sample() {
  const box = new VoxelBox([6, 5, 7])
  box.set([1, 0, 3], 8)
  box.set([3, 2, 4], 20)
  box.set([4, 3, 5], 255)
  return { box, origin: [2, 1, 3], discarded: 0 }
}

function edit() {
  const p = newProject('Project', [20, 20, 20], false)
  const { box, origin } = sample()
  const s = makeSprite('Sprite', [10, 10, 10], { name: 'A', box, origin })
  s.costumes.push(makeCostume('B', [1, 1, 1]))
  p.sprites.push(s)
  const editor = new Editor(p)
  editor.select(s, true)
  return editor
}

const zero = [0, 0, 0]

test('Keep size uses occupied bounds and rejects any loss without changing the source', () => {
  const s = sample()
  const t = translate(s, [-1, 1, 1], 'keep')
  assert.deepEqual(t.box.size, s.box.size)
  assert.deepEqual(t.origin, s.origin)
  assert.equal(t.box.get(0, 1, 4), 8)
  assert.equal(t.box.get(3, 4, 6), 255)
  assert.equal(t.box.get(4, 3, 5), 0)
  assert.equal(t.discarded, 0)
  assert.match(translate(s, [0, -1, 0], 'keep'), /Crop/)
  assert.equal(s.box.get(1, 0, 3), 8)
  assert.equal(translate(s, zero, 'crop'), s)
})

test('Crop matches a cell-by-cell translation for positive and negative offsets on every axis', () => {
  const s = sample()
  for (let i = 0; i < s.box.data.length; i += 5) s.box.data[i] = 4
  for (const dx of [-8, -2, 0, 1, 9]) for (const dy of [-1, 0, 2]) for (const dz of [-9, -1, 0, 3, 8]) {
    const t = translate(s, [dx, dy, dz], 'crop')
    const expected = new VoxelBox(s.box.size)
    let lost = 0
    for (let x = 0; x < 6; x++) for (let y = 0; y < 5; y++) for (let z = 0; z < 7; z++) {
      const id = s.box.get(x, y, z)
      if (id && !expected.set([x + dx, y + dy, z + dz], id)) lost++
    }
    assert.equal(t.discarded, lost)
    assert.deepEqual(t.origin, s.origin)
    assert.deepEqual(t.box.data, expected.data)
  }
})

test('Extend grows only the crossed faces and preserves the exact displacement from the origin', () => {
  const s = sample()
  const t = translate(s, [-3, 5, -2], 'extend')
  assert.deepEqual(t.box.size, [8, 9, 7])
  assert.deepEqual(t.origin, [4, 1, 3])
  assert.equal(t.box.get(0, 5, 1), 8)
  assert.equal(t.box.get(3, 8, 3), 255)
  assert.equal(t.discarded, 0)
  assert.deepEqual(translate(s, [0, 0, 58], 'extend').box.size, [6, 5, 64])
  assert.match(translate(s, [0, 0, 59], 'extend'), /64/)
  assert.match(translate(s, [-60, 0, 0], 'extend'), /64/)
})

test('signed adjustments on all six faces preserve world coordinates for a rotated sprite', () => {
  const e = edit()
  e.turn(2, 1)
  const s = e.sprite
  const p = worldCell(s, [3, 2, 4])
  const result = resize(e.transformSource, { low: [-1, 2, -2], high: [3, -1, 1] })
  assert.deepEqual(result.box.size, [8, 6, 6])
  assert.deepEqual(result.origin, [1, 3, 1])
  assert.equal(result.discarded, 0)
  assert.equal(result.box.get(2, 4, 2), 20)
  assert.equal(e.applyTransform(result), undefined)
  assert.deepEqual(worldCell(s, [2, 4, 2]), p)
  assert.deepEqual(s.position, [10, 10, 10])
  assert.deepEqual(s.costumes[1].box.size, [1, 1, 1])
})

test('Fit includes a distant origin, strips all empty margins and handles an empty costume', () => {
  const s = sample()
  s.origin = [0, 4, 1]
  const fit = resize(s, fitMargins(s.box, s.origin))
  assert.deepEqual(fit.box.size, [5, 5, 5])
  assert.deepEqual(fit.origin, [0, 4, 0])
  assert.equal(fit.box.get(4, 3, 4), 255)
  assert.equal(fit.discarded, 0)
  assert.equal(resize(fit, fitMargins(fit.box, fit.origin)), fit)
  const empty = { ...s, box: new VoxelBox(s.box.size) }
  const point = resize(empty, fitMargins(empty.box, empty.origin))
  assert.deepEqual(point.box.size, [1, 1, 1])
  assert.deepEqual(point.origin, zero)
  assert.equal(point.box.occupied(), null)
})

test('invalid input, cropping the pivot and illegal sizes leave the edited box intact', () => {
  const s = sample()
  assert.match(resize(s, { low: [-3, 0, 0], high: zero }), /origin/)
  assert.match(resize(s, { low: zero, high: [0, -4, 0] }), /origin/)
  assert.match(resize(s, { low: zero, high: [-6, 0, 0] }), /64/)
  assert.match(resize(s, { low: [0, 60, 0], high: zero }), /64/)
  for (const value of [0.5, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1]) {
    assert.match(translate(s, [0, value, 0], 'crop'), /whole number/)
    assert.match(resize(s, { low: zero, high: [value, 0, 0] }), /whole number/)
  }
  assert.equal(s.box.get(3, 2, 4), 20)
})

test('rotation, translation, cropping and resizing preview without edits and commit as one command', () => {
  const e = edit()
  const original = encode(e.project)
  const flipped = reorient(e.transformSource, 'flip', 0)
  const moved = translate(flipped, [2, 0, 0], 'crop')
  assert.equal(moved.discarded, 1)
  const resized = resize(moved, { low: [0, 2, 0], high: [0, 0, -2] })
  assert.equal(resized.discarded, 2)
  assert.equal(e.dirty, false)
  assert.equal(e.canUndo, false)
  assert.deepEqual(encode(e.project), original)
  assert.equal(e.applyTransform(resized), undefined)
  assert.equal(e.box.get(4, 4, 4), 20)
  const saved = encode(e.project)
  const c = current(decode(saved.buffer).sprites[0])
  assert.deepEqual(c.origin, [3, 3, 3])
  assert.deepEqual(c.box.size, [6, 7, 5])
  assert.equal(c.box.get(4, 4, 4), 20)
  e.undo()
  assert.equal(e.canUndo, false)
  assert.equal(e.dirty, false)
  assert.deepEqual(encode(e.project), original)
  e.redo()
  assert.deepEqual(encode(e.project), saved)
})

test('failed stage fit and project byte limit are rejected before creating history', () => {
  const e = edit()
  e.sprite.position = [1, 1, 1]
  const result = translate(e.transformSource, [-1, 0, 0], 'keep')
  assert.match(e.validateTransform(result), /outside/)
  assert.match(e.applyTransform(result), /outside/)
  assert.equal(e.canUndo, false)
  const p = newProject('Full', [256, 256, 255], false)
  p.backdrops.push({ name: 'Two', box: new VoxelBox(p.stage.size) })
  const s = makeSprite('A', [20, 20, 20], makeCostume('Empty', [1, 1, 1]))
  p.sprites.push(s)
  const full = new Editor(p)
  full.select(s, true)
  const large = resize(full.transformSource, { low: zero, high: [63, 63, 63] })
  assert.match(full.applyTransform(large), /voxel limit/)
  assert.equal(full.dirty, false)
})

test('backdrops translate with Keep size or Crop, independently of sprites and other backdrops', () => {
  const e = edit()
  const s = e.sprite
  e.select(null)
  e.addBackdrop('Second')
  e.setVoxel([19, 3, 1], 48)
  e.setVoxel([1, 2, 3], 2)
  const original = e.transformSource
  assert.match(translate(original, [1, 0, 0], 'keep'), /Crop/)
  assert.match(translate(original, [1, 0, 0], 'extend'), /stage dimensions/)
  assert.match(resize(original, { low: zero, high: [1, 0, 0] }), /stage dimensions/)
  const moved = translate(original, [1, 0, 0], 'crop')
  assert.equal(moved.discarded, 1)
  assert.equal(e.applyTransform(moved), undefined)
  assert.equal(e.box.get(2, 2, 3), 2)
  assert.equal(e.project.backdrops[0].box.occupied(), null)
  assert.deepEqual(s.position, [10, 10, 10])
  e.undo()
  assert.equal(e.box, original.box)
})

test('the preview can keep a rotated, off-center scene in frame without changing the viewing angle', () => {
  const box = new VoxelBox([128, 128, 128])
  box.fill([42, 0, 43], [85, 7, 86], 4)
  const camera = new Camera()
  camera.orbit(box)
  const { target, distance, forward } = camera
  const turned = reorient({ box, discarded: 0 }, 'rotate', 0)
  const bounds = turned.box.occupied()
  camera.include(bounds)
  assert.ok(camera.distance > distance)
  assert.deepEqual(camera.forward, forward)
  assert.deepEqual(camera.target, target)
  const { min, max } = bounds
  for (const x of [min[0], max[0] + 1]) for (const y of [min[1], max[1] + 1]) for (const z of [min[2], max[2] + 1]) {
    const ray = sub([x, y, z], camera.eye)
    const height = dot(ray, forward) * Math.tan(camera.fov / 2)
    assert.ok(Math.abs(dot(ray, camera.right)) < height * camera.aspect)
    assert.ok(Math.abs(dot(ray, camera.up)) < height)
  }
})
