import { atom } from 'jotai/vanilla'
import type { Getter, WritableAtom } from 'jotai/vanilla'

import type {
  ContextData,
  CreateActorOptions,
  CreateMachineOptions,
  DispatchArgsWithContext,
  DispatchOptions,
  EventName,
  EventsOf,
  Machine,
  MachineAtom,
  MachineStatePrimitive,
  Transitions,
} from './types'
import { machineContextAtom } from './utils/machine-context-atom'

const ALL = Symbol('ALL')

type ResolveArgs<Context> = {
  get: Getter
  context: Readonly<Context>
  payload: unknown
}

const createMachine =
  <
    State extends MachineStatePrimitive,
    T extends Transitions<State>,
    Context extends ContextData = Record<string, never>,
  >(
    initialState: State,
    transitions: T & Transitions<State>,
    createOptions: CreateMachineOptions<Context> = {}
  ): Machine<State, EventsOf<T>, Context> =>
  (actorOptions: CreateActorOptions<Context> = {}) => {
    const stateTable = transitions as Transitions<State>
    const stateAtom = atom<State>(initialState)
    const [contextAtom, contextAtoms] = machineContextAtom(
      createOptions.context,
      actorOptions.context
    )

    const isGuard = (
      candidate: unknown
    ): candidate is {
      target: State
      when?: (args: ResolveArgs<Context>) => boolean
    } =>
      typeof candidate === 'object' &&
      candidate !== null &&
      'target' in candidate

    const resolveCandidate = (
      candidate: unknown,
      args: ResolveArgs<Context>
    ): State | undefined => {
      if (typeof candidate === 'function') {
        return (candidate as (a: ResolveArgs<Context>) => State | undefined)(
          args
        )
      }
      if (isGuard(candidate)) {
        if (!candidate.when || candidate.when(args)) {
          return candidate.target
        }
        return undefined
      }
      return candidate as State
    }

    const resolveSpec = (
      spec: unknown,
      args: ResolveArgs<Context>
    ): State | undefined => {
      const candidates = Array.isArray(spec) ? spec : [spec]
      for (const candidate of candidates) {
        const nextState = resolveCandidate(candidate, args)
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
        const nextState = resolveSpec(spec, {
          get,
          context: get(contextAtom),
          payload,
        })

        if (nextState !== undefined) {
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
        if (options?.context) {
          set(contextAtom, options.context)
        }
        return get(stateAtom)
      }
    )

    const transitionAtom = transitionAtomBase as unknown as MachineAtom<
      State,
      EventsOf<T>,
      Context
    >

    transitionAtom.contextAtom = contextAtom
    transitionAtom.contextAtoms = contextAtoms
    transitionAtom.dispatch = dispatchAtom as WritableAtom<
      State,
      DispatchArgsWithContext<EventsOf<T>, Context>,
      State
    >

    return transitionAtom
  }

export { createMachine, ALL }
