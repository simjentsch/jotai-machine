import type { WritableAtom } from 'jotai/vanilla'
import type { ContextAtom, ContextData } from './context'
import type {
  DispatchArgs,
  ExtractEvent,
  ExtractState,
  Machine,
  MachineAtom,
} from './machine'

type ParallelChildMachines<Context extends ContextData> = Record<
  string,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  Machine<any, any, Partial<Context>>
>

// Helper type for the parallel machine state
type ParallelMachineState<
  TChildMachines extends ParallelChildMachines<Context>,
  Context extends ContextData = Record<string, unknown>,
> = {
  [K in keyof TChildMachines]: ExtractState<TChildMachines[K]>
}

// Helper type for the union of child machine events
type ParallelMachineEvent<
  TChildMachines extends ParallelChildMachines<Context>,
  Context extends ContextData = Record<string, unknown>,
> = {
  [K in keyof TChildMachines]: ExtractEvent<TChildMachines[K]>
}[keyof TChildMachines]

// Parallel dispatch accepts any child event, with an untyped payload.
type ParallelEventMap<
  TChildMachines extends ParallelChildMachines<Context>,
  Context extends ContextData = Record<string, unknown>,
> = {
  [K in ParallelMachineEvent<TChildMachines, Context>]: unknown
}

// Helper type for the atoms property
type ParallelMachineAtoms<
  TChildMachines extends ParallelChildMachines<Context>,
  Context extends ContextData,
> = {
  [K in keyof TChildMachines]: MachineAtom<
    ExtractState<TChildMachines[K]>,
    ParallelEventMap<TChildMachines, Context>,
    Context
  >
}

/**
 * @experimental Parallel machines are not covered by the 1.0.0 stability
 * guarantees. Child event payloads are currently typed as `unknown` and the
 * shape may change in a future release.
 */
type ParallelMachineAtom<
  TChildMachines extends ParallelChildMachines<Context>,
  Context extends ContextData = Record<string, unknown>,
> = WritableAtom<
  ParallelMachineState<TChildMachines>,
  DispatchArgs<ParallelEventMap<TChildMachines, Context>>,
  void
> & {
  atoms: ParallelMachineAtoms<TChildMachines, Context>
  contextAtom: ContextAtom<Context>
}

export type {
  ParallelChildMachines,
  ParallelMachineState,
  ParallelMachineEvent,
  ParallelEventMap,
  ParallelMachineAtoms,
  ParallelMachineAtom,
}
