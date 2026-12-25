import { name, number, position, storage } from './values.ts'
import type { Environment, Subject } from './values.ts'
import type { Value } from './program.ts'
import type { Op } from './vocabulary.ts'
import type { Actor } from './stage.ts'

// Commands with no scheduling effect. Block coordinates round to cells,
// costumes and list indices count from one. Out-of-range edits do nothing.
export function execute(op: Op, args: Value[], env: Environment, self: Subject) {
  const { actor } = self
  const [a, b, c, d] = args
  const data = (scope: Value) => storage(env, self, scope)
  const id = (v: Value) => Math.round(number(v))
  const i = Math.floor(number(a)) - 1
  switch (op) {
    case 'step': actor?.step(a as Parameters<Actor['step']>[0], id(b)); break
    case 'yaw': case 'pitch': case 'roll': actor?.rotateLocal(op, String(a)); break
    case 'point': case 'orient': actor?.point(String(a), String(b ?? '')); break
    case 'goto': actor?.goTo(position(args)); break
    case 'change': case 'setAxis': {
      if (!actor) return
      const p = actor.position
      const axis = 'xyz'.indexOf(String(a))
      p[axis] = id(b) + (op === 'change' ? p[axis] : 0)
      actor.goTo(p)
      break
    }
    case 'wear': actor?.wear(Math.round(number(a)) - 1); break
    case 'next': actor?.nextCostume(); break
    case 'show': actor?.show(); break
    case 'hide': actor?.hide(); break
    case 'reset': env.timerStart = env.frame; break
    case 'fill': env.stage.fill(position(args), position(args.slice(3)), id(args[6])); break
    case 'write': env.stage.write(position(args), id(d)); break
    case 'put': if (actor) env.stage.write(actor.nearby(String(b)), id(a)); break
    case 'erase': if (actor) env.stage.write(actor.nearby(String(a)), 0); break
    case 'stamp': actor?.stamp(); break
    case 'set': data(a).variables.set(name(b), c); break
    case 'increment': {
      const vars = data(a).variables
      vars.set(name(b), number(number(vars.get(name(b)) ?? 0) + number(c)))
      break
    }
    case 'append': {
      const list = data(b).list(c)
      if (list.length < 10000) list.push(a)
      break
    }
    case 'insert': {
      const list = data(c).list(d), index = Math.floor(number(b)) - 1
      if (index >= 0 && index <= list.length && list.length < 10000) list.splice(index, 0, a)
      break
    }
    case 'clear': data(a).list(b).length = 0; break
    case 'remove': if (i >= 0) data(b).list(c).splice(i, 1); break
    case 'replace': {
      const list = data(b).list(c)
      if (i >= 0 && i < list.length) list[i] = d
      break
    }
  }
}
