/** Un pas gardé ; `merge` et `at` regroupent une suite de frappes en un seul. */
export type Past<D> = { draft: D; merge?: string; at?: number };
export type Timeline<D> = { draft: D; past: Past<D>[]; future: D[] };
export const PAST_MAX = 200;

/** Un pas en arrière ; `null` s'il n'y en a plus. */
export function stepBack<D>({ draft, past, future }: Timeline<D>): Timeline<D> | null {
  const last = past.at(-1);
  return last ? { draft: last.draft, past: past.slice(0, -1), future: [...future, draft] } : null;
}
/** Le pas défait, refait ; `null` si un geste est passé depuis. */
export function stepForward<D>({ draft, past, future }: Timeline<D>): Timeline<D> | null {
  if (!future.length) return null;
  return {
    draft: future.at(-1)!,
    past: [...past, { draft }].slice(-PAST_MAX),
    future: future.slice(0, -1),
  };
}
