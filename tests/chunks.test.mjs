import test from 'node:test'
import assert from 'node:assert/strict'
import { VoxelBox } from '../.local/test/model/project.js'
import { copyChunk, ensureNeighbors, side, visibleChunks } from '../.local/test/view/chunks.js'

test('partial chunks retain all last voxels, padding anything beyond the box', () => {
  const box = new VoxelBox([23, 18, 33])
  box.set([22, 17, 32], 255)
  box.set([22, 17, 31], 3)
  const data = new Uint16Array(side ** 3)
  assert.equal(copyChunk(box, data, 16, 16, 32), true)
  assert.equal(data[(6 * side + 1) * side], 255)
  assert.equal(data.filter(Boolean).length, 1)
  assert.equal(copyChunk(box, data, 16, -16, 32), false)
  assert.equal(copyChunk(box, data, 32, 16, 32), false)
})

test('there is an air border at both limits, without streaming empty space', () => {
  const box = new VoxelBox([128, 128, 128])
  const visible = visibleChunks(box)
  assert.equal(visible.size, 27)
  assert.ok(visible.has('-16,-16,-16'))
  const last = [127, 127, 127]
  box.set(last, 1)
  assert.equal(ensureNeighbors(visible, last).size, 27)
  assert.ok(visible.has('128,128,128'))
  assert.equal(ensureNeighbors(visible, last).size, 0)
  assert.deepEqual(visible, visibleChunks(box))
})
