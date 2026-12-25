import type { Vec } from '../geometry.ts'
import type { Block, Input, Value } from './program.ts'
import type { Actor, Stage } from './stage.ts'
import { keyCodes } from './vocabulary.ts'

export const FPS = 30
export const number = (v: Value) => Number.isFinite(Number(v)) ? Number(v) : 0
export const truth = (v: Value) => !!v && v !== '0' && String(v).toLowerCase() !== 'false'
export const name = (v: Value) => String(v).trim().toLowerCase()
export const position = (values: Value[]) => values.slice(0, 3).map(v => Math.round(number(v))) as Vec
const bounded = (value: Value) => typeof value === 'string' ? value.slice(0, 1024)
  : typeof value === 'number' ? number(value) : value

function compare(a: Value, b: Value) {
  if (String(a).trim() && String(b).trim() && Number.isFinite(+a) && Number.isFinite(+b)) return +a - +b
  const x = String(a).toLowerCase(), y = String(b).toLowerCase()
  return x === y ? 0 : x < y ? -1 : 1
}

export class Data {
  variables = new Map<string, Value>()
  lists = new Map<string, Value[]>()

  copy() {
    const data = new Data()
    data.variables = new Map(this.variables)
    for (const [k, list] of this.lists) data.lists.set(k, list.slice())
    return data
  }

  list(key: Value) {
    const id = name(key)
    if (!this.lists.has(id)) this.lists.set(id, [])
    return this.lists.get(id)!
  }
}

export interface Subject {
  actor?: Actor
  cloneId: number
  local: Data
}

export interface Environment {
  stage: Stage
  global: Data
  frame: number
  timerStart: number
  random: () => number
  touching: (self: Subject, other: string) => boolean
  anyKey: boolean
}

export function storage(env: Environment, self: Subject, scope: Value) {
  return scope === 'local' ? self.local : env.global
}

export function evaluate(input: Input, env: Environment, self: Subject, params: Value[]): Value {
  if (typeof input !== 'object') return input
  const args = inputs(input, env, self, params)
  return bounded(report(input, args, env, self, params))
}

export function inputs(b: Block, env: Environment, self: Subject, params: Value[]) {
  return b.args?.map(v => evaluate(v, env, self, params)) ?? []
}

function report(block: Block, values: Value[], env: Environment, self: Subject, params: Value[]): Value {
  const { actor } = self
  const { stage } = env
  const [a, b, c] = values
  const x = number(a), y = number(b)
  const data = (scope: Value) => storage(env, self, scope)
  switch (block.op) {
    case 'x': case 'y': case 'z': return actor?.position['xyz'.indexOf(block.op)] ?? 0
    case 'direction': return actor?.direction ?? '-Z'
    case 'up': return actor?.up ?? '+Y'
    case 'vector': return a
    case 'costume': return actor ? actor.costume + 1 : 0
    case 'costumeName': return actor?.costumeName ?? ''
    case 'backdropInfo': return a === 'name' ? stage.backdropName : stage.backdropNumber
    case 'frame': return env.frame
    case 'timer': return Math.max(0, env.frame - env.timerStart) / FPS
    case 'cloneId': return self.cloneId
    case 'isClone': return !!self.cloneId
    case 'pressed': return a === 'any' ? env.anyKey : stage.keyPressed(keyCodes.get(String(a)) ?? '')
    case 'edge': return actor?.atEdge() ?? false
    case 'terrain': return actor?.touchingTerrain() ?? false
    case 'touching': return env.touching(self, name(a))
    case 'material': return x
    case 'read': return stage.read(position(values)) ?? 0
    case 'size': return stage.size[['width', 'height', 'depth'].indexOf(String(a))]
    case 'nearby': case 'solid': {
      const id = actor ? stage.read(actor.nearby(String(a))) ?? 0 : 0
      return block.op === 'solid' ? id !== 0 : id
    }
    case 'variable': return data(a).variables.get(name(b)) ?? 0
    case 'item': return data(b).list(c)[Math.floor(x) - 1] ?? ''
    case 'count': return data(a).list(b).length
    case 'includes': return data(a).list(b).some(v => !compare(c, v))
    case 'argument': return params[a === 'A' ? 0 : 1] ?? 0
    case 'add': return x + y
    case 'sub': return x - y
    case 'mul': return x * y
    case 'div': return x / y
    case 'mod': return (x % y + y) % y
    case 'round': return Math.round(x)
    case 'random': {
      const min = Math.min(x, y), range = Math.abs(x - y)
      return min + (Number.isInteger(x) && Number.isInteger(y)
        ? Math.floor(env.random() * (range + 1)) : env.random() * range)
    }
    case 'lt': return compare(a, b) < 0
    case 'gt': return compare(a, b) > 0
    case 'eq': return compare(a, b) === 0
    case 'and': return truth(a) && truth(b)
    case 'or': return truth(a) || truth(b)
    case 'not': return !truth(a)
    case 'join': return String(a) + String(b)
    case 'letter': return String(b).charAt(Math.floor(x) - 1)
    case 'length': return String(a).length
    case 'contains': return String(a).toLowerCase().includes(String(b).toLowerCase())
    case 'math': return math(String(a), y)
    default: return 0
  }
}

function math(op: string, n: number) {
  const rad = Math.PI / 180
  switch (op) {
    case 'abs': return Math.abs(n)
    case 'floor': return Math.floor(n)
    case 'ceiling': return Math.ceil(n)
    case 'sqrt': return Math.sqrt(n)
    case 'sin': return Math.sin(n * rad)
    case 'cos': return Math.cos(n * rad)
    case 'tan': return Math.tan(n * rad)
    case 'asin': return Math.asin(n) / rad
    case 'acos': return Math.acos(n) / rad
    case 'atan': return Math.atan(n) / rad
    case 'ln': return Math.log(n)
    case 'log': return Math.log10(n)
    case 'e ^': return Math.exp(n)
    case '10 ^': return 10 ** n
    default: return 0
  }
}
