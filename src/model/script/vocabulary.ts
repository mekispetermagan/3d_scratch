// The same descriptions drive the palette and the on-disk validator. No
// workspace IDs, DOM objects or library-specific serialization enter a project.
export const directions = ['+X', '-X', '+Y', '-Y', '+Z', '-Z'] as const
const relative = ['forward', 'back', 'left', 'right', 'up', 'down']
const nearby = ['here', ...relative]
const axis = ['x', 'y', 'z']
const scope = ['global', 'local']
const keys = ['space', 'up arrow', 'down arrow', 'left arrow', 'right arrow', 'enter',
  ...'abcdefghijklmnopqrstuvwxyz0123456789', 'any']
export const keyCodes = new Map(keys.map(k => [k, k.length === 1
  ? (/\d/.test(k) ? 'Digit' : 'Key') + k.toUpperCase()
  : k.endsWith(' arrow') ? 'Arrow' + k[0].toUpperCase() + k.slice(1, -6)
  : k[0].toUpperCase() + k.slice(1)]))

// Scalars describe editable sockets, arrays are fixed menus. Named fields are
// literal identifiers. Menu sockets can also accept a computed reporter.
export type Slot = number | string | false | readonly string[] | { field: string } |
  { menu: 'direction' | 'material' | 'target' | 'source' | 'backdrop', initial: string }
const field = (name: string) => ({ field: name })
const facing: Slot = { menu: 'direction', initial: '-Z' }
const up: Slot = { menu: 'direction', initial: '+Y' }
const material: Slot = { menu: 'material', initial: '1' }
const variable = field('score'), list = field('items'), message = field('start'), procedure = field('jump')
type Shape = 'hat' | 'command' | 'end' | 'number' | 'string' | 'boolean'
function group(category: string, sprite = false) {
  return (shape: Shape, label: string, ...slots: Slot[]) => ({ category, sprite, shape, label, slots })
}
const motion = group('Motion', true), looks = group('Looks', true)
const scene = group('Looks')
const events = group('Events'), control = group('Control'), clones = group('Control', true)
const sensing = group('Sensing'), contact = group('Sensing', true)
const op = group('Operators'), data = group('Variables'), lists = group('Lists')
const voxels = group('Voxels'), build = group('Voxels', true), custom = group('My Blocks')

export const vocabulary = {
  step: motion('command', 'move %1 %2 steps', relative, 1),
  yaw: motion('command', 'turn %1 90°', ['right', 'left']),
  pitch: motion('command', 'tilt %1 90°', ['up', 'down']),
  roll: motion('command', 'roll %1 90°', ['right', 'left']),
  point: motion('command', 'point in direction %1', facing),
  orient: motion('command', 'point %1 with up direction %2', facing, up),
  goto: motion('command', 'go to x %1 y %2 z %3', 64, 16, 64),
  change: motion('command', 'change %1 by %2', axis, 1),
  setAxis: motion('command', 'set %1 to %2', axis, 10),
  x: motion('number', 'x position'),
  y: motion('number', 'y position'),
  z: motion('number', 'z position'),
  direction: motion('string', 'direction'),
  up: motion('string', 'up direction'),
  vector: motion('string', 'direction %1', directions),
  next: looks('command', 'next costume'),
  wear: looks('command', 'switch costume to %1', 1),
  show: looks('command', 'show'),
  hide: looks('command', 'hide'),
  costume: looks('number', 'costume number'),
  costumeName: looks('string', 'costume name'),
  backdrop: scene('command', 'switch backdrop to %1', { menu: 'backdrop', initial: 'Backdrop 1' }),
  nextBackdrop: scene('command', 'next backdrop'),
  backdropInfo: scene('string', 'backdrop %1', ['number', 'name']),
  flag: events('hat', 'when green flag clicked'),
  key: events('hat', 'when %1 key pressed', keys),
  click: events('hat', 'when clicked'),
  onBackdrop: events('hat', 'when backdrop switches to %1', field('Backdrop 1')),
  receive: events('hat', 'when I receive %1', message),
  send: events('command', 'broadcast %1', 'start'),
  sendWait: events('command', 'broadcast %1 and wait', 'start'),
  wait: control('command', 'wait %1 seconds', 1),
  frames: control('command', 'wait %1 frames', 1),
  repeat: control('command', 'repeat %1', 10),
  forever: control('end', 'forever'),
  if: control('command', 'if %1', false),
  ifElse: control('command', 'if %1 else', false),
  until: control('command', 'repeat until %1', false),
  waitUntil: control('command', 'wait until %1', false),
  stop: control('end', 'stop %1', ['this script', 'all']),
  frame: control('number', 'frame number'),
  clone: control('command', 'create clone of %1', { menu: 'source', initial: 'myself' }),
  cloned: clones('hat', 'when I start as a clone'),
  deleteClone: clones('end', 'delete this clone'),
  cloneId: clones('number', 'clone ID'),
  isClone: clones('boolean', 'am I a clone?'),
  pressed: sensing('boolean', 'key %1 pressed?', keys),
  touching: contact('boolean', 'touching %1?', { menu: 'target', initial: 'any sprite' }),
  terrain: contact('boolean', 'touching terrain?'),
  edge: contact('boolean', 'touching edge?'),
  timer: sensing('number', 'timer'),
  reset: sensing('command', 'reset timer'),
  add: op('number', '%1 + %2', 1, 1),
  sub: op('number', '%1 − %2', 1, 1),
  mul: op('number', '%1 × %2', 2, 3),
  div: op('number', '%1 / %2', 10, 2),
  random: op('number', 'pick random %1 to %2', 1, 10),
  lt: op('boolean', '%1 < %2', '', '50'),
  eq: op('boolean', '%1 = %2', '', '50'),
  gt: op('boolean', '%1 > %2', '', '50'),
  and: op('boolean', '%1 and %2', false, false),
  or: op('boolean', '%1 or %2', false, false),
  not: op('boolean', 'not %1', false),
  join: op('string', 'join %1 %2', 'hello ', 'world'),
  letter: op('string', 'letter %1 of %2', 1, 'apple'),
  length: op('number', 'length of %1', 'apple'),
  contains: op('boolean', '%1 contains %2?', 'apple', 'a'),
  mod: op('number', '%1 mod %2', 10, 3),
  round: op('number', 'round %1', 3.14),
  math: op('number', '%1 of %2', ['abs', 'floor', 'ceiling', 'sqrt', 'sin', 'cos', 'tan', 'asin', 'acos', 'atan', 'ln', 'log', 'e ^', '10 ^'], 9),
  variable: data('string', '%1 %2', scope, variable),
  set: data('command', 'set %1 %2 to %3', scope, variable, '0'),
  increment: data('command', 'change %1 %2 by %3', scope, variable, 1),
  append: lists('command', 'add %1 to %2 %3', 'thing', scope, list),
  remove: lists('command', 'delete %1 of %2 %3', 1, scope, list),
  clear: lists('command', 'delete all of %1 %2', scope, list),
  insert: lists('command', 'insert %1 at %2 of %3 %4', 'thing', 1, scope, list),
  replace: lists('command', 'replace item %1 of %2 %3 with %4', 1, scope, list, 'thing'),
  item: lists('string', 'item %1 of %2 %3', 1, scope, list),
  count: lists('number', 'length of %1 %2', scope, list),
  includes: lists('boolean', '%1 %2 contains %3?', scope, list, 'thing'),
  put: build('command', 'place %1 %2', material, nearby),
  erase: build('command', 'remove voxel %1', nearby),
  nearby: build('number', 'voxel %1', nearby),
  solid: build('boolean', 'voxel %1 occupied?', nearby),
  stamp: build('command', 'stamp costume'),
  write: voxels('command', 'set voxel x %1 y %2 z %3 to %4', 1, 1, 1, material),
  fill: voxels('command', 'fill box from x %1 y %2 z %3 to x %4 y %5 z %6 with %7', 0, 0, 0, 4, 4, 4, material),
  read: voxels('number', 'voxel at x %1 y %2 z %3', 1, 1, 1),
  material: voxels('number', 'material %1', material),
  size: voxels('number', 'stage %1', ['width', 'height', 'depth']),
  define: custom('hat', 'define %1 with inputs A and B', procedure),
  call: custom('command', 'run %1 with %2 and %3', procedure, '1', '0'),
  argument: custom('string', 'input %1', ['A', 'B']),
}
export type Op = keyof typeof vocabulary
export const hasBody = (op: Op) => ['repeat', 'forever', 'if', 'ifElse', 'until'].includes(op)
export function isReporter(op: Op) {
  return ['boolean', 'number', 'string'].includes(vocabulary[op].shape)
}
