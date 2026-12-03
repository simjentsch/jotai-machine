import { atom, createStore } from 'jotai/vanilla'
import { expectTypeOf } from 'vitest'
import { createActor } from './create-actor'
import { createMachine } from './create-machine'

const machine = createMachine(
  'idling',
  {
    idling: {
      SPEED_UP: (get, payload: { by: number }) =>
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

test('Reads the initial state and dispatches events', () => {
  const store = createStore()
  const actor = createActor(machine, { store })

  expect(actor.getState()).toBe('idling')

  actor.dispatch('SPEED_UP', { by: 20 })
  expect(actor.getState()).toBe('fast')

  actor.dispatch('SLOW_DOWN')
  expect(actor.getState()).toBe('slow')
})

test('subscribe reports prev and event for actor dispatches', () => {
  const store = createStore()
  const actor = createActor(machine, { store })

  const snapshots: Array<{
    state: string
    prev: string | undefined
    event: string | symbol | undefined
    context: { fastSpeed: number; slowSpeed: number }
  }> = []

  actor.subscribe((snapshot) => snapshots.push(snapshot))

  actor.dispatch('SPEED_UP', { by: 20 })

  expect(snapshots).toHaveLength(1)
  expect(snapshots[0]).toEqual({
    state: 'fast',
    prev: 'idling',
    event: 'SPEED_UP',
    context: { fastSpeed: 100, slowSpeed: 50 },
  })

  actor.dispatch('SLOW_DOWN')

  expect(snapshots).toHaveLength(2)
  expect(snapshots[1]).toMatchObject({
    state: 'slow',
    prev: 'fast',
    event: 'SLOW_DOWN',
  })
})

test('subscribe does not report a dispatch that leaves the state unchanged', () => {
  const store = createStore()
  const actor = createActor(machine, { store })
  const listener = vi.fn()
  actor.subscribe(listener)

  // `SLOW_DOWN` is not defined while idling.
  actor.dispatch('SLOW_DOWN')

  expect(listener).not.toHaveBeenCalled()
  expect(actor.getState()).toBe('idling')
})

test('subscribe reports direct stateAtom writes without prev or event', () => {
  const store = createStore()
  const actor = createActor(machine, { store })
  const listener = vi.fn()
  actor.subscribe(listener)

  store.set(actor.stateAtom, 'fast')

  expect(listener).toHaveBeenCalledTimes(1)
  expect(listener).toHaveBeenCalledWith({
    state: 'fast',
    prev: undefined,
    event: undefined,
    context: { fastSpeed: 100, slowSpeed: 50 },
  })
})

test('unsubscribe stops notifications', () => {
  const store = createStore()
  const actor = createActor(machine, { store })
  const listener = vi.fn()
  const unsubscribe = actor.subscribe(listener)

  actor.dispatch('SPEED_UP', { by: 20 })
  expect(listener).toHaveBeenCalledTimes(1)

  unsubscribe()
  actor.dispatch('SLOW_DOWN')
  expect(listener).toHaveBeenCalledTimes(1)
})

test('matches accepts a single state or a list', () => {
  const store = createStore()
  const actor = createActor(machine, { store })

  expect(actor.matches('idling')).toBe(true)
  expect(actor.matches('fast')).toBe(false)
  expect(actor.matches(['fast', 'slow'])).toBe(false)

  actor.dispatch('SPEED_UP', { by: 20 })

  expect(actor.matches('fast')).toBe(true)
  expect(actor.matches(['idling', 'fast'])).toBe(true)
})

test('State and event types flow through the actor', () => {
  const store = createStore()
  const actor = createActor(machine, { store })

  expectTypeOf(actor.getState()).toEqualTypeOf<'idling' | 'slow' | 'fast'>()

  actor.dispatch('SPEED_UP', { by: 1 })
  // @ts-expect-error wrong payload for SPEED_UP
  actor.dispatch('SPEED_UP', { by: 'fast' })
  // @ts-expect-error unknown event
  actor.dispatch('FLY')

  expectTypeOf(actor.getContext()).toEqualTypeOf<{
    fastSpeed: number
    slowSpeed: number
  }>()
})

test('matches and select derive atoms from the machine', () => {
  const store = createStore()
  const machineAtom = machine()

  const isMoving = machineAtom.matches(['slow', 'fast'])
  const speedLabel = machineAtom.select(
    (state, context) => `${state}:${context.fastSpeed}`
  )

  expect(store.get(isMoving)).toBe(false)
  expect(store.get(speedLabel)).toBe('idling:100')

  store.set(machineAtom, 'SPEED_UP', { by: 20 })

  expect(store.get(isMoving)).toBe(true)
  expect(store.get(speedLabel)).toBe('fast:100')
})

test('Dispatch context sugar updates the actor context', () => {
  const store = createStore()
  const actor = createActor(machine, { store })

  actor.dispatch('SPEED_UP', { by: 20 }, { context: { slowSpeed: 30 } })

  expect(actor.getContext()).toEqual({ fastSpeed: 100, slowSpeed: 30 })
})

test('Context atoms are shared by reference across actors', () => {
  const store = createStore()
  const sharedSlowSpeed = atom(10)

  const first = createActor(machine, {
    store,
    context: { slowSpeed: sharedSlowSpeed },
  })
  const second = createActor(machine, {
    store,
    context: { slowSpeed: sharedSlowSpeed },
  })

  store.set(sharedSlowSpeed, 20)

  expect(first.getContext().slowSpeed).toBe(20)
  expect(second.getContext().slowSpeed).toBe(20)

  first.dispatch('SPEED_UP', { by: 20 }, { context: { slowSpeed: 40 } })

  expect(second.getContext().slowSpeed).toBe(40)
})

test('Exposes the context atoms for advanced wiring', () => {
  const store = createStore()
  const actor = createActor(machine, { store })

  expect(store.get(actor.contextAtoms.fastSpeed)).toBe(100)

  store.set(actor.contextAtom, { fastSpeed: 250 })

  expect(actor.getContext()).toEqual({ fastSpeed: 250, slowSpeed: 50 })
})

test('Reducer updates context through the actor', () => {
  const store = createStore()
  const reducible = createMachine(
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
  const actor = createActor(reducible, { store })

  actor.dispatch('SPEED_UP')

  expect(actor.getState()).toBe('slow')
  expect(actor.getContext()).toEqual({ ticks: 1 })

  actor.dispatch('SLOW_DOWN')

  expect(actor.getContext()).toEqual({ ticks: 2 })
})
