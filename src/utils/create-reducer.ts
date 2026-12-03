import type { ContextData, ContextReducer, ReducerMap } from '../types'

/**
 * Build a `ContextReducer` from a map of event name to handler. The context is
 * fixed by the type argument and shared by every handler, while each handler
 * types its own payload.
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
const createReducer = <Context extends ContextData>(
  map: ReducerMap<Context>
): ContextReducer<Context> => {
  return (get, event, payload, context) => map[event]?.(get, payload, context)
}

export { createReducer }
