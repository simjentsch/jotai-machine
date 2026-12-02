# jotai-machine

A simple state machine based on Jotai atoms.

## Actor API

`createActor` wraps a machine in a store-scoped actor so consumers don't have to
hand-roll subscriptions or derive "is it in state X".

```ts
import { atom, createStore } from 'jotai/vanilla'
import { createActor, createMachine } from 'jotai-machine'

const machine = createMachine(
  'idling',
  {
    idling: { SPEED_UP: 'slow' },
    slow: { SPEED_UP: 'fast', SLOW_DOWN: 'idling' },
    fast: { SLOW_DOWN: 'slow' },
  },
  { context: () => ({ speed: atom(0) }) }
)

const store = createStore()
const actor = createActor(machine, { store })

actor.dispatch('SPEED_UP')
actor.getState() // 'slow'
actor.getContext() // { speed: 0 }
actor.matches(['slow', 'fast']) // true

const unsubscribe = actor.subscribe(({ state, prev, event, context }) => {
  console.log(prev, '--', event, '-->', state)
})
```

### Atom-level derived helpers

Both helpers live on the machine atom and read the machine from a store:

```ts
const machineAtom = machine()

const isMoving = machineAtom.matches(['slow', 'fast']) // Atom<boolean>
const label = machineAtom.select((state, context) => `${state}:${context.speed}`)
```

### Semantics

- `subscribe` reports actor-mediated dispatches and gives you `prev` and
  `event`.
- Writing `actor.stateAtom` directly through the store reflects in `stateAtom`
  but produces a snapshot without `prev`/`event`.
- Context atoms are shared by reference: passing one atom instance to multiple
  actors shares that value. Per-actor data needs per-actor atoms.
