import test from 'node:test'
import assert from 'node:assert/strict'
import { Playback } from '../.local/test/model/script/stage.js'
import { macros } from '../.local/test/model/script/macros.js'
import { Editor } from '../.local/test/model/editor.js'
import { example } from '../.local/test/model/example.js'
import { encode } from '../.local/test/model/files.js'
import { makeSprite, makeCostume, newProject, current } from '../.local/test/model/project.js'

function makeScene() {
  const p = newProject('Test', [20, 20, 20], false)
  for (const name of ['One', 'Two']) {
    const c = makeCostume('Block', [5, 3, 5])
    c.box.set([2, 0, 2], 1)
    c.box.set([3, 0, 2], 2)
    const s = makeSprite(name, [5, 1, 6], c)
    s.costumes.push(makeCostume('Empty', [1, 1, 1]))
    p.sprites.push(s)
  }
  return p
}

test('local steps follow the rotated axes and respect the edge', () => {
  const p = makeScene()
  const run = new Playback(macros[0], p, p.sprites[1])
  const s = run.stage.selected
  assert.equal(s.name, 'Two')
  assert.equal(run.stage.find('Two'), s)
  assert.ok(s.step('forward', 2))
  assert.deepEqual(s.position, [5, 1, 4])
  assert.ok(s.turn('y'))
  assert.ok(s.step('forward', 3))
  assert.deepEqual(s.position, [2, 1, 4])
  assert.equal(s.atEdge(), false)
  assert.equal(s.move([.5, 0, 0]), false)
  assert.equal(s.step('down', 2), false)
  assert.ok(s.step('down'))
  assert.equal(s.atEdge(), true)
  s.hide()
  assert.equal(s.visible, false)
  assert.equal(p.sprites[1].visible, true)
  assert.ok(s.nextCostume())
  assert.equal(s.costume, 1)
  assert.equal(s.wear(3), false)
})

test('voxel sensing checks actual occupancy even with sparse, rotated costumes', () => {
  const run = new Playback(macros[0], makeScene(), null)
  const [a, b] = run.stage.actors
  assert.equal(a.touching(b), true)
  assert.equal(a.touchingTerrain(), false)
  b.turn('y')
  b.move([1, 0, 0])
  assert.equal(a.touching(b), true)
  b.step('forward', 2)
  assert.equal(a.touching(b), false)
  b.stamp()
  assert.equal(run.stage.read([4, 1, 6]), 1)
  assert.equal(run.stage.read([4, 1, 5]), 2)
  assert.equal(run.stage.read([4, 1, 7]), 0)
  assert.equal(run.stage.read([20, 1, 7]), undefined)
  assert.equal(run.stage.write([20, 1, 7], 17), false)
  assert.equal(b.touchingTerrain(), true)
  assert.equal(a.touchingTerrain(), false)
  run.stage.write([4, 1, 6], 0)
  assert.equal(run.stage.takeChanges().length, 3)
  assert.equal(run.stage.takeChanges().length, 0)
})

test('keeping a preview is a single undo across poses and terrain', () => {
  const p = makeScene()
  const editor = new Editor(p)
  const before = encode(p)
  const script = {
    *run(stage) {
      stage.selected.stamp()
      yield .25
      stage.selected.move([5, 2, 1])
      stage.selected.turn('x')
      stage.selected.nextCostume()
      stage.actors[1].hide()
      stage.write([19, 19, 19], 255)
    },
  }
  const play = new Playback(script, p, null)
  assert.equal(play.advance(), .25)
  assert.deepEqual(encode(p), before)
  assert.equal(play.advance(), null)
  assert.deepEqual(encode(p), before)
  const after = encode(play.preview)
  assert.ok(editor.keepPreview(play.preview))
  assert.deepEqual(encode(p), after)
  editor.undo()
  assert.deepEqual(encode(p), before)
  assert.equal(editor.canUndo, false)
  editor.redo()
  assert.deepEqual(encode(p), after)
  assert.equal(editor.keepPreview(play.preview), false)
})

test('timed examples finish on the sample and leave the source untouched', () => {
  const original = example()
  const before = encode(original)
  for (const macro of macros) {
    if (macro.controls) continue
    for (const sprite of original.sprites) {
      const play = new Playback(macro, original, sprite)
      let steps = 0
      while (play.advance() !== null) assert.ok(++steps < 500)
      assert.ok(steps > 0)
      assert.equal(current(play.preview.sprites[0]).box.size.length, 3)
    }
  }
  assert.deepEqual(encode(original), before)
})

test('pilot reads keyboard state, rejects terrain and responds to turning', () => {
  const project = makeScene()
  project.stage.set([5, 1, 5], 7)
  const run = new Playback(macros.find(m => m.name === 'Pilot a sprite'), project, null)
  const actor = run.stage.selected
  run.advance(new Set(['ArrowUp']))
  assert.deepEqual(actor.position, [5, 1, 6])
  run.advance(new Set(['PageUp']))
  run.advance(new Set(['ArrowUp']))
  assert.deepEqual(actor.position, [5, 2, 5])
  run.advance(new Set(['ArrowRight']))
  run.advance(new Set(['ArrowUp']))
  assert.deepEqual(actor.position, [4, 2, 5])
  run.advance()
  assert.deepEqual(actor.position, [4, 2, 5])
  assert.deepEqual(project.sprites[0].position, [5, 1, 6])
})

test('sample sprites start clear of terrain', () => {
  const run = new Playback(macros[0], example(), null)
  for (const actor of run.stage.actors) assert.equal(actor.touchingTerrain(), false, actor.name)
})

test('invalid waits fail on the preview without modifying the project', () => {
  const p = makeScene()
  const before = encode(p)
  const play = new Playback({ *run(s) { s.selected.stamp(); yield -1 } }, p, null)
  assert.throws(() => play.advance(), /non-negative/)
  assert.deepEqual(encode(p), before)
})
