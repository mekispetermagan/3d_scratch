import { add, scale, sub, clamp, cellCenter, axes, dot } from './geometry.ts'
import type { Bounds, Vec } from './geometry.ts'
import { spriteBounds } from './project.ts'
import type { VoxelBox, Sprite } from './project.ts'

export type Mode = 'orbit' | 'fly' | 'first' | 'follow'

export class Camera {
  mode: Mode = 'orbit'
  target: Vec = [0, 0, 0]
  distance = 1
  yaw = -.48
  pitch = .47
  aspect = 1.5
  fov = .72
  subject?: Sprite
  private limit = 512

  get forward(): Vec {
    const k = Math.cos(this.pitch)
    return [Math.sin(this.yaw) * k, -Math.sin(this.pitch), Math.cos(this.yaw) * k]
  }

  get right(): Vec {
    return [Math.cos(this.yaw), 0, -Math.sin(this.yaw)]
  }

  get up(): Vec {
    return [Math.sin(this.yaw) * Math.sin(this.pitch), Math.cos(this.pitch), Math.cos(this.yaw) * Math.sin(this.pitch)]
  }

  get eye(): Vec {
    return add(this.target, scale(this.forward, -this.distance))
  }

  ray(x: number, y: number): Vec {
    const k = Math.tan(this.fov / 2)
    const v = add(this.forward, add(scale(this.right, x * k * this.aspect), scale(this.up, y * k)))
    return scale(v, 1 / Math.hypot(...v))
  }

  orbit(box: VoxelBox, whole = false, sprite?: Sprite, keepAngle = false) {
    this.mode = 'orbit'
    this.subject = undefined
    this.limit = Math.hypot(...box.size) * 4 + 30
    if (!keepAngle) { this.yaw = -.52; this.pitch = .49 }
    const bounds = sprite ? spriteBounds(sprite) : whole ? null : box.occupied()
    const size = bounds ? add(sub(bounds.max, bounds.min), [1, 1, 1]) : box.size
    this.target = bounds ? cellCenter(scale(add(bounds.min, bounds.max), .5)) : scale(box.size, .5)
    // Leave room for the tool dock. When starting from empty space, aim at
    // the floor so that the very first click has a useful target.
    const empty = !bounds && !whole && !sprite
    const flat = size[1] < Math.max(size[0], size[2]) * .15
    if (empty) {
      this.pitch = .72
      this.target[1] = Math.min(size[1] * .22, size[2] * .25, size[0] * .45)
    } else if (flat && !keepAngle) this.pitch = .74
    else if (!sprite && bounds) this.target[1] -= Math.min(size[1] * .19, size[2] * .16)
    if (!bounds || sprite || flat) {
      this.distance = 4
      this.include(bounds ?? { min: [0, 0, 0], max: sub(size, [1, 1, 1]) })
    } else {
      const k = Math.tan(this.fov / 2)
      this.distance = Math.max(size[1] + .28 * size[2], (size[0] + size[2] * .36) / this.aspect,
        size[2] * .85) * .65 / k + 1
      this.distance = Math.max(6, this.distance)
    }
  }

  // Backdrops turn around the full stage center, which can move the entire
  // scene out of view. Back up only as far as the eight corners require.
  include(bounds: Bounds | null) {
    if (!bounds || this.mode !== 'orbit') return
    const { min, max } = bounds
    const k = Math.tan(this.fov / 2)
    for (const x of [min[0], max[0] + 1]) for (const y of [min[1], max[1] + 1]) for (const z of [min[2], max[2] + 1]) {
      const corner = sub([x, y, z], this.target)
      const width = Math.abs(dot(corner, this.right)) / (this.aspect * .88)
      const height = dot(corner, this.up)
      this.distance = Math.max(this.distance, Math.max(width, height / .81, -height / .71) / k - dot(corner, this.forward))
    }
  }

  fly(approach = false) {
    if (approach && this.mode === 'orbit') {
      this.distance = Math.min(this.distance, 22, Math.max(7, this.distance * .56))
    }
    this.mode = 'fly'
    this.subject = undefined
    this.target = this.eye
    this.distance = 0
  }

  attach(sprite: Sprite, mode: 'first' | 'follow') {
    this.mode = mode
    this.subject = sprite
    this.lastFacing = undefined
    this.pitch = mode === 'first' ? 0 : .28
    const { min, max } = spriteBounds(sprite)
    this.distance = mode === 'first' ? 0 : Math.max(6, Math.hypot(...sub(max, min)) * 1.6)
    this.track()
  }

  private lastFacing?: Vec

  track() {
    if (!this.subject) return
    const facing = this.subject.basis[2]
    if (facing !== this.lastFacing) {
      this.lastFacing = facing
      this.yaw = Math.atan2(-facing[0], -facing[2])
      if (this.mode === 'first') this.pitch = facing[1] * 1.565
    }
    const { min, max } = spriteBounds(this.subject)
    this.target = cellCenter(scale(add(min, max), .5))
    if (this.mode === 'first') this.target[1] += (max[1] - min[1]) * .25
  }

  look(dx: number, dy: number) {
    this.yaw += dx
    this.pitch = clamp(this.pitch + dy, -1.565, 1.565)
  }

  zoom(delta: number) {
    if (this.mode === 'orbit' || this.mode === 'follow')
      this.distance = clamp(this.distance * Math.exp(delta * .0015), .75, this.limit)
  }

  pan(x: number, y: number) {
    const v = add(scale(this.right, x), scale(this.up, y))
    this.target = add(this.target, scale(v, 2 * this.distance * Math.tan(this.fov / 2)))
  }

  move(right: number, up: number, forward: number, speed: number, size: Vec) {
    if (this.mode !== 'fly') return
    const dir = add(scale(this.right, right), add(scale(this.forward, forward), [0, up, 0]))
    const target = add(this.target, scale(dir, speed / Math.max(1, Math.hypot(...dir))))
    this.target = axes.map(i => clamp(target[i], -this.limit, size[i] + this.limit)) as Vec
  }
}
