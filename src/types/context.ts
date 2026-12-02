import type { WritableAtom } from 'jotai/vanilla'

type ContextData<T = unknown> = Record<string, T> | undefined

// A record of writable atoms keyed by context field. The setter argument is
// wrapped in `NoInfer` so it does not participate in inference: only the
// atom's read value should drive the inferred context shape.
type ContextAtoms<C extends ContextData> = {
  [K in keyof C]: WritableAtom<C[K], [NoInfer<C[K]>], void>
}

type ContextAtomsCreator<C extends ContextData> = () => ContextAtoms<C>

type ContextAtom<C extends ContextData> = WritableAtom<C, [Partial<C>], void>

export type { ContextData, ContextAtoms, ContextAtomsCreator, ContextAtom }
