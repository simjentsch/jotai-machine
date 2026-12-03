import type { Atom, Getter, PrimitiveAtom, WritableAtom } from 'jotai/vanilla'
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

// Positional arguments handed to a transition resolver or guard, mirroring
// Jotai's read/write signatures.
type TransitionArgs<Payload, Context = unknown> = [
  get: Getter,
  payload: Payload,
  context: Readonly<Context>,
]

type TransitionResolver<State, Context, Payload> = (
  get: Getter,
  payload: Payload,
  context: Readonly<Context>
) => State | undefined

type TransitionGuard<State, Context, Payload> = {
  target: State
  when?: (get: Getter, payload: Payload, context: Readonly<Context>) => boolean
}

type TransitionCandidate<State, Context, Payload> =
  | State
  | TransitionResolver<State, Context, Payload>
  | TransitionGuard<State, Context, Payload>

type TransitionSpec<State, Context, Payload> =
  | TransitionCandidate<State, Context, Payload>
  | ReadonlyArray<TransitionCandidate<State, Context, Payload>>

// The transitions argument is typed loosely so `get` and `context` are
// contextually typed while the payload type is read back out of the resolver
// and guard signatures (see `EventsOf`). A `const` type parameter keeps the
// target literals narrow so the state union stays precise.
/* eslint-disable @typescript-eslint/no-explicit-any */
type ResolverInput<Context> = (
  get: Getter,
  payload: any,
  context: Readonly<Context>
) => MachineStatePrimitive | undefined

type CandidateInput<Context> =
  | MachineStatePrimitive
  | ResolverInput<Context>
  | {
      target: MachineStatePrimitive
      when?: (get: Getter, payload: any, context: Readonly<Context>) => boolean
    }
/* eslint-enable @typescript-eslint/no-explicit-any */

type SpecInput<Context> =
  | CandidateInput<Context>
  | ReadonlyArray<CandidateInput<Context>>

type TransitionsInput<Context> = {
  [state: string | symbol]: {
    [event: string | symbol]: SpecInput<Context>
  }
}

type Transitions<Context extends ContextData> = TransitionsInput<Context>

type CandidateState<C> = C extends (
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  get: any,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  payload: any,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  context: any
) => infer R
  ? NonNullable<R>
  : C extends { target: infer S }
    ? S
    : C

type SpecState<S> =
  S extends ReadonlyArray<infer C> ? CandidateState<C> : CandidateState<S>

type StatesOf<T> = {
  [K in keyof T]: { [E in keyof T[K]]: SpecState<T[K][E]> }[keyof T[K]]
}[keyof T]

/* eslint-disable @typescript-eslint/no-explicit-any */
type CandidatePayload<C> = C extends {
  when: (get: any, payload: infer P, context: any) => boolean
}
  ? P
  : C extends (get: any, payload: infer P, context: any) => unknown
    ? P
    : never
/* eslint-enable @typescript-eslint/no-explicit-any */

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

// A machine-level reducer. Runs when a dispatched event takes a transition and
// merges the returned partial into the context. Returning `void` leaves the
// context untouched. Events that match no transition do not run the reducer.
type ContextReducer<Context extends ContextData> = (
  get: Getter,
  event: EventName,
  payload: unknown,
  context: Readonly<Context>
) => Partial<Context> | void

// A single handler in a `ReducerMap`, keyed by event. The payload is annotated
// per handler, so the value uses `any` to keep the narrower annotation
// assignable under strict function types.
/* eslint-disable @typescript-eslint/no-explicit-any */
type ReducerHandler<Context extends ContextData> = (
  get: Getter,
  payload: any,
  context: Readonly<Context>
) => Partial<Context> | void
/* eslint-enable @typescript-eslint/no-explicit-any */

// A map of event name to reducer handler, contextually typed by the machine's
// context. `createMachine` accepts one directly, or build one with
// `createReducer`.
type ReducerMap<Context extends ContextData> = Record<
  EventName,
  ReducerHandler<Context>
>

// What the `createMachine` `reducer` option accepts: a single function that
// sees the event, or a map keyed by event.
type ReducerInput<Context extends ContextData> =
  | ContextReducer<Context>
  | ReducerMap<Context>

type Machine<State, Events extends EventMap, Context extends ContextData> = (
  actorOptions?: CreateActorOptions<Context>
) => MachineAtom<State, Events, Context>

type CreateMachineOptions<C extends ContextData> = {
  context?: ContextAtomsCreator<C>
  // `NoInfer` keeps the reducer from contributing to `C`. Otherwise the return
  // types of the map handlers become inference candidates and a handler that
  // returns a subset of the context can pin `C` to that subset.
  reducer?: ReducerInput<NoInfer<C>>
}

type CreateActorOptions<C extends ContextData> = {
  context?: Partial<ContextAtoms<C>>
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
  // The primitive state atom. Writing it directly jumps to a state without
  // going through a transition.
  stateAtom: PrimitiveAtom<State>
  contextAtom: ContextAtom<Context>
  contextAtoms: ContextAtoms<Context>
  dispatch: WritableAtom<State, DispatchArgsWithContext<Events, Context>, State>
  // Derived helpers that read the machine from a store.
  matches: (states: State | State[]) => Atom<boolean>
  select: <R>(fn: (state: State, context: Context) => R) => Atom<R>
}

// Minimal structural view of a Jotai vanilla store. Using the shape rather
// than `ReturnType<typeof createStore>` keeps the public type free of Jotai's
// internal store revisions.
type Store = {
  get: <Value>(atom: Atom<Value>) => Value
  set: <Value, Args extends unknown[], Result>(
    atom: WritableAtom<Value, Args, Result>,
    ...args: Args
  ) => Result
  sub: (atom: Atom<unknown>, listener: () => void) => () => void
}

type CreateActorStoreOptions<C extends ContextData> = {
  store: Store
  context?: Partial<ContextAtoms<C>>
}

type ActorSnapshot<State, Context extends ContextData> = {
  state: State
  // `prev` and `event` are only populated for actor-mediated dispatches.
  // Direct writes to `stateAtom` leave them `undefined`.
  prev: State | undefined
  event: EventName | undefined
  context: Context
}

type ActorListener<State, Context extends ContextData> = (
  snapshot: ActorSnapshot<State, Context>
) => void

type Actor<State, Events extends EventMap, Context extends ContextData> = {
  dispatch: (...args: DispatchArgsWithContext<Events, Context>) => State
  getState: () => State
  getContext: () => Context
  matches: (states: State | State[]) => boolean
  subscribe: (listener: ActorListener<State, Context>) => () => void
  stateAtom: PrimitiveAtom<State>
  contextAtom: ContextAtom<Context>
  contextAtoms: ContextAtoms<Context>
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
  StatesOf,
  EventsOf,
  DispatchArgs,
  DispatchOptions,
  DispatchArgsWithContext,
  ExtractState,
  ExtractEvent,
  CreateMachineOptions,
  CreateActorOptions,
  CreateActorStoreOptions,
  ContextReducer,
  ReducerHandler,
  ReducerMap,
  ReducerInput,
  ActorSnapshot,
  ActorListener,
  Actor,
  Store,
  MachineAtom,
  Machine,
}
