import { EQUIPMENT_LABELS, PLACE_LABELS } from "../../domain/kit";
import {
  EXERCISE_TYPES,
  type Dose,
  type Equipment,
  type Exercise,
  type Place,
} from "../../domain/schema";
import { exercisePath, TYPE_LABELS } from "./catalogue";
import { doseChanges } from "./seance";
import { errorsFor, stripAccents } from "./text";

/** Posture au formulaire : `url` pour l'aperçu, `file` tant que l'exercice n'est pas créé. */
export type PostureRow = { image: string; label: string; url: string; file?: File };

/** Formulaire d'un exercice : le frontmatter, les consignes et les notes libres. */
export type ExerciseForm = {
  name: string;
  slug: string;
  type: (typeof EXERCISE_TYPES)[number];
  zones: string[];
  equipment: Equipment[];
  place: Place | "";
  dose: Dose | undefined;
  doseNote: string;
  postures: PostureRow[];
  cues: string[];
  gaps: string[];
  notes: string;
  private: boolean;
};

/** Lignes non vides, sans espaces autour : ce que l'enregistrement écrit. */
export const cleanLines = (xs: string[]): string[] =>
  xs.map((x) => x.trim()).filter((x) => x !== "");

const sameLines = (a: string[], b: string[]): boolean =>
  cleanLines(a).join("\n") === cleanLines(b).join("\n");

/** « consigne ajoutée », « 2 consignes retirées », « consignes modifiées » (noms féminins). */
function listChange<T>(
  before: T[],
  after: T[],
  same: (a: T, b: T) => boolean,
  noun: string,
): string[] {
  if (before.length === after.length && before.every((b, i) => same(b, after[i]!))) return [];
  const n = after.length - before.length;
  if (n !== 0 && before.every((b) => after.some((a) => same(a, b)))) {
    return [n === 1 ? `${noun} ajoutée` : `${n} ${noun}s ajoutées`];
  }
  if (n !== 0 && after.every((a) => before.some((b) => same(a, b)))) {
    return [n === -1 ? `${noun} retirée` : `${-n} ${noun}s retirées`];
  }
  return [`${noun}s modifiées`];
}

/** Une ligne par différence, ex. « Nom : A → B », « consigne ajoutée », « Dose : séries 3 → 4 ». */
export function exerciseChanges(before: ExerciseForm, after: ExerciseForm): string[] {
  const out: string[] = [];
  const pair = (name: string, a: string, b: string) => {
    if (a !== b) out.push(`${name} : ${a} → ${b}`);
  };
  const names = (xs: string[]) => (xs.length ? xs.join(", ") : "aucun");
  const kit = (xs: Equipment[]) => names(xs.map((e) => EQUIPMENT_LABELS[e]));
  const place = (p: Place | "") => (p ? PLACE_LABELS[p] : "indifférent");

  pair("Nom", before.name, after.name);
  pair("Type", TYPE_LABELS[before.type], TYPE_LABELS[after.type]);
  pair("Partage", before.private ? "privé" : "public", after.private ? "privé" : "public");
  pair("Lieu", place(before.place), place(after.place));
  pair("Zones", names(cleanLines(before.zones)), names(cleanLines(after.zones)));
  pair("Matériel", kit(before.equipment), kit(after.equipment));
  out.push(...doseChanges("Dose", before.dose, after.dose));
  if (before.doseNote.trim() !== after.doseNote.trim()) out.push("note de dose modifiée");
  out.push(
    ...listChange(
      before.postures,
      after.postures,
      (a, b) => a.image === b.image && a.label === b.label,
      "posture",
    ),
  );
  out.push(
    ...listChange(cleanLines(before.cues), cleanLines(after.cues), (a, b) => a === b, "consigne"),
  );
  if (!sameLines(before.gaps, after.gaps)) out.push("écarts de forme modifiés");
  if (before.notes !== after.notes) out.push("notes modifiées");
  return out;
}

const normalize = (s: string): string => stripAccents(s).toLowerCase();

/** Recherche (nom, slug, zones ; sans accents ni casse) et filtres de la liste des exercices. */
export function filterExercises(
  exs: Exercise[],
  q: { text: string; type?: string; zone?: string; share?: "public" | "private" },
): Exercise[] {
  const text = normalize(q.text.trim());
  return exs.filter(
    (e) =>
      (text === "" || normalize([e.name, e.slug, ...e.zones].join(" ")).includes(text)) &&
      (!q.type || e.type === q.type) &&
      (!q.zone || e.zones.includes(q.zone)) &&
      (!q.share || e.private === (q.share === "private")),
  );
}

/** Une image de posture de l'exercice manque sur le disque (erreur de `checkStudio`). */
export const missingImage = (
  errors: readonly string[],
  e: Pick<Exercise, "slug" | "private">,
): boolean =>
  errorsFor(errors, exercisePath(e.slug, e.private)).some(
    (m) => m.includes(" : postures.") && m.endsWith("introuvable"),
  );
