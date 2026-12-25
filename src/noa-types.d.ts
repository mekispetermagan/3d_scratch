// noa's declaration files reference two untyped transitive dependencies.
declare module 'events' {
  export class EventEmitter {
    on<T extends unknown[]>(event: string, callback: (...args: T) => void): this
  }
  export default EventEmitter
}
declare module 'ent-comp' {
  export default class ECS {
    removeComponent(id: number, name: string): void
  }
}
