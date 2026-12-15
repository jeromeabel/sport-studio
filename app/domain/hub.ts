import { EXERCISE_TYPES, SEANCE_TYPES, type ExerciseType, type SeanceType } from "./schema.ts";

/**
 * Page « Exercices » (lot 14b) : la grille des séances (puces de type, favorites d'abord) et le
 * catalogue du bundle groupé par type. Fonctions pures, la vue ne fait qu'afficher.
 */
export type HubFilter = "toutes" | SeanceType | "autres";

type HubSeance = { slug: string; type?: SeanceType | undefined; depart?: true | undefined };

/** Séances de la page : la séance du bilan de départ n'y est jamais (lot 18). */
export const gridSeances = <T extends HubSeance>(seances: readonly T[]): T[] =>
  seances.filter((s) => !s.depart);

const groupOf = (s: HubSeance): SeanceType | "autres" => s.type ?? "autres";

/** Puces de filtre : « toutes », puis les types présents ; aucune puce s'il n'y a qu'un groupe. */
export function hubFilters(seances: readonly HubSeance[]): HubFilter[] {
  const present = new Set(seances.map(groupOf));
  if (present.size < 2) return [];
  return [
    "toutes",
    ...SEANCE_TYPES.filter((t) => present.has(t)),
    ...(present.has("autres") ? (["autres"] as const) : []),
  ];
}

/** Séances de la grille : filtrées, les favorites d'abord, l'ordre du bundle sinon. */
export function hubSeances<T extends HubSeance>(
  seances: readonly T[],
  opts: { filter: HubFilter; favorites: readonly string[] },
): T[] {
  const shown = seances.filter((s) => opts.filter === "toutes" || groupOf(s) === opts.filter);
  const fav = new Set(opts.favorites);
  return [...shown.filter((s) => fav.has(s.slug)), ...shown.filter((s) => !fav.has(s.slug))];
}

/** Ligne sous le titre d'une carte : « 8 min · 5 exos », seulement ce qui est connu. */
export function seanceCardSub(a: { minutes?: number | undefined; steps: number }): string {
  return [
    a.minutes !== undefined ? `${a.minutes} min` : "",
    a.steps > 0 ? `${a.steps} ${a.steps > 1 ? "exos" : "exo"}` : "",
  ]
    .filter(Boolean)
    .join(" · ");
}

type HubExo = { slug: string; name: string; type: ExerciseType };

/** Catalogue par type (ordre des types), trié par nom ; un type sans exercice n'apparaît pas. */
export function exoGroups<T extends HubExo>(
  exos: readonly T[],
): { type: ExerciseType; exos: T[] }[] {
  return EXERCISE_TYPES.map((type) => ({
    type,
    exos: exos
      .filter((e) => e.type === type)
      .sort((a, b) => a.name.localeCompare(b.name, "fr", { sensitivity: "base" })),
  })).filter((g) => g.exos.length > 0);
}
