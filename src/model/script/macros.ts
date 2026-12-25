import type { Macro } from './stage.ts'

// Trusted local TypeScript. Each yield is a delay in seconds.
export const macros: Macro[] = [
  {
    name: 'Jump and spin',
    description: 'Jump, turn and switch costumes on the way down.',
    needsSprite: true,
    *run({ selected: actor }) {
      if (!actor) return
      actor.show()
      for (let jump = 0; jump < 3; jump++) {
        const start = actor.position
        for (let i = 0; i < 5; i++) {
          if (!actor.move([0, 1, 0])) break
          yield .075
        }
        actor.turn('y')
        actor.nextCostume()
        yield .2
        while (actor.position[1] > start[1]) {
          if (!actor.move([0, -1, 0])) break
          yield .07
        }
        yield .25
      }
    },
  },
  {
    name: 'Square patrol',
    description: 'Walk a square using local directions. Step back if the way is blocked.',
    needsSprite: true,
    *run({ selected: actor }) {
      if (!actor) return
      actor.show()
      for (let side = 0; side < 4; side++) {
        for (let i = 0; i < 6; i++) {
          if (!actor.step('forward')) break
          if (actor.touchingTerrain()) {
            actor.step('back')
            break
          }
          actor.nextCostume()
          yield .17
        }
        actor.turn('y')
        yield .26
      }
    },
  },
  {
    name: 'Rainbow arch',
    description: 'Build a rainbow above the scene, one column at a time.',
    *run(stage) {
      const [width, height, depth] = stage.size
      const x = Math.floor((width - 1) / 2), z = Math.floor(depth * .58)
      const radius = Math.min(20, x - 1, Math.floor(height / 2))
      const colors = [23, 19, 20, 29, 31, 35, 34]
      if (radius < 1) { stage.write([x, height - 1, z], colors[0]); return }
      function topAt(column: number) {
        let ground = height - 1
        while (ground > 0 && !stage.read([column, ground, z])) ground--
        return ground
      }
      const base = Math.min(Math.min(topAt(x - radius), topAt(x + radius)) + 1, height - radius - 1)
      for (let dx = -radius; dx <= radius; dx++) {
        for (let dy = 0; dy <= radius; dy++) {
          const band = radius - Math.round(Math.hypot(dx, dy))
          const p: [number, number, number] = [x + dx, base + dy, z]
          if (band >= 0 && band < colors.length && !stage.read(p)) stage.write(p, colors[band])
        }
        yield .065
      }
    },
  },
  {
    name: 'Pilot a sprite',
    description: 'Steer with the arrow keys. Page Up and Page Down change altitude.',
    controls: '↑ ↓ move · ← → turn · PgUp / PgDn fly',
    needsSprite: true,
    *run(stage) {
      const actor = stage.selected
      if (!actor) return
      actor.show()
      while (true) {
        const turn = stage.keyPressed('ArrowRight') ? 1 : stage.keyPressed('ArrowLeft') ? -1 : 0
        if (turn && actor.turn('y', turn) && actor.touchingTerrain()) {
          actor.turn('y', turn === 1 ? -1 : 1)
        }
        const start = actor.position
        if (stage.keyPressed('PageUp')) actor.move([0, 1, 0])
        else if (stage.keyPressed('PageDown')) actor.move([0, -1, 0])
        else if (stage.keyPressed('ArrowUp')) actor.step('forward')
        else if (stage.keyPressed('ArrowDown')) actor.step('back')
        if (actor.touchingTerrain()) actor.goTo(start)
        yield .13
      }
    },
  },
]
