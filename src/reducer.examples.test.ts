/**
 * Realistic reducer examples. These are evaluated against the current
 * machine-level reducer API to see where it fits and where it fights back.
 *
 * Each block is runnable, so the behaviour is verified rather than described.
 */
import { atom, createStore } from 'jotai/vanilla'
import { createMachine } from './create-machine'
import { createReducer } from './utils/create-reducer'

// ---------------------------------------------------------------------------
// 1. Shopping cart: array accumulation, filtering, reset.
//    Straightforward. `createReducer` gives the shared context type; payloads
//    are typed per handler.
// ---------------------------------------------------------------------------

test('reducer: cart accumulates and removes line items', () => {
  const store = createStore()
  type CartItem = { sku: string; price: number; qty: number }

  const machine = createMachine(
    'browsing',
    {
      browsing: {
        ADD_ITEM: (_get, item: CartItem) =>
          item.qty > 0 ? 'cart' : 'browsing',
      },
      cart: {
        ADD_ITEM: (_get, item: CartItem) =>
          item.qty > 0 ? 'cart' : 'browsing',
        REMOVE_ITEM: (_get, payload: { sku: string }) =>
          payload.sku ? 'cart' : 'cart',
        CLEAR: 'browsing',
      },
    },
    {
      context: () => ({ items: atom<CartItem[]>([]) }),
      reducer: createReducer<{ items: CartItem[] }>({
        ADD_ITEM: (_get, item, context) => ({
          items: [...context.items, item],
        }),
        REMOVE_ITEM: (_get, { sku }, context) => ({
          items: context.items.filter((item) => item.sku !== sku),
        }),
        CLEAR: () => ({ items: [] }),
      }),
    }
  )

  const machineAtom = machine()

  store.set(machineAtom, 'ADD_ITEM', { sku: 'a', price: 10, qty: 1 })
  store.set(machineAtom, 'ADD_ITEM', { sku: 'b', price: 5, qty: 2 })
  expect(store.get(machineAtom)).toBe('cart')
  expect(store.get(machineAtom.contextAtom).items).toEqual([
    { sku: 'a', price: 10, qty: 1 },
    { sku: 'b', price: 5, qty: 2 },
  ])

  store.set(machineAtom, 'REMOVE_ITEM', { sku: 'a' })
  expect(store.get(machineAtom.contextAtom).items).toEqual([
    { sku: 'b', price: 5, qty: 2 },
  ])

  store.set(machineAtom, 'CLEAR')
  expect(store.get(machineAtom)).toBe('browsing')
  expect(store.get(machineAtom.contextAtom).items).toEqual([])
})

// ---------------------------------------------------------------------------
// 2. Signup form: scalar fields, context inferred from the `context` creator.
//    No `createReducer` needed, and the handler payloads are inferred from the
//    transitions, so nothing is declared twice.
// ---------------------------------------------------------------------------

test('reducer: signup form fields', () => {
  const store = createStore()

  const machine = createMachine(
    'editing',
    {
      editing: {
        SET_NAME: (_get, _payload: { name: string }) => 'editing',
        SET_EMAIL: (_get, _payload: { email: string }) => 'editing',
        ACCEPT: 'editing',
        SUBMIT: 'submitting',
      },
      submitting: {
        SUCCEED: 'done',
        FAIL: 'editing',
      },
      done: {},
    },
    {
      context: () => ({
        name: atom(''),
        email: atom(''),
        accepted: atom(false),
      }),
      reducer: {
        SET_NAME: (_get, { name }) => ({ name }),
        SET_EMAIL: (_get, { email }) => ({ email }),
        ACCEPT: () => ({ accepted: true }),
      },
    }
  )

  const machineAtom = machine()

  store.set(machineAtom, 'SET_NAME', { name: 'Ada' })
  store.set(machineAtom, 'SET_EMAIL', { email: 'ada@example.com' })
  store.set(machineAtom, 'ACCEPT')

  expect(store.get(machineAtom.contextAtom)).toEqual({
    name: 'Ada',
    email: 'ada@example.com',
    accepted: true,
  })
})

test('reducer: signup form fields (types in reducer)', () => {
  const store = createStore()

  const machine = createMachine(
    'editing',
    {
      editing: {
        SET_NAME: (_get, _payload)  => 'editing',
        SET_EMAIL: 'editing',
        ACCEPT: 'editing',
        SUBMIT: 'submitting',
      },
      submitting: {
        SUCCEED: 'done',
        FAIL: 'editing',
      },
      done: {},
    },
    {
      context: () => ({
        name: atom(''),
        email: atom(''),
        accepted: atom(false),
      }),
      reducer: {
        SET_NAME: (_get, { name }: { name: string }) => ({ name }),
        SET_EMAIL: (_get, { email }: { email: string }) => ({ email }),
        ACCEPT: () => ({ accepted: true }),
      },
    }
  )

  const machineAtom = machine()

  store.set(machineAtom, 'SET_NAME', { name: 'Ada' })
  store.set(machineAtom, 'SET_EMAIL', { email: 'ada@example.com' })
  store.set(machineAtom, 'ACCEPT')

  expect(store.get(machineAtom.contextAtom)).toEqual({
    name: 'Ada',
    email: 'ada@example.com',
    accepted: true,
  })
})

// ---------------------------------------------------------------------------
// 3. Upload: function reducer with `get` reading an external config atom.
//    Shows the cost of the single-function form: `payload` is `unknown`, so
//    every branch needs a cast.
// ---------------------------------------------------------------------------

test('reducer: upload progress with an external config atom', () => {
  const store = createStore()
  const maxRetriesAtom = atom(3)

  const machine = createMachine(
    'uploading',
    {
      uploading: {
        PROGRESS: (_get, _payload: { loaded: number; total: number }) =>
          'uploading',
        FAIL: (_get, _payload: { error: string; attempt: number }) => 'failed',
      },
      failed: {
        RETRY: (_get, _payload: { attempt: number }) => 'uploading',
      },
    },
    {
      context: () => ({
        loaded: atom(0),
        total: atom(0),
        error: atom<string | undefined>(undefined),
        canRetry: atom(true),
      }),
      reducer: (get, event, payload, _context) => {
        switch (event) {
          case 'PROGRESS': {
            const { loaded, total } = payload as {
              loaded: number
              total: number
            }
            return { loaded, total }
          }
          case 'FAIL': {
            const { error, attempt } = payload as {
              error: string
              attempt: number
            }
            return { error, canRetry: attempt < get(maxRetriesAtom) }
          }
          default:
            return undefined
        }
      },
    }
  )

  const machineAtom = machine()

  store.set(machineAtom, 'PROGRESS', { loaded: 50, total: 100 })
  expect(store.get(machineAtom.contextAtom)).toMatchObject({
    loaded: 50,
    total: 100,
  })

  store.set(machineAtom, 'FAIL', { error: 'network', attempt: 1 })
  expect(store.get(machineAtom)).toBe('failed')
  expect(store.get(machineAtom.contextAtom)).toMatchObject({
    error: 'network',
    canRetry: true,
  })
})

// ---------------------------------------------------------------------------
// 4. Auth session: map reducer using `get` to stamp expiry from a clock atom.
//    This is the best case for the map form: per-event payloads stay typed and
//    `get` is still available.
// ---------------------------------------------------------------------------

test('reducer: auth session expiry via a clock atom', () => {
  const store = createStore()
  const nowAtom = atom(1_000)

  const machine = createMachine(
    'anonymous',
    {
      anonymous: {
        LOGIN: (
          _get,
          _payload: { user: string; token: string; ttlMs: number }
        ) => 'authenticated',
      },
      authenticated: {
        REFRESH: (_get, _payload: { token: string; ttlMs: number }) =>
          'authenticated',
        LOGOUT: 'anonymous',
      },
    },
    {
      context: () => ({
        user: atom<string | null>(null),
        token: atom<string | null>(null),
        expiresAt: atom(0),
      }),
      reducer: {
        LOGIN: (get, { user, token, ttlMs }) => ({
          user,
          token,
          expiresAt: get(nowAtom) + ttlMs,
        }),
        REFRESH: (get, { token, ttlMs }) => ({
          token,
          expiresAt: get(nowAtom) + ttlMs,
        }),
        LOGOUT: () => ({ user: null, token: null, expiresAt: 0 }),
      },
    }
  )

  const machineAtom = machine()

  store.set(machineAtom, 'LOGIN', {
    user: 'ada',
    token: 't1',
    ttlMs: 60_000,
  })
  expect(store.get(machineAtom)).toBe('authenticated')
  expect(store.get(machineAtom.contextAtom)).toEqual({
    user: 'ada',
    token: 't1',
    expiresAt: 61_000,
  })

  store.set(nowAtom, 2_000)
  store.set(machineAtom, 'REFRESH', { token: 't2', ttlMs: 30_000 })
  expect(store.get(machineAtom.contextAtom)).toMatchObject({
    token: 't2',
    expiresAt: 32_000,
  })

  store.set(machineAtom, 'LOGOUT')
  expect(store.get(machineAtom.contextAtom)).toEqual({
    user: null,
    token: null,
    expiresAt: 0,
  })
})

// ---------------------------------------------------------------------------
// 5. Playback counters (from packages/video/.../playback-machine.ts).
//    The counters must only move on a real change, not a self-loop. The
//    reducer now receives the transition, so `prev` is available and no
//    wrapper is needed.
// ---------------------------------------------------------------------------

test('reducer: playback counters use the transition to skip self-loops', () => {
  const store = createStore()

  const machine = createMachine(
    'idle',
    {
      idle: { PLAY: 'playing' },
      playing: { PLAY: 'playing', PAUSE: 'paused', ENDED: 'ended' },
      paused: { PLAY: 'playing', ENDED: 'ended' },
      ended: { PLAY: 'playing', ENDED: 'ended' },
    },
    {
      context: () => ({
        playCount: atom(0),
        loopedCount: atom(0),
        loop: atom(true),
      }),
      reducer: {
        // A real start only when we were not already playing.
        PLAY: (_get, _payload, context, { prev }) =>
          prev !== 'playing' ? { playCount: context.playCount + 1 } : undefined,
        // A completed loop only when looping and we were not already ended.
        ENDED: (_get, _payload, context, { prev }) =>
          context.loop && prev !== 'ended'
            ? { loopedCount: context.loopedCount + 1 }
            : undefined,
      },
    }
  )

  const machineAtom = machine()

  store.set(machineAtom, 'PLAY')
  // idle -> playing: a real start.
  expect(store.get(machineAtom.contextAtom).playCount).toBe(1)

  store.set(machineAtom, 'PLAY')
  // playing -> playing: a self-loop, no new start.
  expect(store.get(machineAtom.contextAtom).playCount).toBe(1)

  store.set(machineAtom, 'PAUSE')
  store.set(machineAtom, 'PLAY')
  // paused -> playing: a real start again.
  expect(store.get(machineAtom.contextAtom).playCount).toBe(2)

  store.set(machineAtom, 'ENDED')
  // playing -> ended: a completed loop.
  expect(store.get(machineAtom.contextAtom).loopedCount).toBe(1)

  store.set(machineAtom, 'ENDED')
  // ended -> ended: a self-loop, no new loop.
  expect(store.get(machineAtom.contextAtom).loopedCount).toBe(1)
})

// ---------------------------------------------------------------------------
// 6. Payload declared in the reducer. `TICK` is a plain target, so the
//    transition does not type its payload. The payload type comes from the
//    reducer handler instead and flows into dispatch.
// ---------------------------------------------------------------------------

test('reducer: payload declared in the reducer map', () => {
  const store = createStore()

  const machine = createMachine(
    'idle',
    {
      idle: { TICK: 'idle' },
    },
    {
      context: () => ({ ticks: atom(0), lastBy: atom('') }),
      reducer: {
        TICK: (_get, payload: { by: string }, context) => ({
          ticks: context.ticks + 1,
          lastBy: payload.by,
        }),
      },
    }
  )

  const machineAtom = machine()

  store.set(machineAtom, 'TICK', { by: 'cron' })
  expect(store.get(machineAtom.contextAtom)).toEqual({
    ticks: 1,
    lastBy: 'cron',
  })

  // The reducer-declared payload flows into dispatch, so the wrong shape is a
  // type error. Remove this directive to see it.
  // @ts-expect-error test wrong input
  store.set(machineAtom, 'TICK', { by: 123 })
})
