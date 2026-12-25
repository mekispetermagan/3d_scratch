import { cross, dot, same } from '../geometry.ts'
import type { Axes, Vec } from '../geometry.ts'
import { directions } from './vocabulary.ts'

const units: Vec[] = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]
const opposite = ([x, y, z]: Vec): Vec => [-x || 0, -y || 0, -z || 0]
const unit = (value: string) => units[directions.findIndex(d => d === value.trim().toUpperCase())]
export const directionName = (v: Vec) => directions[units.findIndex(u => same(v, u))]
export const forward = (basis: Axes) => opposite(basis[2])

// Local +X is left, +Y is up and -Z is forward. Reconstruct the third
// perpendicular axis instead of storing independent, possibly invalid angles.
function pose(front: Vec, up: Vec): Axes {
  return [cross(front, up).map(n => n || 0) as Vec, up, opposite(front)]
}

export function point(basis: Axes, direction: string, roof = '') {
  const front = unit(direction)
  if (!front) return basis
  const requested = unit(roof)
  if (requested && !dot(front, requested)) return pose(front, requested)
  const tilt = dot(front, basis[1])
  return pose(front, tilt === 1 ? basis[2] : tilt === -1 ? forward(basis) : basis[1])
}

export function turnLocal(basis: Axes, action: 'yaw' | 'pitch' | 'roll', way: string) {
  const [left, up, back] = basis
  const front = forward(basis)
  switch (action) {
    case 'yaw': return pose(way === 'left' ? left : opposite(left), up)
    case 'pitch': return way === 'up' ? pose(up, back) : pose(opposite(up), front)
    case 'roll': return pose(front, way === 'left' ? left : opposite(left))
  }
}
