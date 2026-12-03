import { atom, createStore } from 'jotai/vanilla'
import { expectTypeOf } from 'vitest'
import { createActor } from './create-actor'
import { ALL, createMachine } from './create-machine'

let store: ReturnType<typeof createStore>

beforeEach(() => {
  store = createStore()
})

describe('payload passthrough', () => {
  test('passes the payload object through to a resolver', () => {
    const seen: unknown[] = []
    const machine = createMachine('a', {
      a: {
        GO: (get, payload: { id: string; nested: { n: number } }) => {
          seen.push(payload)
          return payload.nested.n > 0 ? 'b' : 'a'
        },
      },
      b: {},
    })
    const machineAtom = machine()

    const payload = { id: 'x', nested: { n: 1 } }
    store.set(machineAtom, 'GO', payload)

    expect(seen).toEqual([payload])
    expect(store.get(machineAtom)).toBe('b')
  })

  test('passes the payload object through to a guard when', () => {
    const seen: unknown[] = []
    const machine = createMachine('a', {
      a: {
        GO: [
          {
            target: 'b',
            when: (get, payload: { ok: boolean }) => {
              seen.push(payload)
              return payload.ok
            },
          },
          'a',
        ],
      },
      b: {},
    })
    const machineAtom = machine()

    store.set(machineAtom, 'GO', { ok: false })

    expect(seen).toEqual([{ ok: false }])
    expect(store.get(machineAtom)).toBe('a')
  })
})

describe('guard ordering and fallbacks', () => {
  test('picks the first guard whose when returns true', () => {
    const machine = createMachine('a', {
      a: {
        GO: [
          { target: 'first', when: () => true },
          { target: 'second', when: () => true },
          'fallback',
        ],
      },
      first: {},
      second: {},
      fallback: {},
    })
    const machineAtom = machine()

    store.set(machineAtom, 'GO')

    expect(store.get(machineAtom)).toBe('first')
  })

  test('falls through a resolver that returns undefined to the next candidate', () => {
    const machine = createMachine('a', {
      a: {
        GO: [(get, payload: { ok: boolean }) => (payload.ok ? 'b' : undefined), 'c'],
      },
      b: {},
      c: {},
    })
    const okAtom = machine()
    const nopeAtom = machine()

    store.set(okAtom, 'GO', { ok: true })
    expect(store.get(okAtom)).toBe('b')

    store.set(nopeAtom, 'GO', { ok: false })
    expect(store.get(nopeAtom)).toBe('c')
  })

  test('a guard without when acts as an unconditional target', () => {
    const machine = createMachine('a', {
      a: { GO: [{ target: 'b' }] },
      b: {},
    })
    const machineAtom = machine()

    store.set(machineAtom, 'GO')

    expect(store.get(machineAtom)).toBe('b')
  })

  test('an empty candidate array ignores the event', () => {
    const machine = createMachine('a', {
      a: { GO: [] },
      b: {},
    })
    const machineAtom = machine()

    store.set(machineAtom, 'GO')

    expect(store.get(machineAtom)).toBe('a')
  })
})

describe('ALL precedence and fallback', () => {
  test('a state-specific transition wins over ALL', () => {
    const machine = createMachine('a', {
      [ALL]: { GO: 'from-all' },
      a: { GO: 'from-a' },
      'from-all': {},
      'from-a': {},
    })
    const machineAtom = machine()

    store.set(machineAtom, 'GO')

    expect(store.get(machineAtom)).toBe('from-a')
  })

  test('falls back to ALL when the current state has no matching event', () => {
    const machine = createMachine('a', {
      [ALL]: { RESET: 'a' },
      a: { GO: 'b' },
      b: { OTHER: 'b' },
    })
    const machineAtom = machine()

    store.set(machineAtom, 'GO')
    expect(store.get(machineAtom)).toBe('b')

    store.set(machineAtom, 'RESET')
    expect(store.get(machineAtom)).toBe('a')
  })
})

describe('no-op events', () => {
  test('an unknown event leaves the state unchanged', () => {
    const machine = createMachine('a', { a: { GO: 'b' }, b: {} })
    const machineAtom = machine()

    // @ts-expect-error unknown event
    store.set(machineAtom, 'NOPE')

    expect(store.get(machineAtom)).toBe('a')
  })

  test('an event that is unknown to the whole machine is ignored', () => {
    const machine = createMachine('a', { a: { GO: 'b' }, b: {} })
    const machineAtom = machine()

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    store.set(machineAtom, 'START' as any)

    expect(store.get(machineAtom)).toBe('a')
  })
})

describe('matches and select', () => {
  test('matches accepts a single state or a list and reacts to state changes', () => {
    const machine = createMachine('idling', {
      idling: { SPEED_UP: 'slow' },
      slow: { SPEED_UP: 'fast' },
      fast: {},
    })
    const machineAtom = machine()

    const isIdling = machineAtom.matches('idling')
    const isMoving = machineAtom.matches(['slow', 'fast'])

    expect(store.get(isIdling)).toBe(true)
    expect(store.get(isMoving)).toBe(false)

    store.set(machineAtom, 'SPEED_UP')

    expect(store.get(isIdling)).toBe(false)
    expect(store.get(isMoving)).toBe(true)
  })

  test('select derives from state and context and reacts to both', () => {
    const machine = createMachine(
      'idling',
      {
        idling: { SPEED_UP: 'fast' },
        fast: {},
      },
      {
        context: () => ({ fastSpeed: atom(100) }),
      }
    )
    const machineAtom = machine()

    const label = machineAtom.select((state, context) => `${state}:${context.fastSpeed}`)

    expect(store.get(label)).toBe('idling:100')

    store.set(machineAtom.contextAtom, { fastSpeed: 250 })
    expect(store.get(label)).toBe('idling:250')

    store.set(machineAtom, 'SPEED_UP')
    expect(store.get(label)).toBe('fast:250')
  })
})

const actorMachine = createMachine(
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

describe('createActor edge cases', () => {
  test('an unknown event does not notify and leaves the state unchanged', () => {
    const actor = createActor(actorMachine, { store })
    const listener = vi.fn()
    actor.subscribe(listener)

    // @ts-expect-error unknown event
    actor.dispatch('NOPE')

    expect(listener).not.toHaveBeenCalled()
    expect(actor.getState()).toBe('idling')
  })

  test('context sugar is visible to subscribers', () => {
    const actor = createActor(actorMachine, { store })
    const listener = vi.fn()
    actor.subscribe(listener)

    actor.dispatch('SPEED_UP', { by: 20 }, { context: { slowSpeed: 30 } })

    expect(listener).toHaveBeenCalledWith({
      state: 'fast',
      prev: 'idling',
      event: 'SPEED_UP',
      context: { fastSpeed: 100, slowSpeed: 30 },
    })
  })

  test('context changes alone do not notify state subscribers', () => {
    const actor = createActor(actorMachine, { store })
    const listener = vi.fn()
    actor.subscribe(listener)

    store.set(actor.contextAtom, { slowSpeed: 30 })

    expect(listener).not.toHaveBeenCalled()
    expect(actor.getContext()).toEqual({ fastSpeed: 100, slowSpeed: 30 })
  })

  test('separate actors do not share state or default context', () => {
    const first = createActor(actorMachine, { store })
    const second = createActor(actorMachine, { store })

    first.dispatch('SPEED_UP', { by: 20 })
    store.set(first.contextAtom, { slowSpeed: 10 })

    expect(second.getState()).toBe('idling')
    expect(second.getContext()).toEqual({ fastSpeed: 100, slowSpeed: 50 })
  })

  test('extracts state, event and context types from a machine', () => {
    const actor = createActor(actorMachine, { store })

    expectTypeOf(actor.getState()).toEqualTypeOf<'idling' | 'slow' | 'fast'>()
    expectTypeOf(actor.getContext()).toEqualTypeOf<{
      fastSpeed: number
      slowSpeed: number
    }>()

    // @ts-expect-error wrong payload for SPEED_UP
    actor.dispatch('SPEED_UP', { by: 'fast' })
  })
})

describe('reducer edge cases', () => {
  test('a reducer on a context-less machine does not throw', () => {
    const machine = createMachine(
      'a',
      { a: { GO: 'b' }, b: {} },
      {
        reducer: () => ({}),
      }
    )
    const machineAtom = machine()

    store.set(machineAtom, 'GO')

    expect(store.get(machineAtom)).toBe('b')
    expect(store.get(machineAtom.contextAtom)).toEqual({})
  })

  test('machine instances keep independent reducer state', () => {
    const machine = createMachine(
      'a',
      { a: { GO: 'a' } },
      {
        context: () => ({ count: atom(0) }),
        reducer: (_get, _event, _payload, context) => ({
          count: context.count + 1,
        }),
      }
    )
    const first = machine()
    const second = machine()

    store.set(first, 'GO')
    store.set(first, 'GO')
    store.set(second, 'GO')

    expect(store.get(first.contextAtom)).toEqual({ count: 2 })
    expect(store.get(second.contextAtom)).toEqual({ count: 1 })
  })

  test('reducer changes alone do not notify state subscribers', () => {
    const machine = createMachine(
      'a',
      { a: { PING: 'a' } },
      {
        context: () => ({ count: atom(0) }),
        reducer: (_get, _event, _payload, context) => ({
          count: context.count + 1,
        }),
      }
    )
    const actor = createActor(machine, { store })
    const listener = vi.fn()
    actor.subscribe(listener)

    // `PING` is a self-transition: it runs the reducer but leaves the state
    // unchanged, so no state subscriber is notified.
    actor.dispatch('PING')

    expect(listener).not.toHaveBeenCalled()
    expect(actor.getContext()).toEqual({ count: 1 })
  })
})

describe('transition assign edge cases', () => {
  test('an assign result is visible in the actor snapshot on a real change', () => {
    const machine = createMachine(
      'a',
      { a: { GO: { target: 'b', assign: () => ({ count: 5 }) } }, b: {} },
      { context: () => ({ count: atom(0) }) }
    )
    const actor = createActor(machine, { store })
    const listener = vi.fn()
    actor.subscribe(listener)

    actor.dispatch('GO')

    expect(listener).toHaveBeenCalledWith({
      state: 'b',
      prev: 'a',
      event: 'GO',
      context: { count: 5 },
    })
  })

  test('assign changes alone do not notify state subscribers', () => {
    const machine = createMachine(
      'a',
      {
        a: {
          PING: {
            target: 'a',
            assign: (_get, _payload, context) => ({ count: context.count + 1 }),
          },
        },
      },
      { context: () => ({ count: atom(0) }) }
    )
    const actor = createActor(machine, { store })
    const listener = vi.fn()
    actor.subscribe(listener)

    // Self-transition: context updates, state does not, so no notification.
    actor.dispatch('PING')

    expect(listener).not.toHaveBeenCalled()
    expect(actor.getContext()).toEqual({ count: 1 })
  })
})
