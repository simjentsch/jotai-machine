import { atom, createStore } from 'jotai/vanilla'
import { expectTypeOf } from 'vitest'
import { ALL, createMachine } from './create-machine'
import type { ExtractEvent, ExtractState } from './types'
import { createReducer } from './utils/create-reducer'

let store: ReturnType<typeof createStore>

const machineDescription = {
  [ALL]: {
    RESET: 'idling',
  },
  idling: {
    SPEED_UP: 'slow',
  },
  slow: {
    SPEED_UP: 'fast',
    SLOW_DOWN: 'idling',
  },
  fast: {
    SLOW_DOWN: 'slow',
    SPEED_UP: 'ridiculous speed',
  },
  'ridiculous speed': {
    SLOW_DOWN: 'fast',
  },
}

const speedMachine = createMachine('idling', machineDescription, {
  context: () => ({
    fastSpeed: atom(100),
    slowSpeed: atom(50),
  }),
})

beforeEach(() => {
  store = createStore()
})

test('Get initial state', () => {
  const speedMachineAtom = speedMachine()

  const speedState = store.get(speedMachineAtom)

  expect(speedState).toBe('idling')
})

test('Go through known states and matching events', () => {
  const speedMachineAtom = speedMachine()

  store.set(speedMachineAtom, 'SPEED_UP')
  expect(store.get(speedMachineAtom)).toBe('slow')

  store.set(speedMachineAtom, 'SPEED_UP')
  expect(store.get(speedMachineAtom)).toBe('fast')

  store.set(speedMachineAtom, 'SPEED_UP')
  expect(store.get(speedMachineAtom)).toBe('ridiculous speed')

  store.set(speedMachineAtom, 'SLOW_DOWN')
  expect(store.get(speedMachineAtom)).toBe('fast')

  store.set(speedMachineAtom, 'SLOW_DOWN')
  expect(store.get(speedMachineAtom)).toBe('slow')

  store.set(speedMachineAtom, 'SLOW_DOWN')
  expect(store.get(speedMachineAtom)).toBe('idling')
})

test('Ignore events that are not defined in the current states', () => {
  const speedMachineAtom = speedMachine()

  const initialState = store.get(speedMachineAtom)
  store.set(speedMachineAtom, 'SLOW_DOWN')
  expect(store.get(speedMachineAtom)).toBe(initialState)
})

test('Ignore unknown states', () => {
  const speedMachineAtom = speedMachine()

  const initialState = store.get(speedMachineAtom)
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  store.set(speedMachineAtom, 'START' as any)
  expect(store.get(speedMachineAtom)).toBe(initialState)
})

test('React to ALL event', () => {
  const speedMachineAtom = speedMachine()

  store.set(speedMachineAtom, 'SPEED_UP')
  expect(store.get(speedMachineAtom)).toBe('slow')

  store.set(speedMachineAtom, 'RESET')
  expect(store.get(speedMachineAtom)).toBe('idling')

  store.set(speedMachineAtom, 'SPEED_UP')
  store.set(speedMachineAtom, 'SPEED_UP')
  expect(store.get(speedMachineAtom)).toBe('fast')
  store.set(speedMachineAtom, 'RESET')
  expect(store.get(speedMachineAtom)).toBe('idling')

  store.set(speedMachineAtom, 'SPEED_UP')
  store.set(speedMachineAtom, 'SPEED_UP')
  store.set(speedMachineAtom, 'SPEED_UP')
  expect(store.get(speedMachineAtom)).toBe('ridiculous speed')
  store.set(speedMachineAtom, 'RESET')
  expect(store.get(speedMachineAtom)).toBe('idling')
})

test('Expose context', () => {
  const speedMachineAtom = speedMachine()

  expect(store.get(speedMachineAtom.contextAtom)).toEqual({
    fastSpeed: 100,
    slowSpeed: 50,
  })

  store.set(speedMachineAtom.contextAtom, {
    slowSpeed: 30,
  })

  expect(store.get(speedMachineAtom.contextAtom)).toEqual({
    fastSpeed: 100,
    slowSpeed: 30,
  })
})

test('Set context partially', () => {
  const speedMachineAtom = speedMachine()

  expect(store.get(speedMachineAtom.contextAtom)).toEqual({
    fastSpeed: 100,
    slowSpeed: 50,
  })

  store.set(speedMachineAtom.contextAtom, {
    slowSpeed: 30,
  })

  expect(store.get(speedMachineAtom.contextAtom)).toEqual({
    fastSpeed: 100,
    slowSpeed: 30,
  })
})

test('Override context in actor options', () => {
  const fastSpeedAtom = atom(200)
  const slowSpeedAtom = atom(100)
  const speedMachineAtom = speedMachine({
    context: {
      fastSpeed: fastSpeedAtom,
      slowSpeed: slowSpeedAtom,
    },
  })

  expect(store.get(speedMachineAtom.contextAtom)).toEqual({
    fastSpeed: 200,
    slowSpeed: 100,
  })
  expect(store.get(fastSpeedAtom)).toBe(200)
  expect(store.get(slowSpeedAtom)).toBe(100)

  store.set(speedMachineAtom.contextAtom, {
    slowSpeed: 80,
  })

  expect(store.get(speedMachineAtom.contextAtom)).toEqual({
    fastSpeed: 200,
    slowSpeed: 80,
  })
  expect(store.get(fastSpeedAtom)).toBe(200)
  expect(store.get(slowSpeedAtom)).toBe(80)

  store.set(fastSpeedAtom, 300)
  store.set(slowSpeedAtom, 150)
  expect(store.get(speedMachineAtom.contextAtom)).toEqual({
    fastSpeed: 300,
    slowSpeed: 150,
  })
})

test('Override context partially in actor options', () => {
  const fastSpeedAtom = atom(200)
  const speedMachineAtom = speedMachine({
    context: {
      fastSpeed: fastSpeedAtom,
    },
  })

  expect(store.get(speedMachineAtom.contextAtom)).toEqual({
    fastSpeed: 200,
    slowSpeed: 50,
  })

  store.set(speedMachineAtom.contextAtom, {
    fastSpeed: 500,
    slowSpeed: 80,
  })
  expect(store.get(speedMachineAtom.contextAtom)).toEqual({
    fastSpeed: 500,
    slowSpeed: 80,
  })
  expect(store.get(fastSpeedAtom)).toBe(500)
})

test('A payload no longer writes context', () => {
  const speedMachineAtom = speedMachine()

  // The second write argument is an event payload now. `SPEED_UP` has no
  // payload, and this no longer touches the context.
  // @ts-expect-error SPEED_UP takes no payload
  store.set(speedMachineAtom, 'SPEED_UP', { slowSpeed: 30 })

  expect(store.get(speedMachineAtom)).toBe('slow')
  expect(store.get(speedMachineAtom.contextAtom)).toEqual({
    fastSpeed: 100,
    slowSpeed: 50,
  })
})

test('Infers the state union, event keys and context keys', () => {
  const machine = createMachine(
    'off',
    {
      off: { START: 'running' },
      running: { STOP: 'off', REVERSE: 'reversing' },
      reversing: { STOP: 'off' },
    },
    {
      context: () => ({
        speed: atom(0),
      }),
    }
  )

  type State = ExtractState<typeof machine>
  type Event = ExtractEvent<typeof machine>

  expectTypeOf<State>().toEqualTypeOf<'off' | 'running' | 'reversing'>()
  expectTypeOf<Event>().toEqualTypeOf<'START' | 'STOP' | 'REVERSE'>()

  const machineAtom = machine()

  expectTypeOf(store.get(machineAtom.contextAtom)).toEqualTypeOf<{
    speed: number
  }>()

  store.set(machineAtom, 'START')
  expect(store.get(machineAtom)).toBe('running')
})

test('Infers the payload type from the transition resolver', () => {
  const machine = createMachine('idling', {
    idling: {
      SPEED_UP: (get, payload: { by: number }) => (payload.by >= 10 ? 'fast' : 'slow'),
    },
    slow: { SLOW_DOWN: 'idling' },
    fast: { SLOW_DOWN: 'slow' },
  })

  type Event = ExtractEvent<typeof machine>
  expectTypeOf<Event>().toEqualTypeOf<'SPEED_UP' | 'SLOW_DOWN'>()

  const machineAtom = machine()

  store.set(machineAtom, 'SPEED_UP', { by: 20 })
  expect(store.get(machineAtom)).toBe('fast')

  store.set(machineAtom, 'SLOW_DOWN')
  store.set(machineAtom, 'SPEED_UP', { by: 2 })
  expect(store.get(machineAtom)).toBe('slow')

  // @ts-expect-error wrong payload for SPEED_UP
  store.set(machineAtom, 'SPEED_UP', { by: 'fast' })
  // @ts-expect-error unknown event
  store.set(machineAtom, 'FLY')
})

test('Resolve a transition with get and context', () => {
  const thresholdAtom = atom(3)

  const machine = createMachine(
    'cold',
    {
      cold: {
        HEAT: (get, payload: { by: number }, context) =>
          payload.by + get(thresholdAtom) > context.limit ? 'hot' : 'cold',
      },
      hot: { COOL: 'cold' },
    },
    {
      context: () => ({ limit: atom(5) }),
    }
  )

  const machineAtom = machine()

  store.set(machineAtom, 'HEAT', { by: 1 })
  expect(store.get(machineAtom)).toBe('cold')

  store.set(machineAtom, 'HEAT', { by: 5 })
  expect(store.get(machineAtom)).toBe('hot')

  store.set(machineAtom, 'COOL')
  expect(store.get(machineAtom)).toBe('cold')

  store.set(thresholdAtom, -100)
  store.set(machineAtom, 'HEAT', { by: 5 })
  expect(store.get(machineAtom)).toBe('cold')
})

test('Pick the first matching guard, then fall back to a plain target', () => {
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
        'none',
      ],
    },
    high: { RESET: 'start' },
    low: { RESET: 'start' },
    none: { RESET: 'start' },
  })

  const machineAtom = machine()

  store.set(machineAtom, 'CLASSIFY', { n: 20 })
  expect(store.get(machineAtom)).toBe('high')

  store.set(machineAtom, 'RESET')
  store.set(machineAtom, 'CLASSIFY', { n: 5 })
  expect(store.get(machineAtom)).toBe('low')

  store.set(machineAtom, 'RESET')
  store.set(machineAtom, 'CLASSIFY', { n: -1 })
  expect(store.get(machineAtom)).toBe('none')
})

test('Guards that do not match leave the state unchanged', () => {
  const machine = createMachine('locked', {
    locked: {
      UNLOCK: [
        {
          target: 'unlocked',
          when: (get, payload: { key: string }) => payload.key === 'ok',
        },
      ],
    },
    unlocked: { LOCK: 'locked' },
  })

  const machineAtom = machine()

  store.set(machineAtom, 'UNLOCK', { key: 'nope' })
  expect(store.get(machineAtom)).toBe('locked')

  store.set(machineAtom, 'UNLOCK', { key: 'ok' })
  expect(store.get(machineAtom)).toBe('unlocked')
})

test('Resolvers returning undefined leave the state unchanged', () => {
  const machine = createMachine('waiting', {
    waiting: {
      TRY: (get, payload: { ready: boolean }) => (payload.ready ? 'ready' : undefined),
    },
    ready: {},
  })

  const machineAtom = machine()

  store.set(machineAtom, 'TRY', { ready: false })
  expect(store.get(machineAtom)).toBe('waiting')

  store.set(machineAtom, 'TRY', { ready: true })
  expect(store.get(machineAtom)).toBe('ready')
})

test('State-specific transitions take precedence over ALL', () => {
  const machine = createMachine('a', {
    [ALL]: { GO: 'all' },
    a: { GO: 'from-a' },
  })

  const machineAtom = machine()

  store.set(machineAtom, 'GO')
  expect(store.get(machineAtom)).toBe('from-a')
})

test('Set context alongside a dispatch with the dispatch sugar', () => {
  const machine = createMachine(
    'idling',
    {
      idling: {
        SPEED_UP: (get, payload: { by: number }) => (payload.by >= 10 ? 'fast' : 'slow'),
      },
      slow: { SPEED_UP: 'fast', SLOW_DOWN: 'idling' },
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

  store.set(
    machineAtom.dispatch,
    'SPEED_UP',
    { by: 20 },
    {
      context: { slowSpeed: 30 },
    }
  )

  expect(store.get(machineAtom)).toBe('fast')
  expect(store.get(machineAtom.contextAtom)).toEqual({
    fastSpeed: 100,
    slowSpeed: 30,
  })

  // @ts-expect-error wrong payload for SPEED_UP
  store.set(machineAtom.dispatch, 'SPEED_UP', { by: 'fast' })
})

test('Resolve a transition callback with the Jotai getter', () => {
  const thresholdAtom = atom(5)

  const machine = createMachine('cold', {
    cold: {
      HEAT: (get) => (get(thresholdAtom) > 0 ? 'hot' : 'cold'),
    },
    hot: {
      COOL: 'cold',
    },
  })

  const machineAtom = machine()

  store.set(machineAtom, 'HEAT')
  expect(store.get(machineAtom)).toBe('hot')

  store.set(machineAtom, 'COOL')
  expect(store.get(machineAtom)).toBe('cold')

  store.set(thresholdAtom, -1)
  store.set(machineAtom, 'HEAT')
  expect(store.get(machineAtom)).toBe('cold')
})

test('Reducer updates context on a dispatch', () => {
  const machine = createMachine(
    'idling',
    {
      idling: { SPEED_UP: 'slow' },
      slow: {},
    },
    {
      context: () => ({ speed: atom(0) }),
      reducer: (_get, _event, _payload, context) => ({
        speed: context.speed + 10,
      }),
    }
  )

  const machineAtom = machine()

  store.set(machineAtom, 'SPEED_UP')
  expect(store.get(machineAtom)).toBe('slow')
  expect(store.get(machineAtom.contextAtom)).toEqual({ speed: 10 })
})

test('Reducer does not run when no transition matches', () => {
  const machine = createMachine(
    'idling',
    {
      idling: { SPEED_UP: 'slow' },
      slow: { SLOW_DOWN: 'idling' },
    },
    {
      context: () => ({ ticks: atom(0) }),
      reducer: (_get, _event, _payload, context) => ({
        ticks: context.ticks + 1,
      }),
    }
  )

  const machineAtom = machine()

  // `SLOW_DOWN` is not defined for 'idling', so the event is ignored and the
  // reducer does not run.
  store.set(machineAtom, 'SLOW_DOWN')
  expect(store.get(machineAtom)).toBe('idling')
  expect(store.get(machineAtom.contextAtom)).toEqual({ ticks: 0 })

  // A taken transition runs the reducer.
  store.set(machineAtom, 'SPEED_UP')
  expect(store.get(machineAtom)).toBe('slow')
  expect(store.get(machineAtom.contextAtom)).toEqual({ ticks: 1 })
})

test('Reducer does not run when a guard blocks the transition', () => {
  const machine = createMachine(
    'locked',
    {
      locked: {
        UNLOCK: {
          target: 'unlocked',
          when: (_get, payload: { key: string }) => payload.key === 'ok',
        },
      },
      unlocked: {},
    },
    {
      context: () => ({ attempts: atom(0) }),
      reducer: (_get, _event, _payload, context) => ({
        attempts: context.attempts + 1,
      }),
    }
  )

  const machineAtom = machine()

  // The guard rejects the event, so no transition is taken and the reducer
  // does not run.
  store.set(machineAtom, 'UNLOCK', { key: 'nope' })
  expect(store.get(machineAtom)).toBe('locked')
  expect(store.get(machineAtom.contextAtom)).toEqual({ attempts: 0 })

  // The guard passes, so the transition is taken and the reducer runs.
  store.set(machineAtom, 'UNLOCK', { key: 'ok' })
  expect(store.get(machineAtom)).toBe('unlocked')
  expect(store.get(machineAtom.contextAtom)).toEqual({ attempts: 1 })
})

test('Reducer receives the transition states', () => {
  const seen: Array<{ prev: string; next: string }> = []

  const machine = createMachine(
    'a',
    {
      a: { GO: 'b' },
      b: { GO: 'b' },
    },
    {
      context: () => ({ count: atom(0) }),
      reducer: (_get, _event, _payload, context, { prev, next }) => {
        seen.push({ prev, next })
        return { count: context.count + 1 }
      },
    }
  )

  const machineAtom = machine()

  store.set(machineAtom, 'GO')
  store.set(machineAtom, 'GO')

  expect(seen).toEqual([
    { prev: 'a', next: 'b' },
    { prev: 'b', next: 'b' },
  ])
})

test('Guards read the context before the reducer runs', () => {
  const machine = createMachine(
    'start',
    {
      start: {
        GO: {
          target: 'ready',
          when: (_get, _payload, context) => context.count < 1,
        },
      },
      ready: {},
    },
    {
      context: () => ({ count: atom(0) }),
      reducer: (_get, _event, _payload, context) => ({
        count: context.count + 1,
      }),
    }
  )

  const machineAtom = machine()

  store.set(machineAtom, 'GO')
  expect(store.get(machineAtom)).toBe('ready')
  expect(store.get(machineAtom.contextAtom)).toEqual({ count: 1 })
})

test('Explicit dispatch context overrides the reducer', () => {
  const machine = createMachine(
    'a',
    { a: { GO: 'b' }, b: {} },
    {
      context: () => ({ count: atom(0) }),
      reducer: (_get, _event, _payload, context) => ({
        count: context.count + 1,
      }),
    }
  )

  const machineAtom = machine()

  store.set(machineAtom.dispatch, 'GO', undefined, {
    context: { count: 99 },
  })
  expect(store.get(machineAtom.contextAtom)).toEqual({ count: 99 })
})

test('Reducer returning void leaves the context untouched', () => {
  const machine = createMachine(
    'a',
    { a: { GO: 'b' }, b: {} },
    {
      context: () => ({ count: atom(7) }),
      reducer: () => undefined,
    }
  )

  const machineAtom = machine()

  store.set(machineAtom, 'GO')
  expect(store.get(machineAtom)).toBe('b')
  expect(store.get(machineAtom.contextAtom)).toEqual({ count: 7 })
})

test('Reducer reads the getter, event and payload', () => {
  const factorAtom = atom(3)

  const machine = createMachine(
    'a',
    {
      a: { ADD: (_get, payload: { n: number }) => (payload.n > 0 ? 'a' : 'b') },
      b: {},
    },
    {
      context: () => ({ total: atom(0) }),
      reducer: (get, event, payload, context) => {
        if (event === 'ADD') {
          return {
            total: context.total + (payload as { n: number }).n * get(factorAtom),
          }
        }
        return undefined
      },
    }
  )

  const machineAtom = machine()

  store.set(machineAtom, 'ADD', { n: 2 })
  expect(store.get(machineAtom.contextAtom)).toEqual({ total: 6 })
})

test('Reducer return type is checked against the context', () => {
  const machine = createMachine(
    'a',
    { a: { GO: 'a' } },
    {
      context: () => ({ count: atom(0) }),
      // @ts-expect-error a function reducer is not a map, and this key is unknown
      reducer: () => ({ nope: 1 }),
    }
  )

  expect(machine).toBeDefined()
})

test('Reducer map infers the payload from the transition', () => {
  const machine = createMachine(
    'a',
    {
      a: {
        ADD: (_get, _payload: { n: number; label: string }) => 'a',
      },
    },
    {
      context: () => ({ total: atom(0), lastLabel: atom('') }),
      reducer: {
        // No payload annotation here: it comes from the transition above.
        ADD: (_get, payload, context) => {
          expectTypeOf(payload).toEqualTypeOf<{
            n: number
            label: string
          }>()
          return { total: context.total + payload.n, lastLabel: payload.label }
        },
      },
    }
  )

  const machineAtom = machine()
  store.set(machineAtom, 'ADD', { n: 2, label: 'x' })
  expect(store.get(machineAtom.contextAtom)).toEqual({
    total: 2,
    lastLabel: 'x',
  })
})

test('Reducer map rejects unknown event keys', () => {
  createMachine(
    'a',
    { a: { GO: 'a' } },
    {
      context: () => ({ count: atom(0) }),
      reducer: {
        // @ts-expect-error unknown event
        NOPE: () => ({ count: 1 }),
      },
    }
  )
})

test('Reducer map can declare a payload the transition does not', () => {
  const machine = createMachine(
    'a',
    // `ADD` is a plain target, so the transition does not type its payload.
    { a: { ADD: 'a' } },
    {
      context: () => ({ total: atom(0) }),
      reducer: {
        ADD: (_get, payload: { n: number }, context) => ({
          total: context.total + payload.n,
        }),
      },
    }
  )

  const machineAtom = machine()

  // The payload type flows from the reducer into the dispatch signature.
  store.set(machineAtom, 'ADD', { n: 3 })
  expect(store.get(machineAtom.contextAtom)).toEqual({ total: 3 })

  // @ts-expect-error the reducer declared `{ n: number }`
  store.set(machineAtom, 'ADD', { n: 'x' })
})

test('Reducer map mixes transition payloads and reducer payloads', () => {
  const machine = createMachine(
    'a',
    {
      a: {
        FROM_TRANSITION: (_get, _payload: { n: number }) => 'a',
        FROM_REDUCER: 'a',
      },
    },
    {
      context: () => ({ total: atom(0) }),
      reducer: {
        // Payload comes from the transition above.
        FROM_TRANSITION: (_get, payload, context) => {
          expectTypeOf(payload).toEqualTypeOf<{ n: number }>()
          return { total: context.total + payload.n }
        },
        // Payload declared here; flows back into dispatch.
        FROM_REDUCER: (_get, payload: { n: number }, context) => ({
          total: context.total + payload.n,
        }),
      },
    }
  )

  const machineAtom = machine()

  store.set(machineAtom, 'FROM_TRANSITION', { n: 1 })
  store.set(machineAtom, 'FROM_REDUCER', { n: 2 })
  expect(store.get(machineAtom.contextAtom)).toEqual({ total: 3 })
})

test('Reducer map reduces context per event', () => {
  const machine = createMachine(
    'idle',
    {
      idle: {
        ADD: (_get, payload: { n: number }) => (payload.n > 0 ? 'positive' : 'idle'),
      },
      positive: {
        ADD: (_get, payload: { n: number }) => (payload.n > 0 ? 'positive' : 'idle'),
        RESET: 'idle',
      },
    },
    {
      context: () => ({ total: atom(0) }),
      reducer: {
        ADD: (_get, payload: { n: number }, context) => ({
          total: context.total + payload.n,
        }),
        RESET: () => ({ total: 0 }),
      },
    }
  )

  const machineAtom = machine()

  store.set(machineAtom, 'ADD', { n: 5 })
  expect(store.get(machineAtom)).toBe('positive')
  expect(store.get(machineAtom.contextAtom)).toEqual({ total: 5 })

  store.set(machineAtom, 'ADD', { n: 2 })
  expect(store.get(machineAtom)).toBe('positive')
  expect(store.get(machineAtom.contextAtom)).toEqual({ total: 7 })

  store.set(machineAtom, 'RESET')
  expect(store.get(machineAtom)).toBe('idle')
  expect(store.get(machineAtom.contextAtom)).toEqual({ total: 0 })
})

test('Reducer map only handles defined events', () => {
  const machine = createMachine(
    'idle',
    {
      idle: {
        ADD: (_get, payload: { n: number }) => (payload.n > 0 ? 'done' : 'idle'),
      },
      done: { PING: 'done' },
    },
    {
      context: () => ({ total: atom(0) }),
      reducer: {
        ADD: (_get, payload: { n: number }, context) => ({
          total: context.total + payload.n,
        }),
      },
    }
  )

  const machineAtom = machine()

  store.set(machineAtom, 'ADD', { n: 3 })
  expect(store.get(machineAtom.contextAtom)).toEqual({ total: 3 })

  // `PING` has no handler in the map, so the context is left untouched.
  store.set(machineAtom, 'PING')
  expect(store.get(machineAtom)).toBe('done')
  expect(store.get(machineAtom.contextAtom)).toEqual({ total: 3 })
})

test('createReducer builds a function reducer from a map', () => {
  const reducer = createReducer<{ total: number }>({
    ADD: (_get, payload: { n: number }, context) => ({
      total: context.total + payload.n,
    }),
  })

  const machine = createMachine(
    'idle',
    {
      idle: {
        ADD: (_get, payload: { n: number }) => (payload.n > 0 ? 'done' : 'idle'),
      },
      done: { RESET: 'idle' },
    },
    {
      context: () => ({ total: atom(0) }),
      reducer,
    }
  )

  const machineAtom = machine()

  store.set(machineAtom, 'ADD', { n: 4 })
  expect(store.get(machineAtom)).toBe('done')
  expect(store.get(machineAtom.contextAtom)).toEqual({ total: 4 })
})

describe('transition assign', () => {
  test('assign updates context on a taken transition', () => {
    const machine = createMachine(
      'idle',
      {
        idle: {
          START: {
            target: 'running',
            assign: (_get, _payload, context) => ({ ticks: context.ticks + 1 }),
          },
        },
        running: {},
      },
      { context: () => ({ ticks: atom(0) }) }
    )

    const machineAtom = machine()

    store.set(machineAtom, 'START')
    expect(store.get(machineAtom)).toBe('running')
    expect(store.get(machineAtom.contextAtom)).toEqual({ ticks: 1 })
  })

  test('assign runs on a self-loop', () => {
    const machine = createMachine(
      'idle',
      {
        idle: {
          TICK: {
            target: 'idle',
            assign: (_get, _payload, context) => ({ ticks: context.ticks + 1 }),
          },
        },
      },
      { context: () => ({ ticks: atom(0) }) }
    )

    const machineAtom = machine()

    store.set(machineAtom, 'TICK')
    store.set(machineAtom, 'TICK')
    expect(store.get(machineAtom)).toBe('idle')
    expect(store.get(machineAtom.contextAtom)).toEqual({ ticks: 2 })
  })

  test('assign does not run when the guard blocks the transition', () => {
    const machine = createMachine(
      'locked',
      {
        locked: {
          UNLOCK: {
            target: 'unlocked',
            when: (_get, payload: { key: string }) => payload.key === 'ok',
            assign: (_get, _payload, context) => ({ attempts: context.attempts + 1 }),
          },
        },
        unlocked: {},
      },
      { context: () => ({ attempts: atom(0) }) }
    )

    const machineAtom = machine()

    store.set(machineAtom, 'UNLOCK', { key: 'nope' })
    expect(store.get(machineAtom)).toBe('locked')
    expect(store.get(machineAtom.contextAtom)).toEqual({ attempts: 0 })

    store.set(machineAtom, 'UNLOCK', { key: 'ok' })
    expect(store.get(machineAtom)).toBe('unlocked')
    expect(store.get(machineAtom.contextAtom)).toEqual({ attempts: 1 })
  })

  test('assign does not run for an event with no transition', () => {
    const machine = createMachine(
      'idle',
      {
        idle: { GO: { target: 'done', assign: () => ({ count: 1 }) } },
        done: {},
      },
      { context: () => ({ count: atom(0) }) }
    )

    const machineAtom = machine()

    // @ts-expect-error unknown event for 'idle'
    store.set(machineAtom, 'NOPE')
    expect(store.get(machineAtom)).toBe('idle')
    expect(store.get(machineAtom.contextAtom)).toEqual({ count: 0 })
  })

  test('only the winning candidate assign runs', () => {
    const machine = createMachine(
      'a',
      {
        a: {
          GO: [
            { target: 'first', assign: () => ({ picked: 'first' }) },
            { target: 'second', assign: () => ({ picked: 'second' }) },
          ],
        },
        first: {},
        second: {},
      },
      { context: () => ({ picked: atom('none') }) }
    )

    const machineAtom = machine()

    store.set(machineAtom, 'GO')
    expect(store.get(machineAtom)).toBe('first')
    expect(store.get(machineAtom.contextAtom)).toEqual({ picked: 'first' })
  })

  test('a blocked guard falls through to the next candidate assign', () => {
    const machine = createMachine(
      'a',
      {
        a: {
          GO: [
            {
              target: 'first',
              when: () => false,
              assign: () => ({ picked: 'first' }),
            },
            { target: 'second', assign: () => ({ picked: 'second' }) },
          ],
        },
        first: {},
        second: {},
      },
      { context: () => ({ picked: atom('none') }) }
    )

    const machineAtom = machine()

    store.set(machineAtom, 'GO')
    expect(store.get(machineAtom)).toBe('second')
    expect(store.get(machineAtom.contextAtom)).toEqual({ picked: 'second' })
  })

  test('assign overrides the reducer on colliding keys and keeps its other keys', () => {
    const machine = createMachine(
      'a',
      { a: { GO: { target: 'b', assign: () => ({ count: 10 }) } }, b: {} },
      {
        context: () => ({ count: atom(0), seen: atom(0) }),
        reducer: (_get, _event, _payload, context) => ({
          count: context.count + 1,
          seen: context.seen + 1,
        }),
      }
    )

    const machineAtom = machine()

    store.set(machineAtom, 'GO')
    expect(store.get(machineAtom.contextAtom)).toEqual({ count: 10, seen: 1 })
  })

  test('explicit dispatch context overrides the assign', () => {
    const machine = createMachine(
      'a',
      { a: { GO: { target: 'b', assign: () => ({ count: 10 }) } }, b: {} },
      { context: () => ({ count: atom(0) }) }
    )

    const machineAtom = machine()

    store.set(machineAtom.dispatch, 'GO', undefined, { context: { count: 99 } })
    expect(store.get(machineAtom.contextAtom)).toEqual({ count: 99 })
  })

  test('assign reads the getter', () => {
    const nowAtom = atom(1000)

    const machine = createMachine(
      'a',
      {
        a: {
          GO: {
            target: 'b',
            assign: (get) => ({ startedAt: get(nowAtom) }),
          },
        },
        b: {},
      },
      { context: () => ({ startedAt: atom(0) }) }
    )

    const machineAtom = machine()

    store.set(machineAtom, 'GO')
    expect(store.get(machineAtom.contextAtom)).toEqual({ startedAt: 1000 })
  })

  test('assign return type is checked against the context', () => {
    createMachine(
      'a',
      {
        a: {
          // @ts-expect-error `nope` is not a context key
          GO: {
            target: 'a',
            assign: () => ({ nope: 1 }),
          },
        },
      },
      { context: () => ({ count: atom(0) }) }
    )
  })

  test('assign can declare the event payload', () => {
    const machine = createMachine(
      'idle',
      {
        idle: {
          TICK: {
            target: 'idle',
            assign: (_get, payload: { by: string }, context) => ({
              ticks: context.ticks + 1,
              lastBy: payload.by,
            }),
          },
        },
      },
      { context: () => ({ ticks: atom(0), lastBy: atom('') }) }
    )

    const machineAtom = machine()

    store.set(machineAtom, 'TICK', { by: 'cron' })
    expect(store.get(machineAtom.contextAtom)).toEqual({
      ticks: 1,
      lastBy: 'cron',
    })

    // @ts-expect-error the assign declared `{ by: string }`
    store.set(machineAtom, 'TICK', { by: 123 })
  })

  test('assign runs from an ALL fallback transition', () => {
    const machine = createMachine(
      'a',
      {
        [ALL]: {
          RESET: {
            target: 'a',
            assign: (_get, _payload, context) => ({ resets: context.resets + 1 }),
          },
        },
        a: { GO: 'b' },
        b: { OTHER: 'b' },
      },
      { context: () => ({ resets: atom(0) }) }
    )

    const machineAtom = machine()

    store.set(machineAtom, 'GO')
    store.set(machineAtom, 'RESET')
    expect(store.get(machineAtom)).toBe('a')
    expect(store.get(machineAtom.contextAtom)).toEqual({ resets: 1 })
  })

  test('assign on a context-less machine does not throw', () => {
    const machine = createMachine('a', {
      a: { GO: { target: 'b', assign: () => ({}) } },
      b: {},
    })

    const machineAtom = machine()

    store.set(machineAtom, 'GO')
    expect(store.get(machineAtom)).toBe('b')
    expect(store.get(machineAtom.contextAtom)).toEqual({})
  })
})
