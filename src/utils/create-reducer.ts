import type {
  ContextData,
  ContextReducer,
  MachineStatePrimitive,
  ReducerMap,
} from '../types'

/**
 * Build a `ContextReducer` from a map of event name to handler. The context is
 * fixed by the first type argument and shared by every handler, while each
 * handler types its own payload. The second type argument types the `prev` and
 * `next` states handed to a handler.
 *
 * ```ts
 * const reducer = createReducer<{ total: number }>({
 *   ADD: (_get, payload: { n: number }, context) => ({
 *     total: context.total + payload.n,
 *   }),
 *   RESET: () => ({ total: 0 }),
 * })
 * ```
 *
 * A map can also be passed straight to `createMachine`'s `reducer` option,
 * where the context is inferred from the `context` creator.
 */
const createReducer = <
  Context extends ContextData,
  State = MachineStatePrimitive,
>(
  map: ReducerMap<Context, State>
): ContextReducer<Context, State> => {
  return (get, event, payload, context, transition) =>
    map[event]?.(get, payload, context, transition)
}

export { createReducer }
