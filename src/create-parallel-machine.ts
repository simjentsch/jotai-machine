import { atom } from 'jotai/vanilla'
import {
  CreateActorOptions,
  ExtractEvent,
  ParallelChildMachines,
  ParallelContext,
  ParallelMachineAtom,
  ParallelMachineAtoms,
  ParallelMachineState,
} from './types'

/**
 * Create a parallel machine that composes several child machines and
 * broadcasts every dispatched event to all of them.
 *
 * @experimental Parallel machines are not covered by the 1.0.0 stability
 * guarantees. The API, typing (child event payloads currently widen to
 * `unknown`), and dispatch semantics may change in a future release. Prefer
 * `createMachine` for production code.
 */
const createParallelMachine =
  <const TChildMachines extends ParallelChildMachines>(
    childMachines: TChildMachines
  ) =>
  (actorOptions: CreateActorOptions<ParallelContext<TChildMachines>> = {}) => {
    type Event = ExtractEvent<TChildMachines[keyof TChildMachines]>
    type Context = ParallelContext<TChildMachines>

    const childAtoms = Object.fromEntries(
      Object.entries(childMachines).map(([key, machine]) => [
        key,
        machine({ context: actorOptions.context }),
      ])
    ) as unknown as ParallelMachineAtoms<TChildMachines, Context>

    const contextAtom = atom(
      (get) => {
        return Object.values(childAtoms).reduce(
          (acc, childAtom) => ({
            ...acc,
            ...get(childAtom.contextAtom),
          }),
          {} as Context
        )
      },
      (_get, set, newContext: Partial<Context>) => {
        for (const key in childAtoms) {
          set(
            childAtoms[key as keyof typeof childAtoms].contextAtom,
            newContext
          )
        }
      }
    )

    const combinedAtom = atom(
      (get) => {
        const state: Record<string, unknown> = {}
        for (const key in childAtoms) {
          state[key] = get(childAtoms[key as keyof typeof childAtoms])
        }
        return state as ParallelMachineState<TChildMachines>
      },
      (_get, set, event: Event) => {
        for (const key in childAtoms) {
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          set(childAtoms[key as keyof typeof childAtoms], event as any)
        }
      }
    ) as ParallelMachineAtom<TChildMachines, Context>

    const parallelAtoms = Object.fromEntries(
      Object.entries(childAtoms).map(([key, childAtom]) => [
        key,
        Object.assign(
          atom(
            (get) => get(childAtom),
            (_get, set, event: unknown) => {
              // eslint-disable-next-line @typescript-eslint/no-explicit-any
              set(combinedAtom, event as any)
            }
          ),
          { contextAtom: childAtom.contextAtom }
        ),
      ])
    ) as unknown as ParallelMachineAtoms<TChildMachines, Context>

    combinedAtom.atoms = parallelAtoms
    combinedAtom.contextAtom = contextAtom

    return combinedAtom
  }

export { createParallelMachine }
