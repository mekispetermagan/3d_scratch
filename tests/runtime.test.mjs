import test from 'node:test'
import assert from 'node:assert/strict'
import { example } from '../.local/test/model/example.js'
import { Editor } from '../.local/test/model/editor.js'
import { encode, decode } from '../.local/test/model/files.js'
import { makeCostume, makeSprite, newProject } from '../.local/test/model/project.js'
import { identity, validRotation, dot } from '../.local/test/model/geometry.js'
import { directionName, forward, point, turnLocal } from '../.local/test/model/script/orientation.js'
import { directions, vocabulary } from '../.local/test/model/script/vocabulary.js'
import { initial, readProgram } from '../.local/test/model/script/program.js'
import { Runtime, MAX_CLONES } from '../.local/test/model/script/runtime.js'

const block = (op, ...args) => args.length ? { op, args } : { op }
const stack = (...blocks) => ({ x: 10, y: 20, blocks })
const flag = (...body) => stack(block('flag'), ...body)
const forever = (...body) => ({ op: 'forever', body })
const variable = (key, scope = 'global') => block('variable', scope, key)
const set = (key, value, scope = 'global') => block('set', scope, key, value)
const add = (key, value = 1, scope = 'global') => block('increment', scope, key, value)
function project(...scripts) {
  const p = newProject('Test', [24, 24, 24], false)
  const actor = makeSprite('Pilot', [12, 12, 12], makeCostume('Day', [1, 1, 1]))
  actor.costumes[0].box.set([0, 0, 0], 9)
  actor.costumes.push(makeCostume('Night', [1, 1, 1]))
  actor.scripts = readProgram(scripts)
  p.sprites.push(actor)
  return p
}
function run(p, ticks = 1) {
  const r = new Runtime(p, () => .5)
  advance(r, ticks)
  return r
}
function advance(r, n) { for (let i = 0; i < n; i++) r.tick() }
const value = (r, key) => r.global.variables.get(key)

test('all 24 orientations, including every parallel and opposite up request', () => {
  const poses = new Map()
  for (const d of directions) for (const roof of directions) {
    const basis = point(identity(), d, roof)
    assert.ok(validRotation(basis))
    assert.equal(directionName(forward(basis)), d)
    if (d[1] !== roof[1]) assert.equal(directionName(basis[1]), roof)
    poses.set(JSON.stringify(basis), basis)
  }
  assert.equal(poses.size, 24)
  for (const basis of poses.values()) {
    for (const d of directions) {
      const goal = point(basis, d)
      assert.ok(validRotation(goal))
      assert.equal(directionName(forward(goal)), d)
      if (!dot(forward(goal), basis[1])) assert.deepEqual(goal[1], basis[1])
      assert.deepEqual(point(basis, d, d), goal)
      assert.deepEqual(point(basis, d, (d[0] === '+' ? '-' : '+') + d[1]), goal)
    }
    for (const [op, a, b] of [['yaw', 'left', 'right'], ['pitch', 'up', 'down'], ['roll', 'left', 'right']]) {
      const turned = turnLocal(basis, op, a)
      assert.ok(validRotation(turned))
      assert.deepEqual(turnLocal(turned, op, b), basis)
    }
  }
  const east = point(identity(), '+X', '+Y')
  assert.equal(directionName(point(east, '+Y')[1]), '-X')
  assert.equal(directionName(point(east, '-Y')[1]), '+X')
})

test('green flag order, simultaneous loops, immediate reads and 30 ticks per second', () => {
  const p = project(flag(forever(add('a'))), flag(forever(set('b', variable('a')))),
    flag(block('wait', 1), set('seconds', block('timer'))),
    flag(block('frames', 3), set('at', block('frame'))))
  p.scripts = [flag(set('a', '5'))]
  const r = run(p, 30)
  assert.equal(value(r, 'at'), 4)
  assert.equal(value(r, 'a'), 35)
  assert.equal(value(r, 'b'), 35)
  assert.equal(value(r, 'seconds'), undefined)
  r.tick()
  assert.equal(value(r, 'seconds'), 1)
  r.stop()
  advance(r, 10)
  assert.equal(r.frame, 31)
})

test('empty loops and recursive calls stay bounded, other scripts keep running', () => {
  const p = project(flag(forever()), flag(block('call', 'go', '1', '2')),
    stack(block('define', 'go'), block('call', 'go', '1', '2'), block('call', 'go', '1', '2')),
    flag(forever(add('active'))))
  const r = run(p, 60)
  assert.equal(value(r, 'active'), 60)
  r.stop()
})

test('edge-triggered key and click events distinguish held keys and targets', () => {
  const p = project(stack(block('key', 'up arrow'), add('taps')),
    stack(block('click'), add('sprite')), flag(forever({ op: 'if', args: [block('pressed', 'any')], body: [add('held')] })))
  p.scripts = [stack(block('click'), add('stage'))]
  const r = run(p)
  const keys = new Set(['ArrowUp'])
  r.tick({ keys, clicks: [r.preview.sprites[0]] })
  r.tick({ keys, clicks: [undefined] })
  assert.equal(value(r, 'taps'), 1)
  assert.equal(value(r, 'held'), 2)
  assert.equal(value(r, 'sprite'), 1)
  assert.equal(value(r, 'stage'), 1)
  r.tick()
  r.tick({ keys })
  assert.equal(value(r, 'taps'), 2)
})

test('local and world motion, orientation, costumes and terrain use the same actor API', () => {
  const p = project(flag(block('orient', '+X', '+X'), block('step', 'forward', 2),
    block('put', '3', 'forward'), set('ahead', block('nearby', 'forward')), block('erase', 'forward'),
    block('stamp'), set('overlap', block('terrain')), block('pitch', 'up'), block('change', 'z', -1),
    block('wear', 2), set('look', block('costumeName')), set('number', block('costume')),
    set('dir', block('direction')), set('roof', block('up')), block('goto', 200, 1, 1)))
  const r = run(p)
  assert.equal(r.frame, 1)
  assert.deepEqual(r.stage.actors[0].position, [14, 12, 11])
  assert.deepEqual(Object.fromEntries(r.global.variables),
    { ahead: 3, overlap: true, look: 'Night', number: 2, dir: '+Y', roof: '-X' })
  assert.equal(r.stage.read([14, 12, 12]), 9)
  assert.equal(r.stage.read([15, 12, 12]), 0)
  assert.equal(p.stage.get(14, 12, 12), 0)
})

test('clone starts next tick, inherits private data by value, deletes all its threads immediately', () => {
  const p = project(flag(set('v', '10', 'local'), block('append', 'a', 'local', 'bag'),
    block('clone', 'myself'), block('frames', 3), set('original', variable('v', 'local')),
    set('length', block('count', 'local', 'bag'))),
  stack(block('cloned'), add('v', 1, 'local'), block('append', 'b', 'local', 'bag'),
    set('length2', block('count', 'local', 'bag')), set('copy', variable('v', 'local')),
    set('id', block('cloneId')), set('is', block('isClone')), set('hit', block('touching', 'Pilot')),
    block('change', 'y', 2), block('frames', 1), block('deleteClone')),
  stack(block('cloned'), forever(add('alive'))))
  const r = run(p)
  assert.equal(r.cloneCount, 1)
  assert.equal(value(r, 'copy'), undefined)
  assert.equal(r.preview.sprites[0].costumes, r.preview.sprites[1].costumes)
  r.tick()
  assert.equal(r.preview.sprites[1].position[1], 14)
  assert.equal(r.preview.sprites[0].position[1], 12)
  advance(r, 2)
  assert.equal(r.cloneCount, 0)
  assert.deepEqual(Object.fromEntries(r.global.variables),
    { length2: 2, copy: 11, id: 1, is: true, hit: true, alive: 1, original: '10', length: 1 })
})

test('clone limit is enforced, stop removes clones and keep only records original poses', () => {
  const p = project(flag(forever(block('clone', 'myself'))), flag(block('change', 'x', 1)))
  const r = run(p, MAX_CLONES + 4)
  assert.equal(r.cloneCount, MAX_CLONES)
  const e = new Editor(p)
  r.stop()
  assert.equal(r.cloneCount, 0)
  assert.equal(e.keepPreview(r.preview), true)
  assert.equal(p.sprites.length, 1)
  assert.equal(p.sprites[0].position[0], 13)
  e.undo()
  assert.equal(p.sprites[0].position[0], 12)
})

test('broadcast and wait joins all receivers, including yielding ones', () => {
  const p = project(flag(block('sendWait', 'bell'), set('total', variable('calls'))),
    stack(block('receive', 'Bell'), block('frames', 3), add('calls')))
  p.scripts = [stack(block('receive', 'bell'), add('calls'))]
  const r = run(p, 4)
  assert.equal(value(r, 'calls'), 1)
  assert.equal(value(r, 'total'), undefined)
  advance(r, 2)
  assert.equal(value(r, 'total'), 2)
})

test('broadcasting every frame cannot starve the receiver', () => {
  const p = project(flag(forever(block('send', 'go'))), stack(block('receive', 'go'), add('calls')))
  assert.equal(value(run(p, 10), 'calls'), 9)
})

test('procedure arguments survive waits, stop this script exits nested calls', () => {
  const p = project(flag(block('call', 'Jump', '2', '3'), set('missed', 'yes')),
    stack(block('define', 'jump'), block('frames', 1),
      set('n', block('add', block('argument', 'A'), block('argument', 'B'))),
      { op: 'if', args: [block('eq', variable('n'), '5')], body: [block('stop', 'this script')] }))
  const r = run(p, 10)
  assert.equal(value(r, 'n'), 5)
  assert.equal(value(r, 'missed'), undefined)
})

test('one-based list editing, conditions, operators and invalid values are total', () => {
  const p = project(flag(block('append', 'x', 'global', 'bag'), block('insert', 'y', 1, 'global', 'bag'),
    block('replace', 2, 'global', 'bag', 'z'), block('remove', -1, 'global', 'bag'),
    set('first', block('item', 1, 'global', 'bag')), set('found', block('includes', 'global', 'bag', 'Z')),
    set('zero', block('div', 1, 0)), set('off', block('read', 50, -1, 1)), set('rng', block('random', 10, 1)),
    { op: 'until', args: [block('gt', variable('i'), '2')], body: [add('i')] },
    { op: 'ifElse', args: [block('lt', '4', '3')], body: [add('i')], otherwise: [block('clear', 'global', 'bag')] }))
  const r = run(p, 10)
  assert.deepEqual(Object.fromEntries(r.global.variables), { first: 'y', found: true, zero: 0, off: 0, rng: 6, i: 3 })
  assert.equal(r.global.list('bag').length, 0)
})

test('Pinebrook runs four concurrent flag stacks and both example keyboard events', () => {
  const p = example()
  const r = run(p, 1)
  assert.deepEqual(r.preview.sprites[0].position, [60, 10, 50])
  assert.equal(r.preview.sprites[1].active, 1)
  r.tick({ keys: new Set(['Space', 'KeyB']) })
  assert.equal(r.cloneCount, 1)
  advance(r, 44)
  assert.equal(r.cloneCount, 0)
  assert.equal(r.stage.read([73, 21, 48]), 4)
  assert.notDeepEqual(r.preview.sprites[1].position, p.sprites[1].position)
  advance(r, 54)
  assert.deepEqual(r.preview.sprites[0].position, p.sprites[0].position)
})

test('all block signatures round trip, old files remain readable and edits undo', () => {
  const blocks = Object.entries(vocabulary).map(([op, spec]) => stack(block(op, ...spec.slots.map(initial))))
  const program = readProgram(blocks)
  const p = project()
  const e = new Editor(p)
  e.setScripts(p, program)
  assert.equal(e.dirty, true)
  e.undo()
  assert.equal(p.scripts, undefined)
  e.redo()
  const bytes = encode(p)
  assert.deepEqual(decode(bytes.buffer).scripts, program)
  bytes[4] = 49
  assert.equal(decode(bytes.buffer).scripts, undefined)
})

test('rejects unknown instructions, invalid inputs, oversized stacks and script nesting', () => {
  for (const bad of [stack(block('eval')), stack(block('constructor')), stack(block('point', 'bad')),
    stack(block('yaw', 'up')), stack(block('wait', block('show'))), stack(block('not', block('x'))),
    stack(block('wait', 1), block('flag')), flag(forever(), block('next')), stack(...Array(301).fill(block('next')))]) {
    assert.throws(() => readProgram([bad]))
  }
  let nested = block('isClone')
  for (let i = 0; i < 50; i++) nested = block('not', nested)
  assert.throws(() => readProgram([stack(nested)]))
})

test('a detached stack runs by itself and clicked nested reporters use its target', () => {
  const p = project(flag(block('hide')))
  const r = new Runtime(p)
  assert.equal(r.inspect(0, block('add', block('x'), block('y'))), 24)
  assert.equal(r.inspect(-1, block('timer')), 0)
  r.startStack(0, stack(block('step', 'up', 2)))
  r.tick()
  assert.equal(r.inspect(0, block('y')), 14)
  assert.equal(r.stage.actors[0].visible, true)
})

test('connecting a reporter preserves the literal behind it across a file round trip', () => {
  const change = { ...block('change', 'x', block('costume')), defaults: { 1: 9 } }
  const p = project(flag(change))
  const restored = decode(encode(p).buffer)
  assert.deepEqual(restored.sprites[0].scripts[0].blocks[1], change)
  assert.equal(run(restored).stage.actors[0].position[0], 13)
  change.defaults[1] = 'invalid'
  assert.throws(() => project(flag(change)))
})

test('the stage can create a named clone that starts on the next tick', () => {
  const p = project(stack(block('cloned'), set('seen', block('cloneId'))))
  p.scripts = [flag(block('clone', 'Pilot'))]
  const r = run(p)
  assert.equal(value(r, 'seen'), undefined)
  r.tick()
  assert.equal(value(r, 'seen'), 1)
})

test('large terrain updates invalidate the whole preview and then resume incremental changes', () => {
  const { stage } = run(project())
  for (let i = 0; i < 2049; i++) stage.write([i % 24, Math.floor(i / 24) % 24, Math.floor(i / 576)], 9)
  assert.equal(stage.takeChanges(), null)
  stage.write([0, 0, 0], 4)
  assert.deepEqual(stage.takeChanges(), [[0, 0, 0]])
})

test('the Bee example uses clone IDs to split the swarm into three flight paths', () => {
  const r = run(example())
  const starts = []
  for (let i = 0; i < 3; i++) {
    r.tick({ pressed: new Set(['Space']) })
    starts.push(r.preview.sprites.at(-1).position[0])
  }
  r.tick()
  assert.equal(r.cloneCount, 3)
  assert.deepEqual(r.preview.sprites.slice(-3).map((s, i) => s.position[0] - starts[i]), [0, 1, -1])
})
