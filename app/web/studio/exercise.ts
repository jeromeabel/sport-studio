import { JOINT_LABELS, MOVEMENT_LABELS, MUSCLE_LABELS } from "../../domain/body";
import { EQUIPMENT_LABELS, NEED_LABELS, PLACE_LABELS } from "../../domain/kit";
import {
  EXERCISE_TYPES,
  JOINTS,
  MUSCLES,
  type Dose,
  type Equipment,
  type Exercise,
  type Joint,
  type Movement,
  type Muscle,
  type Need,
  type Place,
} from "../../domain/schema";
import type { ExerciseSide } from "../../domain/side";
import { sameRefs, type Ref } from "../../domain/refs";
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
  movement: Movement | "";
  /** Muscles principaux et en aide, à plat pour les cases à cocher. */
  principal: Muscle[];
  aide: Muscle[];
  joints: Joint[];
  equipment: Equipment[];
  needs: Need[];
  place: Place | "";
  dose: Dose | undefined;
  doseNote: string;
  postures: PostureRow[];
  cues: string[];
  gaps: string[];
  /** Écrit dans la note seulement : gardé tel quel. */
  side?: ExerciseSide;
  refs: Ref[];
  notes: string;
  private: boolean;
};

/** Ligne d'un groupe replié : ce qui est coché, compté, dans l'ordre de la liste. */
export function checkedSummary<T extends string>(
  all: readonly T[],
  checked: readonly T[],
  labels: Record<T, string>,
): string {
  const names = all.filter((v) => checked.includes(v)).map((v) => labels[v]);
  return names.length ? `${names.length} : ${names.join(", ")}` : "aucun";
}

type BodyForm = Pick<ExerciseForm, "type" | "movement" | "principal" | "aide" | "joints">;

/**
 * Geste, muscles et articulations écrits dans la note : le geste seulement en renfo, les listes
 * dans l'ordre du schéma, rien pour un champ vide. Des muscles en aide sans principal partent tels
 * quels : le schéma les refuse avec un message, plutôt que de les perdre.
 */
export function bodyData(form: BodyForm): Pick<Exercise, "movement" | "muscles" | "joints"> {
  const principal = MUSCLES.filter((m) => form.principal.includes(m));
  const aide = MUSCLES.filter((m) => form.aide.includes(m));
  const joints = JOINTS.filter((j) => form.joints.includes(j));
  return {
    ...(form.type === "renfo" && form.movement ? { movement: form.movement } : {}),
    ...(principal.length || aide.length ? { muscles: { principal, aide } } : {}),
    ...(joints.length ? { joints } : {}),
  };
}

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
  const [was, now] = [bodyData(before), bodyData(after)];
  const movement = (m?: Movement) => (m ? MOVEMENT_LABELS[m] : "aucun");
  const muscles = (xs: Muscle[] = []) => names(xs.map((m) => MUSCLE_LABELS[m]));
  const joints = (xs: Joint[] = []) => names(xs.map((j) => JOINT_LABELS[j]));
  pair("Geste", movement(was.movement), movement(now.movement));
  pair("Muscles principaux", muscles(was.muscles?.principal), muscles(now.muscles?.principal));
  pair("Muscles en aide", muscles(was.muscles?.aide), muscles(now.muscles?.aide));
  pair("Articulations", joints(was.joints), joints(now.joints));
  pair("Matériel", kit(before.equipment), kit(after.equipment));
  const needs = (xs: Need[]) => names(xs.map((n) => NEED_LABELS[n]));
  pair("Il faut", needs(before.needs), needs(after.needs));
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
  if (!sameRefs(before.refs, after.refs)) out.push("références modifiées");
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
