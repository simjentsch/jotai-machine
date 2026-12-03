# jotai-machine

A simple, fully-typed state machine built on [Jotai](https://jotai.org) atoms.

Define states and transitions, dispatch typed events, branch on payloads and
context with guards, and read everything through plain atoms. Ships with a
small actor API for when you don't want to hand-roll subscriptions.

- Standalone machines infer the state union, event keys, payload types, and
  context shape from the definition.
- Transitions can branch on the event payload, on context, or both.
- State transitions are pure commits. Trigger side effects by subscribing.
- No React requirement; works with `jotai/vanilla` and any Jotai store.

## Install

```sh
npm install jotai-machine jotai
```

`jotai` is a peer dependency.

## Quick start

`createMachine` returns a factory. Call it to build a machine instance that
lives in a store.

```ts
import { createStore } from 'jotai/vanilla'
import { createMachine } from 'jotai-machine'

const machine = createMachine('idling', {
  idling: { SPEED_UP: 'slow' },
  slow: { SPEED_UP: 'fast', SLOW_DOWN: 'idling' },
  fast: { SLOW_DOWN: 'slow' },
})

const store = createStore()
const machineAtom = machine()

store.get(machineAtom) // 'idling'

store.set(machineAtom, 'SPEED_UP')
store.get(machineAtom) // 'slow'
```

Events that are not defined for the current state (or unknown states) are
ignored and leave the state unchanged. The machine atom read value is the
current state, and its writable value is the event to dispatch.

## Typed event payloads

Type the second argument of a transition resolver to give an event a payload.
The payload type flows to `store.set` and to `createActor().dispatch`.

```ts
const machine = createMachine('idling', {
  idling: {
    SPEED_UP: (get, payload: { by: number }, context) =>
      payload.by >= 10 ? 'fast' : 'slow',
  },
  slow: { SPEED_UP: 'fast', SLOW_DOWN: 'idling' },
  fast: { SLOW_DOWN: 'slow' },
})

const machineAtom = machine()

store.set(machineAtom, 'SPEED_UP', { by: 20 }) // ok
store.set(machineAtom, 'SPEED_UP', { by: 'fast' }) // type error
store.set(machineAtom, 'FLY') // type error: unknown event
```

Resolvers receive `(get, payload, context)`:

- `get` is Jotai's getter, so a resolver can read other atoms.
- `payload` is the event payload (typed from your annotation).
- `context` is the current machine context (read-only).

Return the next state, or `undefined` to ignore the event.

## Guards and payload-driven transitions

A transition value can be:

- a plain target state: `'slow'`
- a resolver: `(get, payload, context) => 'slow' | undefined`
- a guard object: `{ target: 'slow', when: (get, payload, context) => boolean }`
- an array of the above, evaluated in order

The first candidate that resolves wins. For guard objects, `when` must return
`true`. If no candidate resolves, the event is ignored.

```ts
const machine = createMachine('start', {
  start: {
    CLASSIFY: [
      {
        target: 'high',
        when: (get, payload: { n: number }) => payload.n > 10,
      },
      {
        target: 'low',
        when: (get, payload: { n: number }) => payload.n > 0,
      },
      'none', // fallback when no guard matched
    ],
  },
  high: { RESET: 'start' },
  low: { RESET: 'start' },
  none: { RESET: 'start' },
})

const machineAtom = machine()

store.set(machineAtom, 'CLASSIFY', { n: 20 }) // 'high'
store.set(machineAtom, 'CLASSIFY', { n: 5 }) // 'low'
store.set(machineAtom, 'CLASSIFY', { n: -1 }) // 'none'
```

### The `ALL` fallback state

Export `ALL` and use it as a state key for transitions that apply in any state.
A state-specific transition for the same event takes precedence over `ALL`.

```ts
import { ALL, createMachine } from 'jotai-machine'

const machine = createMachine('idling', {
  [ALL]: { RESET: 'idling' },
  idling: { SPEED_UP: 'slow' },
  slow: { SPEED_UP: 'fast', SLOW_DOWN: 'idling' },
  fast: { SLOW_DOWN: 'slow' },
})

const machineAtom = machine()

store.set(machineAtom, 'SPEED_UP')
store.set(machineAtom, 'RESET') // works from any state
store.get(machineAtom) // 'idling'
```

## Context

Context is shared, atom-backed data that transitions can read (and guards can
branch on). Provide a creator with `createMachine`'s options; it runs once per
machine instance.

```ts
import { atom, createStore } from 'jotai/vanilla'
import { createMachine } from 'jotai-machine'

const machine = createMachine(
  'idling',
  {
    idling: {
      SPEED_UP: (get, payload: { by: number }, context) =>
        payload.by >= context.fastSpeed ? 'fast' : 'slow',
    },
    slow: { SLOW_DOWN: 'idling' },
    fast: { SLOW_DOWN: 'slow' },
  },
  {
    context: () => ({
      fastSpeed: atom(100),
      slowSpeed: atom(50),
    }),
  }
)

const machineAtom = machine()

store.get(machineAtom.contextAtom) // { fastSpeed: 100, slowSpeed: 50 }

// Partial updates are supported.
store.set(machineAtom.contextAtom, { slowSpeed: 30 })
```

You can override individual context atoms per machine instance by passing
`context` to the factory. Keys you pass replace the creator's atoms; missing
keys keep the creator's default.

```ts
const custom = machine({ context: { slowSpeed: atom(10) } })
store.get(custom.contextAtom) // { fastSpeed: 100, slowSpeed: 10 }
```

The atom instances are exposed for advanced wiring:

```ts
store.get(machineAtom.contextAtoms.fastSpeed) // 100
store.set(machineAtom.contextAtoms.fastSpeed, 250)
```

### Context reducers

Pass a `reducer` to `createMachine` to fold events into context. It runs when a
dispatched event takes a transition, and merges the returned partial into the
context. Return `undefined` to leave the context untouched.

```ts
const machine = createMachine(
  'idling',
  {
    idling: { SPEED_UP: 'slow' },
    slow: { SLOW_DOWN: 'idling' },
  },
  {
    context: () => ({ ticks: atom(0) }),
    reducer: (get, event, payload, context) => ({
      ticks: context.ticks + 1,
    }),
  }
)

const machineAtom = machine()

store.set(machineAtom, 'SPEED_UP')
store.get(machineAtom.contextAtom) // { ticks: 1 }

store.set(machineAtom, 'SLOW_DOWN')
store.get(machineAtom.contextAtom) // { ticks: 2 }
```

Resolvers receive `(get, event, payload, context, transition)`:

- `get` is Jotai's getter.
- `event` is the event name.
- `payload` is the event payload (typed as `unknown`; narrow by `event`).
- `context` is the current (pre-event) context.
- `transition` is `{ prev, next }`, the states around the taken transition. Use
  it to tell a real change from a self-loop (`prev === next`).

```ts
reducer: (get, event, payload, context, { prev, next }) => {
  // Only count a real start, not a `PLAY` while already playing.
  if (event === 'PLAY') {
    return prev !== 'playing' ? { playCount: context.playCount + 1 } : undefined
  }
  return undefined
}
```

Like the rest of the machine, an event that matches no transition is ignored,
so the reducer does not run. Guards and resolvers read the context as it was
before the event; the reducer commits for the taken transition. The `dispatch`
context sugar still wins over the reducer's partial.

```ts
// The reducer applies, then the explicit sugar overrides `slowSpeed`.
actor.dispatch('SPEED_UP', { by: 20 }, { context: { slowSpeed: 30 } })
```

### Reducer maps

Instead of one function with an event check per branch, pass a map keyed by
event. The context is inferred from the `context` creator, the keys are the
machine's event names, and each handler's payload comes from the transition that
declares it. Payloads are declared once.

```ts
const machine = createMachine(
  'idle',
  {
    idle: {
      ADD: (get, payload: { n: number }) =>
        payload.n > 0 ? 'positive' : 'idle',
    },
    positive: {
      ADD: (get, payload: { n: number }) =>
        payload.n > 0 ? 'positive' : 'idle',
      RESET: 'idle',
    },
  },
  {
    context: () => ({ total: atom(0) }),
    reducer: {
      // `payload` is `{ n: number }` here, taken from the transitions above.
      ADD: (_get, payload, context) => ({
        total: context.total + payload.n,
      }),
      RESET: () => ({ total: 0 }),
    },
  }
)
```

The payload can be declared on **either** side. If the transition types it, the
handler gets it for free. If the transition is a plain target (no payload), a
handler can declare the payload and that type flows back into `dispatch`:

```ts
const machine = createMachine(
  'idle',
  { idle: { TICK: 'idle' } }, // plain target, no payload on the transition
  {
    context: () => ({ ticks: atom(0) }),
    reducer: {
      // `{ by: string }` is now the payload type of `TICK` for dispatch.
      TICK: (_get, payload: { by: string }, context) => ({
        ticks: context.ticks + 1,
      }),
    },
  }
)
```

When both declare it, the transition wins; a handler annotation has to stay
compatible with the transition's payload.

Map handlers receive `(get, payload, context, transition)`. The event name is
the key, so it is not passed again, and an event with no handler leaves the
context untouched. `transition` is the same `{ prev, next }` as above.

The single-function form is the fallback for cross-event logic. Its `payload` is
`unknown`, so it must narrow or cast by `event`:

```ts
reducer: (get, event, payload, context) => {
  if (event === 'ADD') {
    const { n } = payload as { n: number }
    return { total: context.total + n }
  }
  return undefined
}
```

Use `createReducer` when you want a standalone, reusable map that is not tied to
one machine's events. There the payload is annotated per handler:

```ts
import { createReducer } from 'jotai-machine'

const reducer = createReducer<{ total: number }>({
  ADD: (_get, payload: { n: number }, context) => ({
    total: context.total + payload.n,
  }),
})
```

### Transition assignment

Pass an `assign` on a transition object to update context as part of that
transition. It is the local counterpart to the machine-level `reducer`: the
reducer handles cross-event logic, `assign` sits next to the target it belongs
to.

```ts
const machine = createMachine(
  'idle',
  {
    idle: {
      START: {
        target: 'running',
        assign: (get, _payload, context) => ({ startedAt: get(nowAtom) }),
      },
    },
    running: {
      // A self-loop: assign without moving.
      TICK: {
        target: 'running',
        assign: (_get, _payload, context) => ({ ticks: context.ticks + 1 }),
      },
      STOP: 'idle',
    },
  },
  { context: () => ({ startedAt: atom(0), ticks: atom(0) }) }
)
```

`assign` receives `(get, payload, context)` and returns a `Partial<context>` to
merge, or `void` to leave the context untouched. Like guards and resolvers it
reads the context as it was before the event. It only runs when its transition
is taken: a rejected guard, an unknown event, or a lower-priority candidate
means no assign. In a candidate array, only the first winner's `assign` runs.

A target is required. To update context without changing state, assign to the
current state (a self-loop) as in `TICK` above.

When several things write context on one dispatch, the most specific one wins:

1. the `{ context }` option on `dispatch`
2. the transition's `assign`
3. the machine-level `reducer`

The reducer and `assign` both read the pre-event context and merge in order, so
`assign` overrides `reducer` on colliding keys.

An `assign` can declare the event payload when the transition does not; that
type flows back into `dispatch`, just like a `when` guard or a reducer handler.

```ts
idle: {
  TICK: {
    target: 'idle',
    // `{ by: string }` becomes the payload type of `TICK` for dispatch.
    assign: (_get, payload: { by: string }, context) => ({
      lastBy: payload.by,
      ticks: context.ticks + 1,
    }),
  },
}
```

## Actor API

`createActor` wraps a machine in a store-scoped actor so you don't have to
hand-roll subscriptions or derive "is it in state X".

```ts
import { createStore } from 'jotai/vanilla'
import { createActor, createMachine } from 'jotai-machine'

const store = createStore()
const actor = createActor(machine, { store })

actor.getState() // 'idling'
actor.getContext() // { fastSpeed: 100, slowSpeed: 50 }

actor.dispatch('SPEED_UP', { by: 20 })
actor.getState() // 'fast'

actor.matches(['slow', 'fast']) // true

const unsubscribe = actor.subscribe(({ state, prev, event, context }) => {
  console.log(prev, '--', event, '-->', state)
})
```

`dispatch` also accepts the same context sugar as the machine atom's
`dispatch` atom, letting you update context atomically with the event:

```ts
actor.dispatch('SPEED_UP', { by: 20 }, { context: { slowSpeed: 30 } })
```

### Subscribe semantics

- `subscribe` reports actor-mediated dispatches and gives you `prev` and
  `event`.
- Writing `actor.stateAtom` directly through the store reflects in `stateAtom`
  but produces a snapshot without `prev`/`event`.
- A dispatch that leaves the state unchanged does not notify subscribers.

### Derived helpers

Derived helpers live on the machine atom and read from a store. They are plain
Jotai atoms, so you can read them with `store.get` or use them in components.

```ts
const machineAtom = machine()

const isMoving = machineAtom.matches(['slow', 'fast']) // Atom<boolean>
const label = machineAtom.select(
  (state, context) => `${state}:${context.fastSpeed}`
) // Atom<string>

store.get(isMoving) // false
store.get(label) // 'idling:100'
```

### Multiple actors and stores

Each `machine()` call creates an independent machine instance with its own
state and its own context atoms.

```ts
const first = createActor(machine, { store })
const second = createActor(machine, { store })

first.dispatch('SPEED_UP', { by: 20 })
second.getState() // still 'idling'
```

Context atoms are shared by reference: passing the same atom instance to
multiple actors shares that value between them. Per-actor data needs
per-actor atoms.

```ts
const sharedSlowSpeed = atom(50)

const first = createActor(machine, {
  store,
  context: { slowSpeed: sharedSlowSpeed },
})
const second = createActor(machine, {
  store,
  context: { slowSpeed: sharedSlowSpeed },
})

store.set(sharedSlowSpeed, 10)
first.getContext().slowSpeed // 10
second.getContext().slowSpeed // 10
```

## Parallel machines (experimental)

> **Experimental.** `createParallelMachine` is not covered by the 1.0.0
> stability guarantees. Child event payloads are currently typed as `unknown`,
> the declaration-order typing is known to be rough, and dispatch semantics
> may change in a future release. Prefer `createMachine` for production code.

`createParallelMachine` composes several child machines and broadcasts every
event to all of them. The combined state is an object keyed by child name.

```ts
import { createMachine, createParallelMachine } from 'jotai-machine'

const motorMachine = createMachine('stopped', {
  stopped: { START: 'running' },
  running: { STOP: 'stopped' },
})

const carMachine = createParallelMachine({
  speed: speedMachine,
  motor: motorMachine,
})

const carAtom = carMachine()

store.set(carAtom, 'START') // broadcast to every child
store.get(carAtom) // { speed: '...', motor: 'running' }
store.get(carAtom.atoms.motor) // 'running'
```

The combined atom exposes `atoms` (per-child machine atoms) and a merged
`contextAtom`.

## API reference

### Functions

| Export                  | Description                                                               |
| ----------------------- | ------------------------------------------------------------------------- |
| `createMachine`         | Create a machine factory from an initial state, transitions, and options. |
| `createActor`           | Wrap a machine in a store-scoped actor.                                   |
| `createParallelMachine` | Compose child machines into a parallel machine (**experimental**).        |
| `createReducer`         | Build a reducer from a map of event name to handler.                      |
| `ALL`                   | Symbol used as a state key for transitions that apply in every state.     |

### `createMachine(initialState, transitions, options?)`

- `initialState`: the starting state.
- `transitions`: `{ [state]: { [event]: candidate | candidate[] } }`. A
  candidate can also be a guard object carrying an `assign` that folds a partial
  context on the taken transition.
- `options.context`: `() => ({ [key]: WritableAtom })` context creator.
- `options.reducer`: `(get, event, payload, context, transition) => Partial<context>`,
  or a map of event name to `(get, payload, context, transition)` handler. Runs
  when an event takes a transition to fold it into context.
- Returns a `Machine`: call it with an optional `{ context }` to create a
  `MachineAtom`.

### `MachineAtom`

A writable atom whose read value is the state and whose write value is the
event. Additional members:

| Member         | Description                                                 |
| -------------- | ----------------------------------------------------------- |
| `stateAtom`    | Primitive state atom. Writing it jumps straight to a state. |
| `contextAtom`  | Writable context atom, updated with a partial context.      |
| `contextAtoms` | The individual context atoms.                               |
| `dispatch`     | Writable atom taking `(event, payload?, { context? })`.     |
| `matches`      | `(state \| state[]) => Atom<boolean>`.                      |
| `select`       | `(state, context) => R` mapped to `Atom<R>`.                |

### `createActor(machine, { store, context? })`

Returns an `Actor` with:

| Member                                       | Description                                              |
| -------------------------------------------- | -------------------------------------------------------- |
| `dispatch(event, payload?, opts?)`           | Dispatch an event and return the new state.              |
| `getState()`                                 | Current state.                                           |
| `getContext()`                               | Current context.                                         |
| `matches(state \| state[])`                  | Whether the current state matches.                       |
| `subscribe(listener)`                        | Subscribe to snapshots; returns an unsubscribe function. |
| `stateAtom` / `contextAtom` / `contextAtoms` | The underlying atoms.                                    |

### Types

| Export                                                                                                                                          | Description                                 |
| ----------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------- |
| `Machine` / `MachineAtom`                                                                                                                       | Machine factory and its atom.               |
| `Actor` / `ActorSnapshot` / `ActorListener`                                                                                                     | Actor and its subscription types.           |
| `CreateMachineOptions`                                                                                                                          | Options for `createMachine`.                |
| `CreateActorOptions`                                                                                                                            | Per-instance options for a machine factory. |
| `CreateActorStoreOptions`                                                                                                                       | Options for `createActor`.                  |
| `ContextData` / `ContextAtoms` / `ContextAtomsCreator` / `ContextAtom`                                                                          | Context types.                              |
| `ContextReducer`                                                                                                                                | Machine-level event reducer type.           |
| `ReducerHandler` / `ReducerMap` / `ReducerMapInput` / `ReducerInput` / `ReducerTransition` / `MergeEvents`                                      | Reducer types.                              |
| `Transitions` / `TransitionCandidate` / `TransitionGuard` / `TransitionResolver` / `TransitionAssign` / `TransitionSpec` / `TransitionArgs`                | Transition types.                           |
| `StatesOf` / `EventsOf` / `ExtractState` / `ExtractEvent`                                                                                       | Inference helpers.                          |
| `DispatchArgs` / `DispatchOptions` / `DispatchArgsWithContext`                                                                                  | Dispatch argument types.                    |
| `EventName` / `EventMap` / `MachineStatePrimitive` / `Store`                                                                                    | Supporting types.                           |
| `ParallelChildMachines` / `ParallelMachineState` / `ParallelMachineEvent` / `ParallelEventMap` / `ParallelMachineAtoms` / `ParallelMachineAtom` | Experimental parallel types.                |

## Scripts

```sh
npm test      # run the test suite
npm run build # type-check and build the library
npm run lint  # lint the source
```

## License

MIT
