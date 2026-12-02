import type {
  Actor,
  ActorListener,
  ContextData,
  CreateActorStoreOptions,
  DispatchArgsWithContext,
  EventMap,
  EventName,
  Machine,
  MachineStatePrimitive,
} from './types'

const toArray = <T>(value: T | T[]): T[] =>
  Array.isArray(value) ? value : [value]

/**
 * Wrap a machine in a store-scoped actor. The actor owns one machine
 * instance and reads/writes its state and context through the given store.
 *
 * - `subscribe` reports actor-mediated dispatches, with `prev` and `event`.
 * - Writing `stateAtom` directly via the store changes the state but produces
 *   a snapshot without `prev`/`event`.
 * - Context atoms are shared by reference, so the same atom passed to two
 *   actors shares its value. Per-actor data needs per-actor atoms.
 */
const createActor = <
  State extends MachineStatePrimitive,
  Events extends EventMap,
  Context extends ContextData,
>(
  machine: Machine<State, Events, Context>,
  options: CreateActorStoreOptions<Context>
): Actor<State, Events, Context> => {
  const { store } = options
  const machineAtom = machine({ context: options.context })
  const { stateAtom, contextAtom, contextAtoms } = machineAtom

  const listeners = new Set<ActorListener<State, Context>>()
  let lastState = store.get(stateAtom)
  let pendingEvent: EventName | undefined

  const getState = (): State => store.get(stateAtom)
  const getContext = (): Context => store.get(contextAtom) as Context

  store.sub(stateAtom, () => {
    const state = getState()
    const prev = lastState
    const event = pendingEvent
    lastState = state
    pendingEvent = undefined

    const snapshot = {
      state,
      prev: event === undefined ? undefined : prev,
      event,
      context: getContext(),
    }
    for (const listener of listeners) {
      listener(snapshot)
    }
  })

  const dispatch = (
    ...args: DispatchArgsWithContext<Events, Context>
  ): State => {
    const before = getState()
    pendingEvent = args[0] as EventName
    store.set(machineAtom.dispatch, ...args)
    // A dispatch that does not change state never notifies, so drop the
    // captured event to keep it from leaking into the next real change.
    if (getState() === before) {
      pendingEvent = undefined
    }
    return getState()
  }

  const matches = (states: State | State[]): boolean =>
    toArray(states).includes(getState())

  const subscribe = (listener: ActorListener<State, Context>): (() => void) => {
    listeners.add(listener)
    return () => {
      listeners.delete(listener)
    }
  }

  return {
    dispatch,
    getState,
    getContext,
    matches,
    subscribe,
    stateAtom,
    contextAtom,
    contextAtoms,
  }
}

export { createActor }
