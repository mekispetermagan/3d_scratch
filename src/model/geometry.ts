export type Vec = [number, number, number]
export type Axes = [Vec, Vec, Vec]
export const axes = [0, 1, 2] as const
export const identity = (): Axes => [[1, 0, 0], [0, 1, 0], [0, 0, 1]]
export const add = (a: Vec, b: Vec): Vec => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
export const scale = ([x, y, z]: Vec, k: number): Vec => [x * k, y * k, z * k]
export const sub = (a: Vec, b: Vec): Vec => add(a, scale(b, -1))
export const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
export const cross = ([x, y, z]: Vec, [a, b, c]: Vec): Vec => [y * c - z * b, z * a - x * c, x * b - y * a]
export const same = (a: Vec, b: Vec) => a.every((n, i) => n === b[i])
export const cellCenter = (v: Vec): Vec => add(v, [.5, .5, .5])
export const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n))
export const inside = (v: Vec, size: Vec) => v.every((n, i) => Number.isInteger(n) && n >= 0 && n < size[i])
export const volume = ([x, y, z]: Vec) => x * y * z

// Columns are the object's local unit axes in world coordinates.
export function rotate([a, b, c]: Axes, [x, y, z]: Vec): Vec {
  return add(add(scale(a, x), scale(b, y)), scale(c, z))
}

export function quarterTurn(basis: Axes, axis: number, sign: 1 | -1): Axes {
  return basis.map(v => {
    const next: Vec = [...v]
    const u = (axis + 1) % 3, w = (axis + 2) % 3
    next[u] = -sign * v[w] || 0
    next[w] = sign * v[u] || 0
    return next
  }) as Axes
}

export function validRotation([a, b, c]: Axes) {
  return [a, b, c].every(v => v.every(Number.isInteger) && dot(v, v) === 1) && same(cross(a, b), c)
}

export interface Bounds { min: Vec, max: Vec }
