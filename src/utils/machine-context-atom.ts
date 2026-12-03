import { atom } from 'jotai/vanilla'
import type {
  ContextAtom,
  ContextAtoms,
  ContextAtomsCreator,
  ContextData,
} from '../types'
import { pick } from './pick'

const machineContextAtom = <Context extends ContextData>(
  contextCreator?: ContextAtomsCreator<Context>,
  actorContext?: Partial<ContextAtoms<Context>>
): [ContextAtom<Context>, ContextAtoms<Context>] => {
  const machineContextAtoms: ContextAtoms<Context> | undefined =
    contextCreator?.()
  const machineContextKeys = (
    machineContextAtoms ? Object.keys(machineContextAtoms) : []
  ) as (keyof Context)[]

  if (machineContextKeys.length === 0) {
    const emptyContextAtom = atom({}, () => {
      // No-op for empty context
    }) as unknown as ContextAtom<Context>
    return [emptyContextAtom, {} as ContextAtoms<Context>]
  }

  const contextAtoms = {
    ...machineContextAtoms,
    ...pick(actorContext, machineContextKeys),
  } as ContextAtoms<Context>

  const contextAtom = atom(
    (get) => {
      const ctx: Record<string, unknown> = {}
      for (const key of machineContextKeys) {
        ctx[key as string] = get(contextAtoms[key])
      }
      return ctx as Context
    },
    (_get, set, newContext: Partial<Context>) => {
      for (const key of machineContextKeys) {
        if (key in newContext) {
          set(contextAtoms[key], newContext[key] as never)
        }
      }
    }
  ) as ContextAtom<Context>

  return [contextAtom, contextAtoms] as const
}

export { machineContextAtom }
