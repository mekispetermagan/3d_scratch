import type { Block, Program, Stack } from './program.ts'

// Ordinary editable blocks, using the same program format as saved projects.
function animate(frames: number): Stack {
  return { x: 40, y: 460, blocks: [{ op: 'flag' }, { op: 'forever', body: [
    { op: 'next' }, { op: 'frames', args: [frames] },
  ] }] }
}

export const foxScripts: Program = [
  { x: 40, y: 45, blocks: [
    { op: 'flag' },
    { op: 'forever', body: [
      { op: 'repeat', args: [5], body: [
        { op: 'step', args: ['forward', 1] }, { op: 'frames', args: [4] },
      ] },
      { op: 'yaw', args: ['left'] },
    ] },
  ] },
  animate(4),
]

function circle(op: 'sin' | 'cos', centre: number): Block {
  return { op: 'add', args: [centre, { op: 'mul', args: [7,
    { op: 'math', args: [op, { op: 'mul', args: [{ op: 'frame' }, 2] }] },
  ] }] }
}

export const beeScripts: Program = [
  { x: 40, y: 45, blocks: [
    { op: 'flag' },
    { op: 'forever', body: [
      { op: 'setAxis', args: ['x', circle('cos', 71)] },
      { op: 'setAxis', args: ['z', circle('sin', 59)] },
    ] },
  ] },
  { ...animate(2), y: 400 },
  { x: 40, y: 690, blocks: [
    { op: 'key', args: ['space'] },
    { op: 'if', args: [{ op: 'not', args: [{ op: 'isClone' }] }], body: [
      { op: 'clone', args: ['myself'] },
    ] },
  ] },
  { x: 40, y: 955, blocks: [
    { op: 'cloned' },
    { op: 'repeat', args: [12], body: [
      { op: 'step', args: ['up', 1] },
      { op: 'change', args: ['x', { op: 'sub', args: [
        { op: 'mod', args: [{ op: 'cloneId' }, 3] }, 1,
      ] }] },
      { op: 'next' }, { op: 'frames', args: [2] },
    ] },
    { op: 'deleteClone' },
  ] },
]

const height: Block = { op: 'variable', args: ['local', 'y'] }
export const islandScripts: Program = [
  { x: 40, y: 45, blocks: [
    { op: 'key', args: ['b'] },
    { op: 'set', args: ['local', 'y', '10'] },
    { op: 'repeat', args: [12], body: [
      { op: 'write', args: [{ op: 'add', args: [height, 52] }, height, 48, '4'] },
      { op: 'increment', args: ['local', 'y', 1] },
      { op: 'frames', args: [3] },
    ] },
  ] },
]
