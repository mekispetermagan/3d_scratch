import test from 'node:test'
import assert from 'node:assert/strict'
import { Editor, outside } from '../.local/test/model/editor.js'
import { newProject, current } from '../.local/test/model/project.js'
import { example } from '../.local/test/model/example.js'
import { encode, decode } from '../.local/test/model/files.js'

const empty = () => new Editor(newProject('Testing', [20, 15, 14], false))

test('undo, redo, saved states and discarded futures', () => {
  const e = empty()
  assert.ok(!e.dirty && !e.canUndo)
  e.setVoxel([1, 2, 3], 7)
  assert.ok(e.dirty)
  e.markSaved()
  e.setVoxel([1, 2, 3], 44)
  e.undo()
  assert.equal(e.box.get(1, 2, 3), 7)
  assert.ok(!e.dirty)
  e.redo()
  assert.equal(e.box.get(1, 2, 3), 44)
  e.undo()
  e.undo()
  e.setVoxel([1, 2, 3], 8)
  assert.ok(e.dirty && !e.canRedo)
  assert.ok(e.setVoxel([0, 0, 0], -1))
  assert.ok(e.setVoxel([0, 0, -1], 1))
})

test('editing a costume and moving or turning its sprite never stamps terrain', () => {
  const e = empty()
  e.setVoxel([3, 4, 5], 7)
  const original = e.box.data.slice()
  e.addSprite('New', [8, 8, 8], [3, 4, 5])
  const s = e.sprite
  e.setVoxel([4, 0, 4], 3)
  e.setVoxel([5, 0, 4], 12)
  e.setOrigin([5, 0, 4])
  e.select(s)
  e.turn(1, 1)
  e.move([1, 1, -1])
  assert.deepEqual(s.position, [4, 5, 4])
  assert.deepEqual(e.box.data, original)
  e.undo()
  e.undo()
  e.undo()
  assert.equal(e.editing, true)
  assert.deepEqual(current(s).origin, [4, 0, 4])
  assert.equal(e.box.get(4, 0, 4), 3)
  e.redo()
  e.redo()
  e.redo()
  assert.deepEqual(s.position, [4, 5, 4])
  assert.deepEqual(e.project.stage.data, original)
})

test('boundary applies to filled cells, catches rotations, edits and origin changes', () => {
  const e = empty()
  e.addSprite('Edge', [9, 9, 9], [0, 0, 0])
  e.setVoxel([4, 0, 4], 1)
  e.setVoxel([5, 0, 4], 1)
  assert.equal(e.setVoxel([3, 0, 4], 3), outside)
  assert.equal(e.setOrigin([5, 0, 4]), outside)
  assert.equal(e.turn(1, 1), outside)
  assert.equal(e.move([-1, 0, 0]), outside)
  assert.equal(e.position([1.5, 1, 1]), outside)
  assert.equal(e.move([18, 0, 0]), undefined)
  assert.equal(e.move([1, 0, 0]), outside)
  assert.deepEqual(e.sprite.position, [18, 0, 0])
})

test('sprite and costume management preserve independent data and undo context', () => {
  const e = empty()
  e.addSprite('One', [6, 5, 4], [5, 4, 3])
  const s = e.sprite
  e.setVoxel([3, 0, 2], 4)
  e.addCostume('Copy', e.box.size, true)
  e.setVoxel([3, 0, 2], 254)
  e.switchCostume(0)
  assert.equal(e.box.get(3, 0, 2), 4)
  e.deleteCostume()
  assert.equal(e.box.get(3, 0, 2), 254)
  e.undo()
  assert.equal(e.box.get(3, 0, 2), 4)
  e.addSprite('Two', e.box.size, s.position, s)
  const duplicate = e.sprite
  assert.notEqual(current(s).box, current(duplicate).box)
  e.toggle(duplicate)
  assert.equal(duplicate.visible, false)
  e.deleteSprite(duplicate)
  assert.equal(e.project.sprites.length, 1)
  e.undo()
  assert.equal(e.sprite, duplicate)
  e.undo()
  assert.equal(duplicate.visible, true)
  e.rename(s, '  Hello  ')
  assert.equal(s.name, 'Hello')
})

test('undoing a terrain edit after changing sprite selection retains that selection', () => {
  const e = new Editor(example())
  e.setVoxel([0, 0, 0], 11)
  const s = e.project.sprites[0]
  e.select(s)
  e.undo()
  assert.equal(e.sprite, s)
  assert.equal(e.box.get(0, 0, 0), 0)
})

test('file round trip preserves Unicode names, rotation, visibility and voxel values', () => {
  const e = new Editor(example())
  e.rename(e.project, 'Téli erdő 🦊')
  e.select(e.project.sprites[0])
  e.turn(1, 1)
  e.toggle(e.sprite)
  e.switchCostume(1)
  e.setVoxel([127, 127, 127], 255)
  const bytes = encode(e.project)
  const restored = decode(bytes.buffer)
  assert.deepEqual(encode(restored), bytes)
  assert.notEqual(restored.stage.data, e.project.stage.data)
  assert.equal(restored.name, e.project.name)
  assert.equal(restored.stage.get(127, 127, 127), 255)
  assert.equal(restored.sprites[0].visible, false)
  assert.equal(restored.sprites[0].active, 1)
})

test('bad lengths, tampered dimensions and invalid transforms are rejected', () => {
  const e = empty()
  e.addSprite('Test', [4, 4, 4], [1, 3, 2])
  const bytes = encode(e.project)
  for (const n of [0, 5, 8, 20, bytes.length - 1]) assert.throws(() => decode(bytes.slice(0, n).buffer))
  const header = new DataView(bytes.buffer).getUint32(5, true)
  for (const mutate of [
    m => m.size[1] = 0, m => m.size[2] = 999999, m => m.sprites[0].position[0] = 100,
    m => m.sprites[0].basis[2][2] = -1, m => m.sprites[0].active = 8,
    m => m.sprites[0].costumes[0].origin[1] = -1, m => m.sprites[0].costumes = [],
  ]) {
    const meta = JSON.parse(new TextDecoder().decode(bytes.subarray(9, 9 + header)))
    mutate(meta)
    const head = new TextEncoder().encode(JSON.stringify(meta))
    const invalid = new Uint8Array(bytes.length + head.length - header)
    invalid.set(bytes.subarray(0, 5))
    new DataView(invalid.buffer).setUint32(5, head.length, true)
    invalid.set(head, 9)
    invalid.set(bytes.subarray(9 + header), 9 + head.length)
    assert.throws(() => decode(invalid.buffer))
  }
})
