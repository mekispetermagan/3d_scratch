import { Engine } from 'noa-engine'
import { Camera } from '../model/camera.ts'
import { side } from './chunks.ts'
import { Terrain } from './terrain.ts'
import { Sprites } from './sprites.ts'

export class Viewport {
  readonly noa: Engine
  readonly camera = new Camera()
  readonly terrain: Terrain
  readonly sprites: Sprites
  frame?: (dt: number) => void

  constructor(host: HTMLElement) {
    const noa = this.noa = new Engine({
      domElement: host, chunkSize: side, manuallyControlChunkLoading: true,
      playerStart: [2, 2, 2], playerShadowComponent: false, bindings: {},
      originRebaseDistance: 1e6, stickyPointerLock: false, sensitivityMult: 0,
      blockTestDistance: 0, skipDefaultHighlighting: true,
      clearColor: [0, 0, 0, 0], ambientColor: [.62, .65, .74], lightDiffuse: [.58, .54, .42],
      lightVector: [.5, -1, .72], AOmultipliers: [.94, .83, .68], preserveDrawingBuffer: false,
    })
    // Keep the physics player parked in the first chunk. Only the camera flies.
    noa.ents.getPhysicsBody(noa.playerEntity)!.gravityMultiplier = 0
    noa.ents.removeComponent(noa.camera.cameraTarget, 'followsEntity')
    noa.rendering.camera.minZ = .05
    noa.rendering.camera.fov = this.camera.fov
    this.terrain = new Terrain(noa)
    this.sprites = new Sprites(noa)
    const resize = () => {
      noa.rendering.resize()
      this.camera.aspect = host.clientWidth / Math.max(1, host.clientHeight)
    }
    new ResizeObserver(resize).observe(host)
    resize()
    noa.on('beforeRender', (dt: number) => {
      this.frame?.(Math.min(100, dt))
      noa.camera.heading = this.camera.yaw
      noa.camera.pitch = this.camera.pitch
      noa.entities.setPosition(noa.camera.cameraTarget, this.camera.eye)
    })
  }

}
