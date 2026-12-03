import type { WritableAtom } from 'jotai/vanilla'
import type { ContextAtom, ContextData } from './context'
import type {
  DispatchArgs,
  ExtractEvent,
  ExtractState,
  Machine,
  MachineAtom,
} from './machine'

// Any machine-like factory. Kept structurally loose (rather than
// `Machine<any, any, any>`) because the per-event dispatch signature is
// contravariant and would reject concrete machines under strict mode.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyMachine = (...args: any[]) => any

type ParallelChildMachines = Record<string, AnyMachine>

// A child's context, or `never` for the `Record<string, never>` fallback that
// context-less machines carry.
type ChildContext<T> =
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  T extends Machine<any, any, infer C>
    ? C extends Record<string, never>
      ? never
      : C extends undefined
        ? never
        : C
    : never

type UnionToIntersection<U> = (
  U extends unknown ? (arg: U) => void : never
) extends (arg: infer I) => void
  ? I
  : never

// The parallel context is the merge (intersection) of every child context.
// Context-less children contribute nothing.
type MergedContext<TChildMachines extends ParallelChildMachines> =
  UnionToIntersection<ChildContext<TChildMachines[keyof TChildMachines]>>

type ParallelContext<TChildMachines extends ParallelChildMachines> = [
  MergedContext<TChildMachines>,
] extends [never]
  ? Record<string, never>
  : MergedContext<TChildMachines> extends ContextData
    ? MergedContext<TChildMachines>
    : Record<string, never>

// Helper type for the parallel machine state
type ParallelMachineState<TChildMachines extends ParallelChildMachines> = {
  [K in keyof TChildMachines]: ExtractState<TChildMachines[K]>
}

// Helper type for the union of child machine events
type ParallelMachineEvent<TChildMachines extends ParallelChildMachines> = {
  [K in keyof TChildMachines]: ExtractEvent<TChildMachines[K]>
}[keyof TChildMachines]

// Parallel dispatch accepts any child event, with an untyped payload.
type ParallelEventMap<TChildMachines extends ParallelChildMachines> = {
  [K in ParallelMachineEvent<TChildMachines>]: unknown
}

// Helper type for the atoms property
type ParallelMachineAtoms<
  TChildMachines extends ParallelChildMachines,
  Context extends ContextData,
> = {
  [K in keyof TChildMachines]: MachineAtom<
    ExtractState<TChildMachines[K]>,
    ParallelEventMap<TChildMachines>,
    Context
  >
}

/**
 * @experimental Parallel machines are not covered by the 1.0.0 stability
 * guarantees. Child event payloads are currently typed as `unknown` and the
 * shape may change in a future release.
 */
type ParallelMachineAtom<
  TChildMachines extends ParallelChildMachines,
  Context extends ContextData,
> = WritableAtom<
  ParallelMachineState<TChildMachines>,
  DispatchArgs<ParallelEventMap<TChildMachines>>,
  void
> & {
  atoms: ParallelMachineAtoms<TChildMachines, Context>
  contextAtom: ContextAtom<Context>
}

export type {
  ParallelChildMachines,
  ParallelContext,
  ParallelMachineState,
  ParallelMachineEvent,
  ParallelEventMap,
  ParallelMachineAtoms,
  ParallelMachineAtom,
}
