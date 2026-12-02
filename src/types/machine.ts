import type { Getter, WritableAtom } from 'jotai/vanilla'
import type {
  ContextAtom,
  ContextAtoms,
  ContextAtomsCreator,
  ContextData,
} from './context'

type MachineStatePrimitive = string | symbol | boolean
type EventName = string | symbol

// A map of event name to payload type, derived from the transitions.
type EventMap = Record<EventName, unknown>

// Arguments handed to a transition resolver or guard.
type TransitionArgs<Payload, Context = unknown> = {
  get: Getter
  context: Readonly<Context>
  payload: Payload
}

type TransitionResolver<State, Context, Payload> = (
  args: TransitionArgs<Payload, Context>
) => State | undefined

type TransitionGuard<State, Payload, Context = unknown> = {
  target: State
  when?: (args: TransitionArgs<Payload, Context>) => boolean
}

type TransitionCandidate<State, Context, Payload> =
  | State
  | TransitionResolver<State, Context, Payload>
  | TransitionGuard<State, Payload, Context>

type TransitionSpec<State, Context, Payload> =
  | TransitionCandidate<State, Context, Payload>
  | ReadonlyArray<TransitionCandidate<State, Context, Payload>>

// The transitions argument is typed loosely and then intersected with the exact
// literal object, so the payload type can be read back out of the resolver and
// guard signatures (see `EventsOf`).
/* eslint-disable @typescript-eslint/no-explicit-any */
type AnyTransitionArgs = { get: Getter; context: any; payload: any }
/* eslint-enable @typescript-eslint/no-explicit-any */

type CandidateInput<State> =
  | State
  | ((args: AnyTransitionArgs) => State | undefined)
  | { target: State; when?: (args: AnyTransitionArgs) => boolean }

type SpecInput<State> =
  | CandidateInput<State>
  | ReadonlyArray<CandidateInput<State>>

type TransitionsInput<State> = {
  [state: string | symbol]: {
    [event: string | symbol]: SpecInput<State>
  }
}

type Transitions<State extends MachineStatePrimitive> = TransitionsInput<State>

type PayloadFromArgs<A> = A extends { payload: infer P } ? P : never

type CandidatePayload<C> = C extends { when: (args: infer A) => boolean }
  ? PayloadFromArgs<A>
  : C extends (args: infer A) => unknown
    ? PayloadFromArgs<A>
    : never

type SpecPayload<S> =
  S extends ReadonlyArray<infer C> ? CandidatePayload<C> : CandidatePayload<S>

type EventNamesOf<T> = { [S in keyof T]: keyof T[S] }[keyof T] & EventName

type EventPayload<T, E extends EventName> = {
  [S in keyof T]: E extends keyof T[S] ? SpecPayload<T[S][E]> : never
}[keyof T]

// Every event name used anywhere in the transitions, mapped to its payload.
// Events that only ever have plain targets or payload-less resolvers get `void`.
type EventsOf<T> = {
  [E in EventNamesOf<T>]: [EventPayload<T, E>] extends [never]
    ? void
    : EventPayload<T, E>
}

// Dispatch arguments are a union of tuples so the payload is checked per event
// at the call site.
type DispatchArgs<Events extends EventMap> = {
  [E in keyof Events]: [event: E, payload?: Events[E]]
}[keyof Events]

type DispatchOptions<Context extends ContextData> = {
  context?: Partial<Context>
}

// Same as `DispatchArgs`, plus the optional context sugar used by `dispatch`.
type DispatchArgsWithContext<
  Events extends EventMap,
  Context extends ContextData,
> = {
  [E in keyof Events]: [
    event: E,
    payload?: Events[E],
    options?: DispatchOptions<Context>,
  ]
}[keyof Events]

type Machine<State, Events extends EventMap, Context extends ContextData> = (
  actorOptions?: CreateActorOptions<Context>
) => MachineAtom<State, Events, Context>

type CreateMachineOptions<C extends ContextData> = {
  context?: ContextAtomsCreator<C>
}

type CreateActorOptions<C extends ContextData> = {
  context?: ContextAtoms<Partial<C>>
}

// Extract the state type from a machine factory. Matching the other slots
// with `any` keeps the conditional from collapsing to `never` when the
// machine is generic.
type ExtractState<T> =
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  T extends Machine<infer State, any, any> ? State : never

// Extract the event-name union from a machine factory.
type ExtractEvent<T> =
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  T extends Machine<any, infer Events, any> ? keyof Events & EventName : never

type MachineAtom<
  State,
  Events extends EventMap,
  Context extends ContextData,
> = WritableAtom<State, DispatchArgs<Events>, State> & {
  contextAtom: ContextAtom<Context>
  contextAtoms: ContextAtoms<Context>
  dispatch: WritableAtom<State, DispatchArgsWithContext<Events, Context>, State>
}

export type {
  MachineStatePrimitive,
  EventName,
  EventMap,
  TransitionArgs,
  TransitionResolver,
  TransitionGuard,
  TransitionCandidate,
  TransitionSpec,
  Transitions,
  EventsOf,
  DispatchArgs,
  DispatchOptions,
  DispatchArgsWithContext,
  ExtractState,
  ExtractEvent,
  CreateMachineOptions,
  CreateActorOptions,
  MachineAtom,
  Machine,
}
