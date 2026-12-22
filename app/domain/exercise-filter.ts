import { MOVEMENT_LABELS, MUSCLE_LABELS } from "./body.ts";
import { missingItems, type Item, type Materiel } from "./materiel.ts";
import type { Exercise, Movement } from "./schema.ts";

export const CHIPS = [
  { id: "tout", label: "Tout" },
  { id: "pousser", label: "Pousser" },
  { id: "tirer", label: "Tirer" },
  { id: "jambes", label: "Jambes" },
  { id: "ventre", label: "Ventre" },
  { id: "mobilite", label: "Mobilité" },
  { id: "souplesse", label: "Étirements" },
  { id: "cardio", label: "Cardio" },
  { id: "equilibre", label: "Équilibre" },
  { id: "tests", label: "Tests" },
] as const;
export type ChipId = (typeof CHIPS)[number]["id"];

const MOVES: Partial<Record<ChipId, readonly Movement[]>> = {
  pousser: ["pousser", "rotation-epaule"],
  tirer: ["tirer"],
  jambes: ["cuisses", "arriere-hanches", "cotes-hanches", "mollets"],
  ventre: ["tronc-face", "tronc-cote", "tronc-rotation"],
};

/** Minuscules, sans accents. */
export const fold = (s: string): string =>
  s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();

function matchesChip(e: Exercise, chip: ChipId): boolean {
  if (chip === "tout") return true;
  if (chip === "tests") return false;
  const moves = MOVES[chip];
  return moves ? e.movement !== undefined && moves.includes(e.movement) : e.type === chip;
}

const haystack = (e: Exercise): string =>
  fold(
    [
      e.name,
      ...e.zones,
      ...[...(e.muscles?.principal ?? []), ...(e.muscles?.aide ?? [])].map((m) => MUSCLE_LABELS[m]),
      e.movement ? MOVEMENT_LABELS[e.movement] : "",
    ].join(" "),
  );

/** Matériel à portée pour une séance ; `null` = pas de matériel connu, donc aucun filtre. */
export const availableFor = (m: Materiel | null, dehors: boolean): Set<Item> | null =>
  m ? new Set([...m.interieur, ...(dehors ? m.exterieur : [])]) : null;

/** Exercices à montrer ; `hidden` = ceux que le matériel seul écarte. La recherche l'emporte sur la puce. */
export function filterExercises(
  all: readonly Exercise[],
  o: { chip: ChipId; query: string; available: ReadonlySet<Item> | null },
): { shown: Exercise[]; hidden: number } {
  const words = fold(o.query).split(/\s+/).filter(Boolean);
  const wanted = all.filter((e) => {
    if (words.length === 0) return matchesChip(e, o.chip);
    const text = haystack(e);
    return words.every((w) => text.includes(w));
  });
  const { available } = o;
  const shown = available
    ? wanted.filter((e) => missingItems(e, available).length === 0)
    : [...wanted];
  return { shown, hidden: wanted.length - shown.length };
}
