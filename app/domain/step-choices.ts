import { fold } from "./exercise-filter.ts";
import { missingItems, type Item } from "./materiel.ts";
import type { Sorte } from "./plan-grid.ts";
import { phaseRole } from "./rules.ts";
import type { Exercise } from "./schema.ts";

const SIMILAR_MAX = 3;
const ADD_MAX = 5;

const WARNING = /seulement si|gêne|sans (forcer|aller au bout|sauter)/i;

/** Ce qui prévient dans le détail d'une étape : cela suit l'étape, même quand l'exercice change. */
export const precaution = (detail: string | undefined): string | undefined =>
  detail
    ?.split(";")
    .map((x) => x.trim())
    .filter((x) => WARNING.test(x))
    .join(" ; ") || undefined;

export type Limits = {
  /** Matériel à portée ; `null` = pas décrit, donc aucun filtre. */
  available: ReadonlySet<Item> | null;
  /** Gestes et exercices qu'une règle « attente » écarte. */
  waiting: ReadonlySet<string>;
  /** Exercices déjà dans la séance. */
  used: ReadonlySet<string>;
};

const allowed = (e: Exercise, o: Limits): boolean =>
  !o.used.has(e.slug) &&
  !o.waiting.has(e.slug) &&
  !(e.movement !== undefined && o.waiting.has(e.movement)) &&
  (!o.available || missingItems(e, o.available).length === 0);

const doseKind = (e: Exercise): string | null =>
  !e.dose
    ? null
    : e.dose.hold !== undefined
      ? "hold"
      : e.dose.duration !== undefined
        ? "duration"
        : e.dose.reps !== undefined
          ? "reps"
          : null;
const firstWord = (e: Exercise): string => fold(e.name).split(/\s+/)[0] ?? "";
const musclesOf = (e: Exercise): string[] => [
  ...(e.muscles?.principal ?? []),
  ...(e.muscles?.aide ?? []),
];
const byName = (a: Exercise, b: Exercise): number => a.name.localeCompare(b.name, "fr");

/** Même type, même geste, même muscle principal : ce qui peut prendre la place sans changer la séance. */
export function similarExercises(
  target: Exercise,
  all: readonly Exercise[],
  o: Limits,
): Exercise[] {
  const main = target.muscles?.principal[0];
  const same = (e: Exercise) =>
    main !== undefined
      ? !!e.muscles?.principal.includes(main)
      : target.zones[0] !== undefined && e.zones.includes(target.zones[0]);
  const mine = musclesOf(target);
  const score = (e: Exercise) =>
    (firstWord(e) === firstWord(target) ? 9 : 0) +
    (doseKind(e) === doseKind(target) ? 5 : 0) +
    musclesOf(e).filter((m) => mine.includes(m)).length;
  return all
    .filter(
      (e) =>
        e.slug !== target.slug &&
        e.type === target.type &&
        e.movement === target.movement &&
        same(e) &&
        e.postures.length > 0 &&
        allowed(e, o),
    )
    .sort((a, b) => score(b) - score(a) || byName(a, b))
    .slice(0, SIMILAR_MAX);
}

const HANDS = ["doigts", "mains", "poignets", "pouce", "pouces"];

const typesFor = (phase: string, sorte: Sorte | null): Exercise["type"][] => {
  const role = phaseRole(phase);
  if (role === "warmup") return ["mobilite"];
  if (role === "cooldown") return ["souplesse"];
  if (sorte === "force") return ["renfo"];
  return sorte === "souffle" ? ["cardio"] : ["mobilite", "equilibre"];
};

/**
 * Quelques exercices à ajouter dans une phase. Dans l'ordre : les zones que la séance travaille
 * (échauffement et retour au calme), un par geste, ce qui sert un objectif, le moins travaillé.
 */
export function addChoices(
  all: readonly Exercise[],
  o: Limits & {
    phase: string;
    sorte: Sorte | null;
    query: string;
    /** Exercices qui servent un objectif du plan. */
    goals: ReadonlySet<string>;
    /** Séries prévues dans la semaine, par geste. */
    sets: Partial<Record<string, number>>;
    /** Zones du corps de la séance. */
    zones: readonly string[];
  },
): Exercise[] {
  const words = fold(o.query).split(/\s+/).filter(Boolean);
  const open = all.filter((e) => allowed(e, o));
  if (words.length)
    return open
      .filter((e) => words.every((w) => fold(e.name).includes(w)))
      .sort(byName)
      .slice(0, ADD_MAX);

  const types = typesFor(o.phase, o.sorte);
  const around = phaseRole(o.phase) !== "body";
  const goal = (e: Exercise) => Number(!o.goals.has(e.slug));
  const load = (e: Exercise) => (e.movement ? (o.sets[e.movement] ?? 0) : 0);
  const zone = (e: Exercise) => (around ? Number(!e.zones.some((z) => o.zones.includes(z))) : 0);
  const sorted = open
    .filter((e) => types.includes(e.type) && !e.zones.some((z) => HANDS.includes(fold(z))))
    .sort((a, b) => zone(a) - zone(b) || goal(a) - goal(b) || load(a) - load(b) || byName(a, b));
  // Un par geste d'abord : cinq fois le même geste ne donne pas le choix.
  const seen = new Set<string>();
  const again = new Set<string>();
  for (const e of sorted) {
    const what = e.movement ?? e.zones[0] ?? e.slug;
    if (seen.has(what)) again.add(e.slug);
    seen.add(what);
  }
  return sorted
    .sort((a, b) => zone(a) - zone(b) || Number(again.has(a.slug)) - Number(again.has(b.slug)))
    .slice(0, ADD_MAX);
}
