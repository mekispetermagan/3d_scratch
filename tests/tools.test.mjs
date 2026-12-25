import test from 'node:test'
import assert from 'node:assert/strict'
import { aim, intent, spawnPoint } from '../.local/test/model/tools.js'
import { makeCostume, makeSprite, VoxelBox } from '../.local/test/model/project.js'

const eye = [2.5, 2.5, -5]
const forward = [0, 0, 1]

test('place, erase, paint, pick and change origin have different target rules', () => {
  const stage = new VoxelBox([4, 4, 4])
  stage.set([2, 2, 2], 15)
  const hit = aim(stage, [], eye, forward)
  assert.deepEqual(intent(hit, 'build', 'primary', 5), { kind: 'edit', cell: [2, 2, 2], material: 0 })
  assert.deepEqual(intent(hit, 'build', 'secondary', 5), { kind: 'edit', cell: [2, 2, 1], material: 5 })
  assert.deepEqual(intent(hit, 'paint', 'primary', 6), { kind: 'edit', cell: [2, 2, 2], material: 6 })
  assert.deepEqual(intent(hit, 'build', 'sample', 6), { kind: 'pick', material: 15 })
  assert.deepEqual(intent(hit, 'origin', 'primary', 0), { kind: 'origin', cell: [2, 2, 2] })
  assert.equal(intent(hit, 'pan', 'primary', 0).kind, 'none')
  assert.deepEqual(spawnPoint(stage, eye, forward), [2, 2, 1])
})

test('the first placement hits an empty floor, and the sky never adds a block', () => {
  const stage = new VoxelBox([8, 8, 8])
  const empty = aim(stage, [], [5, 12, 4], [0, -1, 0])
  assert.deepEqual(intent(empty, 'build', 'secondary', 8), { kind: 'edit', cell: [5, 0, 4], material: 8 })
  assert.equal(intent(empty, 'build', 'primary', 8).kind, 'none')
  assert.equal(intent(aim(stage, [], eye, forward), 'build', 'secondary', 2).kind, 'miss')
  assert.deepEqual(spawnPoint(stage, eye, forward), [4, 0, 4])
})

test('visible sprites protect scenery, occluded or invisible sprites do not', () => {
  const stage = new VoxelBox([10, 10, 10])
  const costume = makeCostume('Test', [1, 1, 1])
  costume.box.set([0, 0, 0], 7)
  const s = makeSprite('A', [2, 2, 1], costume)
  stage.set([2, 2, 5], 1)
  const hit = aim(stage, [s], eye, forward)
  assert.equal(intent(hit, 'build', 'primary', 5).sprite, s)
  assert.equal(intent(hit, 'paint', 'secondary', 5).kind, 'onSprite')
  assert.equal(intent(hit, 'build', 'sample', 4).material, 7)
  assert.equal(aim(stage, [s], eye, forward, s).kind, 'terrain')
  s.visible = false
  assert.equal(aim(stage, [s], eye, forward).kind, 'terrain')
  s.visible = true
  stage.set([2, 2, 0], 2)
  assert.equal(aim(stage, [s], eye, forward).kind, 'terrain')
})
