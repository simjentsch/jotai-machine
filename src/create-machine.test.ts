import { atom, createStore } from 'jotai/vanilla'
import type { Getter } from 'jotai/vanilla'
import { expectTypeOf } from 'vitest'
import { ALL, createMachine } from './create-machine'
import type { ExtractEvent, ExtractState, TransitionArgs } from './types'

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
      SPEED_UP: ({ payload }: { payload: { by: number } }) =>
        payload.by >= 10 ? 'fast' : 'slow',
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
        HEAT: ({
          get,
          payload,
          context,
        }: TransitionArgs<{ by: number }, { limit: number }>) =>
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
          when: ({ payload }: { payload: { n: number } }) => payload.n > 10,
        },
        {
          target: 'low',
          when: ({ payload }: { payload: { n: number } }) => payload.n > 0,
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
          when: ({ payload }: { payload: { key: string } }) =>
            payload.key === 'ok',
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
      TRY: ({ payload }: { payload: { ready: boolean } }) =>
        payload.ready ? 'ready' : undefined,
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
        SPEED_UP: ({ payload }: { payload: { by: number } }) =>
          payload.by >= 10 ? 'fast' : 'slow',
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
      HEAT: ({ get }: { get: Getter }) =>
        get(thresholdAtom) > 0 ? 'hot' : 'cold',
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
