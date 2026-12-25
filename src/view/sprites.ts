import { Mesh } from '@babylonjs/core/Meshes/mesh'
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData'
import { Texture } from '@babylonjs/core/Materials/Textures/texture'
import { Color3 } from '@babylonjs/core/Maths/math.color'
import { Matrix, Quaternion } from '@babylonjs/core/Maths/math.vector'
import type { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial'
import type { Engine } from 'noa-engine'
import { axes, sub, cellCenter, same } from '../model/geometry.ts'
import type { Vec } from '../model/geometry.ts'
import { current } from '../model/project.ts'
import type { Sprite, Costume } from '../model/project.ts'
import { palette } from '../model/palette.ts'
import { tile } from './tiles.ts'

class Geometry {
  positions: number[] = []
  indices: number[] = []
  normals: number[] = []
  colors: number[] = []
  uvs: number[] = []

  face(p: Vec, axis: number, sign: number, color: Color3) {
    const start = this.positions.length / 3
    const u = axis === 0 ? 2 : 0
    const v = 3 - axis - u
    const normal: Vec = [0, 0, 0]
    normal[axis] = sign
    for (const [a, b] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
      const q: Vec = [...p]
      q[axis] += sign * .5
      q[u] += a - .5
      q[v] += b - .5
      this.positions.push(...q)
      this.uvs.push(a, 1 - b)
      this.normals.push(...normal)
      this.colors.push(color.r, color.g, color.b, 1)
    }
    const order = sign === (axis === 2 ? -1 : 1) ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]
    for (const i of order) this.indices.push(start + i)
  }
}

const colors = palette.map(m => Color3.FromHexString(m.color))
const white = Color3.White()

function surfaces(costume: Costume) {
  const box = costume.box
  const groups = new Map<number, Geometry>()
  const [w, h, d] = box.size
  for (let x = 0; x < w; x++) for (let y = 0; y < h; y++) for (let z = 0; z < d; z++) {
    const id = box.get(x, y, z)
    if (!id) continue
    const p = sub([x, y, z], costume.origin)
    for (const i of axes) for (const sign of [-1, 1]) {
      const neighbor: Vec = [x, y, z]
      neighbor[i] += sign
      if (box.get(...neighbor)) continue
      const tex = id === 1 ? (i !== 1 ? -1 : sign === 1 ? 1 : 2) : palette[id].pattern ? id : 0
      if (!groups.has(tex)) groups.set(tex, new Geometry())
      groups.get(tex)!.face(p, i, sign, tex ? white : colors[id])
    }
  }
  return groups
}

interface Model { costume: Costume, origin: Vec, revision: number, meshes: Mesh[] }

export class Sprites {
  private noa: Engine
  private models = new Map<Sprite, Model>()
  private materials = new Map<number, StandardMaterial>()

  constructor(noa: Engine) {
    this.noa = noa
  }

  private build(costume: Costume, shared?: Model): Model {
    const rendering = this.noa.rendering
    // Clones share vertex/index buffers, while visibility and transforms
    // belong to independent meshes registered with noa.
    if (shared) {
      const meshes = shared.meshes.map(source => {
        const mesh = new Mesh('clone', rendering.scene)
        source.geometry!.applyToMesh(mesh)
        mesh.material = source.material
        rendering.addMeshToScene(mesh, false)
        return mesh
      })
      return { ...shared, meshes }
    }
    const meshes: Mesh[] = []
    for (const [tex, geometry] of surfaces(costume)) {
      let material = this.materials.get(tex)
      if (!material) {
        material = rendering.makeStandardMaterial('costume-' + tex)
        if (tex) material.diffuseTexture = new Texture(tile(tex), rendering.scene, true, false, Texture.NEAREST_SAMPLINGMODE)
        this.materials.set(tex, material)
      }
      const mesh = new Mesh('costume', rendering.scene)
      const vertices = Object.assign(new VertexData(), geometry)
      vertices.applyToMesh(mesh)
      mesh.material = material
      rendering.addMeshToScene(mesh, false)
      meshes.push(mesh)
    }
    return { costume, origin: [...costume.origin], revision: costume.box.revision, meshes }
  }

  sync(sprites: Sprite[], hidden?: Sprite) {
    const present = new Set(sprites)
    const sources = new Map<Costume, Model>()
    for (const [s, m] of this.models) {
      if (!present.has(s) || m.costume !== current(s) || m.revision !== current(s).box.revision ||
        !same(m.origin, current(s).origin)) {
        for (const mesh of m.meshes) mesh.dispose()
        this.models.delete(s)
      } else sources.set(m.costume, m)
    }
    for (const s of sprites) {
      if (!this.models.has(s)) {
        const costume = current(s)
        const model = this.build(costume, sources.get(costume))
        this.models.set(s, model)
        sources.set(costume, model)
      }
      const [a, b, c] = s.basis
      const rotation = Quaternion.FromRotationMatrix(Matrix.FromValues(...a, 0, ...b, 0, ...c, 0, 0, 0, 0, 1))
      for (const mesh of this.models.get(s)!.meshes) {
        mesh.setEnabled(s.visible && s !== hidden)
        mesh.position.set(...cellCenter(s.position))
        mesh.rotationQuaternion = rotation
      }
    }
  }
}
