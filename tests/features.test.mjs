import test from 'node:test'
import assert from 'node:assert/strict'
import { Editor } from '../.local/test/model/editor.js'
import { decode, decodeAsset, encode, encodeAsset } from '../.local/test/model/files.js'
import { newProject, makeSprite, makeCostume, current, VoxelBox } from '../.local/test/model/project.js'
import { transformBox } from '../.local/test/model/transform.js'
import { readProgram } from '../.local/test/model/script/program.js'
import { Runtime } from '../.local/test/model/script/runtime.js'

const block = (op, ...args) => args.length ? { op, args } : { op }
const stack = (...blocks) => ({ x: 40, y: 30, blocks })
const flag = (...blocks) => stack(block('flag'), ...blocks)
const count = name => block('increment', 'global', name, 1)
const repeat = (n, ...body) => ({ op: 'repeat', args: [n], body })
const call = name => block('call', name, 'a', 'b')
const define = (name, fast, ...body) => stack({ op: 'define', args: [name], fast }, ...body)
const blank = () => newProject('World', [8, 8, 8], false)

function run(...scripts) {
  const p = blank()
  p.scripts = readProgram(scripts)
  const r = new Runtime(p)
  r.tick()
  return r
}

test('fill intersects the box, includes both corners and invalidates cached bounds', () => {
  const b = new VoxelBox([4, 5, 6])
  assert.equal(b.occupied(), null)
  assert.equal(b.fill([8, 2, 4], [2, -2, 1], 255), 24)
  assert.deepEqual(b.occupied(), { min: [2, 0, 1], max: [3, 2, 4] })
  assert.equal(b.data.filter(x => x === 255).length, 24)
  assert.equal(b.fill([1, 0, 6], [3, 1, 7], 10), 0)
  assert.equal(b.fill([-1, 0, 2], [-3, 1, 5], 10), 0)
  assert.equal(b.fill([1, .5, 2], [3, 1, 5], 10), 0)
  assert.equal(b.fill([1, 0, 2], [3, 1, 5], 256), 0)
  assert.equal(b.revision, 1)
  assert.equal(b.fill([0, 0, 0], [3, 4, 5], 0), 120)
  assert.equal(b.occupied(), null)
  assert.equal(b.fill([3, 4, 5], [3, 4, 5], 1), 1)
  assert.equal(b.data.at(-1), 1)
})

test('rotate and flip are reversible permutations on every axis, including thin boxes', () => {
  for (const size of [[2, 3, 4], [1, 4, 1]]) {
    const b = new VoxelBox(size)
    for (let i = 0; i < b.data.length; i++) b.data[i] = i + 1
    for (const axis of [0, 1, 2]) for (const action of ['rotate', 'flip']) {
      const first = transformBox(b, action, axis)
      const reverse = transformBox(first.box, action, axis, true)
      assert.deepEqual(reverse.box.data, b.data)
      assert.deepEqual(reverse.box.size, size)
      let next = first.box
      for (let turn = 1; turn < (action === 'rotate' ? 4 : 2); turn++) next = transformBox(next, action, axis).box
      assert.deepEqual(next.data, b.data)
      for (let x = 0; x < size[0]; x++) for (let y = 0; y < size[1]; y++) for (let z = 0; z < size[2]; z++) {
        const p = [x, y, z]
        assert.equal(first.box.get(...first.map(p)), b.get(...p))
        assert.deepEqual(reverse.map(first.map(p)), p)
      }
    }
  }
})

test('costume transforms move the origin, preserve pose and reject out-of-stage voxels', () => {
  const e = new Editor(blank())
  e.addSprite('Bird', [2, 3, 4], [3, 3, 3])
  e.setOrigin([1, 2, 0])
  e.setVoxel([1, 2, 0], 24)
  const c = current(e.sprite)
  const old = c.box
  assert.equal(e.transform('rotate', 0), undefined)
  assert.deepEqual(c.box.size, [2, 4, 3])
  assert.deepEqual(c.origin, [1, 3, 2])
  assert.equal(c.box.get(...c.origin), 24)
  assert.deepEqual(e.sprite.position, [3, 3, 3])
  e.undo()
  assert.equal(c.box, old)
  assert.deepEqual(c.origin, [1, 2, 0])
  e.redo()
  assert.equal(e.transform('flip', 1), undefined)
  assert.deepEqual(c.origin, [1, 0, 2])
  e.position([0, 0, 0])
  e.setVoxel([1, 2, 2], 12)
  assert.match(e.transform('flip', 1), /outside/)
  assert.equal(c.box.get(1, 2, 2), 12)
})

test('backdrop operations keep the common size and affect only the targeted box', () => {
  const p = newProject('Wide', [4, 3, 3], false)
  const e = new Editor(p)
  const initial = p.stage
  e.setVoxel([1, 0, 1], 9)
  e.duplicate()
  const copy = p.stage
  assert.notEqual(copy.data, initial.data)
  assert.match(e.transform('rotate', 1), /dimensions/)
  assert.equal(e.transform('rotate', 0), undefined)
  assert.equal(e.box.get(1, 1, 0), 9)
  assert.equal(initial.get(1, 0, 1), 9)
  e.undo()
  assert.equal(e.box, copy)
  e.transform('flip', 0)
  assert.equal(e.box.get(2, 0, 1), 9)
  e.switchBackdrop(0)
  assert.equal(e.box, initial)
  e.deleteBackdrop(1)
  assert.match(e.deleteBackdrop(0), /at least one/)
  e.undo()
  e.undo()
  assert.equal(e.box.get(2, 0, 1), 9)
  e.deleteBackdrop(0)
  assert.equal(p.activeBackdrop, 0)
  assert.equal(e.box.get(2, 0, 1), 9)
})

test('renaming a backdrop updates menus, hats and shadow defaults in one edit', () => {
  const p = blank(), e = new Editor(p)
  e.addBackdrop('Dusk')
  e.addSprite('Cat', [1, 1, 1], [3, 3, 3])
  const s = e.sprite
  const computed = { op: 'backdrop', args: [block('variable', 'global', 'Dusk')], defaults: { 0: 'Dusk' } }
  p.scripts = [stack(block('onBackdrop', 'dusk'), repeat(1, block('backdrop', 'Dusk')))]
  s.scripts = [flag(computed)]
  assert.match(e.rename(p.backdrop, 'backdrop 1'), /already/)
  e.rename(p.backdrop, 'Night')
  assert.equal(p.scripts[0].blocks[0].args[0], 'Night')
  assert.equal(p.scripts[0].blocks[1].body[0].args[0], 'Night')
  assert.equal(s.scripts[0].blocks[1].defaults[0], 'Night')
  assert.equal(s.scripts[0].blocks[1].args[0].args[1], 'Dusk')
  e.undo()
  assert.equal(p.backdrop.name, 'Dusk')
  assert.equal(p.scripts[0].blocks[0].args[0], 'dusk')
  assert.equal(s.scripts[0].blocks[1], computed)
})

test('switches share state and schedule matching events once on the next frame', () => {
  const p = blank(), e = new Editor(p)
  e.addBackdrop('Night')
  e.switchBackdrop(0)
  const sprite = makeSprite('Moon', [1, 1, 1], makeCostume('Moon', [1, 1, 1]))
  p.sprites.push(sprite)
  p.scripts = readProgram([stack(block('onBackdrop', 'night'), count('event'))])
  sprite.scripts = readProgram([
    flag(block('backdrop', ' NIGHT '), block('fill', 5, 1, 0, 0, 1, 0, block('material', '4')),
      block('frames', 1), block('backdrop', 'Night'), block('backdrop', 'missing')),
    stack(block('onBackdrop', 'Night'), count('event')),
  ])
  const r = new Runtime(p)
  r.tick()
  assert.equal(r.stage.takeChanges(), null)
  assert.equal(r.inspect(-1, block('backdropInfo', 'name')), 'Night')
  assert.equal(r.inspect(0, block('backdropInfo', 'number')), 2)
  assert.equal(r.stage.read([0, 1, 0]), 4)
  assert.equal(r.global.variables.has('event'), false)
  r.tick()
  r.tick()
  assert.equal(r.global.variables.get('event'), 2)
  assert.deepEqual(r.stage.takeChanges(), [])
  assert.equal(r.stage.nextBackdrop(), true)
  assert.equal(r.stage.read([0, 1, 0]), 0)
  assert.equal(r.stage.switchBackdrop(2), true)
  assert.equal(r.stage.read([0, 1, 0]), 4)
  assert.equal(p.activeBackdrop, 0)
  assert.equal(p.backdrops[1].box.get(0, 1, 0), 0)
})

test('Keep retains sparse and dense edits on multiple backdrops and selection as one command', () => {
  const p = blank(), e = new Editor(p)
  e.addBackdrop('Night')
  e.markSaved()
  const r = new Runtime(p)
  r.stage.write([2, 2, 2], 7)
  r.stage.switchBackdrop(1)
  r.stage.fill([0, 0, 0], [7, 7, 7], 5)
  assert.ok(e.keepPreview(r.preview))
  r.stage.write([2, 2, 2], 99)
  assert.equal(p.activeBackdrop, 0)
  assert.ok(p.stage.data.every(id => id === 5))
  assert.equal(p.backdrops[1].box.get(2, 2, 2), 7)
  e.undo()
  assert.equal(e.dirty, false)
  assert.equal(p.activeBackdrop, 1)
  assert.equal(p.stage.get(2, 2, 2), 0)
  assert.equal(p.backdrops[0].box.occupied(), null)
  e.redo()
  assert.equal(p.stage.get(2, 2, 2), 5)
  assert.equal(p.backdrops[1].box.get(2, 2, 2), 7)
})

test('sprite files and duplicates own their scripts, costumes, transforms and voxel data', () => {
  const p = blank(), e = new Editor(p)
  e.addSprite('Bird', [2, 2, 3], [3, 3, 3])
  const s = e.sprite
  e.setVoxel([1, 0, 1], 255)
  e.addCostume('Fly', [1, 2, 2])
  e.setOrigin([0, 1, 1])
  e.turn(0, -1)
  e.toggle(s)
  s.scripts = [define('move', true, block('clone', 'Cat'), block('backdrop', 'Elsewhere'))]
  e.select(null)
  const sprite = { kind: 'sprite', value: s }
  const bytes = encodeAsset(sprite)
  const imported = decodeAsset(bytes.buffer)
  assert.deepEqual(encodeAsset(imported), bytes)
  assert.equal(e.importAsset(imported), undefined)
  assert.equal(e.sprite.name, 'Bird 2')
  assert.equal(e.sprite.visible, false)
  assert.equal(e.sprite.active, 1)
  assert.deepEqual(e.sprite.position, s.position)
  assert.deepEqual(e.sprite.basis, s.basis)
  assert.deepEqual(current(e.sprite).origin, [0, 1, 1])
  assert.deepEqual(e.sprite.scripts, s.scripts)
  e.duplicate(sprite)
  const copy = e.sprite
  assert.equal(copy.name, 'Bird copy')
  assert.equal(copy.visible, true)
  copy.costumes[0].box.set([1, 0, 1], 3)
  copy.scripts[0].blocks[0].fast = false
  assert.equal(s.costumes[0].box.get(1, 0, 1), 255)
  assert.equal(s.scripts[0].blocks[0].fast, true)
  e.undo()
  assert.equal(e.sprite.name, 'Bird 2')
  e.undo()
  assert.deepEqual(p.sprites, [s])
})

test('asset import checks size, selection, names and format before changing the project', () => {
  const p = blank(), e = new Editor(p)
  const c = makeCostume('Hat', [2, 1, 2])
  c.box.set([1, 0, 0], 24)
  const bytes = encodeAsset({ kind: 'costume', value: c })
  const costume = decodeAsset(bytes.buffer)
  assert.match(e.importAsset(costume), /Select/)
  assert.throws(() => decodeAsset(bytes.slice(0, -1).buffer))
  assert.throws(() => decodeAsset(encode(p).buffer))
  assert.throws(() => decode(bytes.buffer))
  e.addSprite('Actor', [1, 1, 1], [1, 1, 1])
  assert.equal(e.importAsset(costume), undefined)
  assert.equal(e.box.get(1, 0, 0), 24)
  assert.equal(e.importAsset(costume), undefined)
  assert.equal(current(e.sprite).name, 'Hat 2')
  assert.notEqual(e.box, costume.value.box)
  const huge = makeCostume('Long', [10, 1, 1])
  huge.box.fill([0, 0, 0], [9, 0, 0], 7)
  assert.match(e.importAsset({ kind: 'costume', value: huge }), /outside/)
  assert.equal(e.sprite.costumes.length, 3)
  const mismatch = newProject('Small', [1, 1, 1], false)
  assert.match(e.importAsset({ kind: 'backdrop', value: mismatch.backdrop }), /match/)
  p.stage.set([1, 1, 1], 4)
  const backdrop = decodeAsset(encodeAsset({ kind: 'backdrop', value: p.backdrop }).buffer)
  assert.equal(e.importAsset(backdrop), undefined)
  assert.equal(e.editing, false)
  assert.equal(e.sprite, null)
  assert.equal(p.stage.get(1, 1, 1), 4)
  assert.notEqual(p.stage, backdrop.value.box)
  e.undo()
  assert.equal(e.editing, true)
  assert.equal(current(e.sprite).name, 'Hat 2')
})

function file(version, meta, cells) {
  const head = new TextEncoder().encode(JSON.stringify(meta))
  const bytes = new Uint8Array(9 + head.length + cells.length)
  bytes.set(new TextEncoder().encode(version))
  new DataView(bytes.buffer).setUint32(5, head.length, true)
  bytes.set(head, 9)
  bytes.set(cells, 9 + head.length)
  return bytes.buffer
}

test('project files upgrade single stages and validate the active index, sizes and unique names', () => {
  const scripts = [flag(count('go'))]
  const meta = { name: 'Old', size: [2, 1, 1], scripts, sprites: [] }
  for (const version of ['3DSC1', '3DSC2']) {
    const p = decode(file(version, meta, [1, 2]))
    assert.equal(p.backdrops.length, 1)
    assert.equal(p.stage.get(1, 0, 0), 2)
    assert.deepEqual(p.scripts, version === '3DSC2' ? scripts : undefined)
  }
  const p = decode(file('3DSC2', meta, [1, 2]))
  new Editor(p).addBackdrop('Új')
  p.stage.set([0, 0, 0], 7)
  const restored = decode(encode(p).buffer)
  assert.equal(restored.backdrop.name, 'Új')
  assert.equal(restored.stage.get(0, 0, 0), 7)
  assert.equal(restored.backdrops[0].box.get(0, 0, 0), 1)
  const a = { name: 'A', size: meta.size }, b = { name: 'B', size: meta.size }
  for (const [activeBackdrop, backdrops] of [[2, [a, b]], [0, []], [0, [a, { ...b, name: 'a' }]],
    [0, [a, { ...b, size: [1, 2, 1] }]]]) {
    assert.throws(() => decode(file('3DSC3', { ...meta, activeBackdrop, backdrops }, [1, 2, 3, 4])))
  }
})

test('fast calls run nested ordinary loops in one frame, then restore regular scheduling', () => {
  const r = run(flag(call('fast'), repeat(3, count('slow'))),
    define('fast', true, call('child'), count('done')),
    define('child', false, repeat(8000, count('n'))),
    flag(repeat(4, count('other'))))
  assert.deepEqual(Object.fromEntries(r.global.variables), { n: 8000, done: 1, slow: 1, other: 1 })
  r.tick()
  assert.equal(r.global.variables.get('slow'), 2)
  assert.equal(r.global.variables.get('other'), 2)
  assert.throws(() => readProgram([stack({ op: 'flag', fast: true })]))
  assert.throws(() => readProgram([define('bad', 'true')]))
})

test('explicit waits, wait until and broadcast and wait suspend fast calls', () => {
  const r = run(flag(call('fast'), count('done')),
    define('fast', true, block('frames', 2), count('awake'), block('waitUntil', block('pressed', 'space')),
      block('sendWait', 'ready'), repeat(200, count('after'))),
    stack(block('receive', 'ready'), block('wait', 0), count('heard')))
  const vars = r.global.variables
  r.tick()
  assert.equal(vars.has('awake'), false)
  r.tick()
  assert.equal(vars.get('awake'), 1)
  r.tick()
  assert.equal(vars.has('heard'), false)
  r.tick({ keys: new Set(['Space']) })
  r.tick()
  assert.equal(vars.has('heard'), false)
  r.tick()
  assert.equal(vars.get('heard'), 1)
  assert.equal(vars.has('done'), false)
  r.tick()
  assert.equal(vars.get('after'), 200)
  assert.equal(vars.get('done'), 1)
})

test('fast loops yield safely and resume, including empty forever and large volume writes', () => {
  const r = run(flag(call('long'), count('done')), define('long', true, repeat(20000, count('n'))),
    flag(call('loop')), define('loop', true, { op: 'forever', body: [] }), flag(repeat(3, count('other'))))
  assert.ok(r.global.variables.get('n') > 0 && !r.global.variables.has('done'))
  assert.equal(r.global.variables.get('other'), 1)
  r.tick()
  assert.equal(r.global.variables.get('done'), 1)
  assert.equal(r.global.variables.get('n'), 20000)
  assert.equal(r.global.variables.get('other'), 2)
  const p = newProject('Big', [128, 128, 128], false)
  p.scripts = [flag(call('bulk'), count('done')),
    define('bulk', true, repeat(3, block('fill', 0, 0, 0, 127, 127, 127, '9')))]
  const bulk = new Runtime(p)
  bulk.tick()
  assert.equal(bulk.preview.stage.get(127, 127, 127), 9)
  assert.equal(bulk.global.variables.has('done'), false)
  bulk.tick()
  assert.equal(bulk.global.variables.get('done'), 1)
})
