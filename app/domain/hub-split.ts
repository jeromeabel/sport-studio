import type { Bundle } from "./bundle.ts";

/** Séances citées par le programme, toutes semaines confondues. */
export function programmeSeances(bundle: Pick<Bundle, "programme"> | null): Set<string> {
  const out = new Set<string>();
  for (const week of bundle?.programme?.schedule ?? [])
    for (const day of Object.values(week.days))
      for (const item of day.items) if ("seance" in item) out.add(item.seance);
  return out;
}

type Split = { slug: string; daily?: boolean | undefined; quick?: boolean | undefined };

/**
 * Page « Séances » (lot 24) : ce qui sert maintenant (`shown` : programme, chaque jour, accès
 * rapide, et tout ce que `keep` cite : favorites, faites récemment), le reste replié (`others`).
 * L'ordre reçu est gardé. Sans rien à montrer d'abord, aucun repli : tout est montré.
 */
export function splitSeances<T extends Split>(
  seances: readonly T[],
  opts: { programme: ReadonlySet<string>; keep: ReadonlySet<string> },
): { shown: T[]; others: T[] } {
  const first = (s: T): boolean =>
    opts.programme.has(s.slug) || opts.keep.has(s.slug) || s.daily === true || s.quick === true;
  const shown = seances.filter(first);
  if (shown.length === 0) return { shown: [...seances], others: [] };
  return { shown, others: seances.filter((s) => !first(s)) };
}
