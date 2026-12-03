import { atom } from 'jotai/vanilla'
import type { Getter, WritableAtom } from 'jotai/vanilla'

import type {
  ContextData,
  ContextReducer,
  CreateActorOptions,
  CreateMachineOptions,
  DispatchArgsWithContext,
  DispatchOptions,
  EventName,
  EventsOf,
  Machine,
  MachineAtom,
  MachineStatePrimitive,
  MergeEvents,
  ReducerMap,
  ReducerMapInput,
  StatesOf,
  TransitionAssign,
  Transitions,
} from './types'
import { machineContextAtom } from './utils/machine-context-atom'
import { createReducer } from './utils/create-reducer'

const ALL = Symbol('ALL')

const createMachine =
  <
    Initial extends MachineStatePrimitive,
    Context extends ContextData = Record<string, never>,
    const T extends Transitions<Context> = Transitions<Context>,
    R extends ReducerMapInput<Context, Initial | StatesOf<T>, EventsOf<T>> = ReducerMapInput<
      Context,
      Initial | StatesOf<T>,
      EventsOf<T>
    >,
  >(
    initialState: Initial,
    transitions: T,
    createOptions: CreateMachineOptions<Context, Initial | StatesOf<T>, EventsOf<T>, R> = {}
  ): Machine<Initial | StatesOf<T>, MergeEvents<EventsOf<T>, R>, Context> =>
  (actorOptions: CreateActorOptions<Context> = {}) => {
    type State = Initial | StatesOf<T>
    const stateTable = transitions as Transitions<Context>
    const stateAtom = atom<State>(initialState)
    const [contextAtom, contextAtoms] = machineContextAtom(
      createOptions.context,
      actorOptions.context
    )

    // Normalize the reducer option: a function is used as-is, a map is folded
    // into a single function by `createReducer`. The map's payload types are
    // derived from the events, so the cast only erases that per-key typing at
    // the call boundary.
    const reducerInput = createOptions.reducer
    const reducer: ContextReducer<Context, State> | undefined =
      typeof reducerInput === 'function'
        ? reducerInput
        : reducerInput
          ? createReducer<Context, State>(reducerInput as unknown as ReducerMap<Context, State>)
          : undefined

    const isGuard = (
      candidate: unknown
    ): candidate is {
      target: State
      when?: (get: Getter, payload: unknown, context: Readonly<Context>) => boolean
      assign?: TransitionAssign<Context, unknown>
    } => typeof candidate === 'object' && candidate !== null && 'target' in candidate

    type Resolved = {
      state: State
      assign?: TransitionAssign<Context, unknown>
    }

    const resolveCandidate = (
      candidate: unknown,
      get: Getter,
      payload: unknown,
      context: Readonly<Context>
    ): Resolved | undefined => {
      if (typeof candidate === 'function') {
        const state = (
          candidate as (
            get: Getter,
            payload: unknown,
            context: Readonly<Context>
          ) => State | undefined
        )(get, payload, context)
        return state === undefined ? undefined : { state }
      }
      if (isGuard(candidate)) {
        if (!candidate.when || candidate.when(get, payload, context)) {
          return { state: candidate.target, assign: candidate.assign }
        }
        return undefined
      }
      // A missing spec (unknown event) lands here as `undefined`; keep it as
      // "no transition" instead of a state.
      return candidate === undefined ? undefined : { state: candidate as State }
    }

    const resolveSpec = (
      spec: unknown,
      get: Getter,
      payload: unknown,
      context: Readonly<Context>
    ): Resolved | undefined => {
      const candidates = Array.isArray(spec) ? spec : [spec]
      for (const candidate of candidates) {
        const resolved = resolveCandidate(candidate, get, payload, context)
        if (resolved !== undefined) {
          return resolved
        }
      }
      return undefined
    }

    const transitionAtomBase = atom<State, [event: EventName, payload?: unknown], State>(
      (get) => get(stateAtom),
      (get, set, event, payload) => {
        const currentState = get(stateAtom)
        const transition = stateTable[currentState as string | symbol]
        const spec = transition?.[event] ?? stateTable[ALL]?.[event]
        // Snapshot the pre-event context once so guards, resolvers, the reducer
        // and the transition's assign all read the same value.
        const context = get(contextAtom)
        const resolved = resolveSpec(spec, get, payload, context)

        if (resolved !== undefined) {
          // The reducer and the assign only run for a taken transition. Their
          // partials are folded into a single context write; the transition's
          // assign wins on colliding keys because it is the more specific one.
          const reduced = reducer?.(get, event, payload, context, {
            prev: currentState,
            next: resolved.state,
          })
          const assigned = resolved.assign?.(get, payload, context)
          if (reduced || assigned) {
            set(contextAtom, { ...reduced, ...assigned })
          }
          set(stateAtom, resolved.state)
          return resolved.state
        }
        return currentState
      }
    )

    const dispatchAtom = atom<
      State,
      [event: EventName, payload?: unknown, options?: DispatchOptions<Context>],
      State
    >(
      (get) => get(stateAtom),
      (get, set, event, payload, options) => {
        set(transitionAtomBase, event, payload)
        // Explicit dispatch context wins over the reducer's partial.
        if (options?.context) {
          set(contextAtom, options.context)
        }
        return get(stateAtom)
      }
    )

    const matches = (states: State | State[]) => {
      const candidates = Array.isArray(states) ? states : [states]
      return atom((get) => candidates.includes(get(stateAtom)))
    }

    const select = <Result>(fn: (state: State, context: Context) => Result) =>
      atom((get) => fn(get(stateAtom), get(contextAtom)))

    type MergedEvents = MergeEvents<EventsOf<T>, R>

    const transitionAtom = transitionAtomBase as unknown as MachineAtom<
      State,
      MergedEvents,
      Context
    >

    transitionAtom.stateAtom = stateAtom
    transitionAtom.contextAtom = contextAtom
    transitionAtom.contextAtoms = contextAtoms
    transitionAtom.matches = matches
    transitionAtom.select = select
    transitionAtom.dispatch = dispatchAtom as WritableAtom<
      State,
      DispatchArgsWithContext<MergedEvents, Context>,
      State
    >

    return transitionAtom
  }

export { createMachine, ALL }
