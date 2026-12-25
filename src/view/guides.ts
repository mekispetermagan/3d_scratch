import { CreateLineSystem } from '@babylonjs/core/Meshes/Builders/linesBuilder'
import { Vector3 } from '@babylonjs/core/Maths/math.vector'
import { Color3 } from '@babylonjs/core/Maths/math.color'
import type { LinesMesh } from '@babylonjs/core/Meshes/linesMesh'
import type { Engine } from 'noa-engine'
import { add, axes, scale, sub } from '../model/geometry.ts'
import type { Vec } from '../model/geometry.ts'
import { spriteBounds } from '../model/project.ts'
import type { Sprite, VoxelBox } from '../model/project.ts'

function outline(from: Vec, to: Vec) {
  const edges: Vec[][] = []
  for (const i of axes) for (const high of [false, true]) for (const far of [false, true]) {
    const p: Vec = [...from]
    const u = (i + 1) % 3, v = (i + 2) % 3
    if (high) p[u] = to[u]
    if (far) p[v] = to[v]
    const q: Vec = [...p]
    q[i] = to[i]
    edges.push([p, q])
  }
  return edges
}

export class Guides {
  private objects = new Map<string, { key: string, mesh: LinesMesh }>()
  private noa: Engine

  constructor(noa: Engine) { this.noa = noa }

  private draw(name: string, key: string, lines: () => Vec[][], color: string, alpha: number) {
    const old = this.objects.get(name)
    if (old?.key === key) return
    old?.mesh.dispose()
    this.objects.delete(name)
    if (!key) return
    const mesh = CreateLineSystem(name, {
      lines: lines().map(line => line.map(p => new Vector3(...p))),
    }, this.noa.rendering.scene)
    mesh.color = Color3.FromHexString(color)
    mesh.alpha = alpha
    this.noa.rendering.addMeshToScene(mesh, false)
    this.objects.set(name, { key, mesh })
  }

  update(box: VoxelBox, grid: boolean, edges: boolean, selected: Sprite | null, origin?: Vec) {
    const [w, , d] = box.size
    // Keep the grid visible when the stage starts with a solid ground layer.
    const y = !origin && box.get(0, 0, 0) && box.get(w - 1, 0, d - 1) ? 1.01 : 0
    this.draw('floor', grid ? box.size.join() + '/' + y : '', () => {
      const lines: Vec[][] = []
      for (let x = 0; x <= w; x++) lines.push([[x, y, 0], [x, y, d]])
      for (let z = 0; z <= d; z++) lines.push([[0, y, z], [w, y, z]])
      return lines
    }, '#376997', .34)
    this.draw('bounds', edges ? box.size.join() : '', () => outline([0, 0, 0], box.size), '#226691', .63)
    const b = selected && selected.visible ? spriteBounds(selected) : undefined
    this.draw('selection', b ? b.min.join() + '|' + b.max.join() : '', () => {
      const pad = scale([1, 1, 1], .07)
      return outline(sub(b!.min, pad), add(b!.max, [1.07, 1.07, 1.07]))
    }, '#fffbdc', 1)
    this.draw('pivot', origin ? origin.join() : '', () =>
      outline(sub(origin!, [.03, .03, .03]), add(origin!, [1.03, 1.03, 1.03])), '#ff496b', 1)
  }

  target(cell?: Vec) {
    this.draw('target', cell ? cell.join() : '', () =>
      outline(sub(cell!, [.014, .014, .014]), add(cell!, [1.014, 1.014, 1.014])), '#ffffff', 1)
  }
}
