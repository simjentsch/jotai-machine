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
    R extends ReducerMapInput<
      Context,
      Initial | StatesOf<T>,
      EventsOf<T>
    > = ReducerMapInput<Context, Initial | StatesOf<T>, EventsOf<T>>,
  >(
    initialState: Initial,
    transitions: T,
    createOptions: CreateMachineOptions<
      Context,
      Initial | StatesOf<T>,
      EventsOf<T>,
      R
    > = {}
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
          ? createReducer<Context, State>(
              reducerInput as unknown as ReducerMap<Context, State>
            )
          : undefined

    const isGuard = (
      candidate: unknown
    ): candidate is {
      target: State
      when?: (
        get: Getter,
        payload: unknown,
        context: Readonly<Context>
      ) => boolean
    } =>
      typeof candidate === 'object' &&
      candidate !== null &&
      'target' in candidate

    const resolveCandidate = (
      candidate: unknown,
      get: Getter,
      payload: unknown,
      context: Readonly<Context>
    ): State | undefined => {
      if (typeof candidate === 'function') {
        return (
          candidate as (
            get: Getter,
            payload: unknown,
            context: Readonly<Context>
          ) => State | undefined
        )(get, payload, context)
      }
      if (isGuard(candidate)) {
        if (!candidate.when || candidate.when(get, payload, context)) {
          return candidate.target
        }
        return undefined
      }
      return candidate as State
    }

    const resolveSpec = (
      spec: unknown,
      get: Getter,
      payload: unknown,
      context: Readonly<Context>
    ): State | undefined => {
      const candidates = Array.isArray(spec) ? spec : [spec]
      for (const candidate of candidates) {
        const nextState = resolveCandidate(candidate, get, payload, context)
        if (nextState !== undefined) {
          return nextState
        }
      }
      return undefined
    }

    const transitionAtomBase = atom<
      State,
      [event: EventName, payload?: unknown],
      State
    >(
      (get) => get(stateAtom),
      (get, set, event, payload) => {
        const currentState = get(stateAtom)
        const transition = stateTable[currentState as string | symbol]
        const spec = transition?.[event] ?? stateTable[ALL]?.[event]
        const nextState = resolveSpec(spec, get, payload, get(contextAtom))

        if (nextState !== undefined) {
          // The reducer only runs for a taken transition. Guards and resolvers
          // above read the pre-event context; the partial commits here.
          const reduced = reducer?.(get, event, payload, get(contextAtom), {
            prev: currentState,
            next: nextState,
          })
          if (reduced) {
            set(contextAtom, reduced)
          }
          set(stateAtom, nextState)
          return nextState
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
