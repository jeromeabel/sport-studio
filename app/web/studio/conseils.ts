import type { Conseil, ConseilAnchor, ConseilSource } from "../../domain/conseil";
import { conseilLines } from "../../domain/conseil-lines";
import type { Studio } from "../../domain/studio";
import { deepEqual } from "./equal";

/** Même règle que `notePath("conseil", …)` côté serveur (app/node/studio-state.ts). */
export const conseilPath = (slug: string): string => `data/conseils/${slug}.md`;

export type ConseilGroup = { anchor: ConseilAnchor; label: string; items: Conseil[] };

/** Nombre de conseils actifs au-delà duquel le téléphone n'en affiche plus : 2 par exercice, 3 par séance. */
export const maxShown = (a: ConseilAnchor): number => ("exercice" in a ? 2 : 3);

export const maxShownWord = (a: ConseilAnchor): string => ("exercice" in a ? "deux" : "trois");

const SOURCE_ORDER: ConseilSource[] = ["soignant", "moi", "coach"];

export const anchorKey = (a: ConseilAnchor): string =>
  "exercice" in a ? `exercice:${a.exercice}` : `seance:${a.seance}`;

export const anchorSlug = (a: ConseilAnchor): string => ("exercice" in a ? a.exercice : a.seance);

/** Libellé d'une ancre : nom de l'exercice ou titre de la séance (le slug à défaut). */
export function anchorLabel(a: ConseilAnchor, studio: Pick<Studio, "exercises" | "seances">) {
  return "exercice" in a
    ? (studio.exercises.find((e) => e.slug === a.exercice)?.name ?? a.exercice)
    : (studio.seances.find((s) => s.slug === a.seance)?.title ?? a.seance);
}

/**
 * Conseils regroupés par ancre : exercices puis séances (libellé alphabétique) ; dans un groupe,
 * soignant, moi, coach, puis date décroissante.
 */
export function groupConseils(
  conseils: Conseil[],
  studio: Pick<Studio, "exercises" | "seances">,
): ConseilGroup[] {
  const groups = new Map<string, ConseilGroup>();
  for (const c of conseils) {
    const key = anchorKey(c.anchor);
    const g = groups.get(key) ?? {
      anchor: c.anchor,
      label: anchorLabel(c.anchor, studio),
      items: [],
    };
    g.items.push(c);
    groups.set(key, g);
  }
  const rank = (g: ConseilGroup) => ("exercice" in g.anchor ? 0 : 1);
  const byRank = (a: Conseil, b: Conseil) =>
    SOURCE_ORDER.indexOf(a.source) - SOURCE_ORDER.indexOf(b.source) ||
    b.date.localeCompare(a.date) ||
    a.slug.localeCompare(b.slug);
  return [...groups.values()]
    .map((g) => ({ ...g, items: [...g.items].sort(byRank) }))
    .sort((a, b) => rank(a) - rank(b) || a.label.localeCompare(b.label, "fr"));
}

export const activeCount = (g: ConseilGroup): number => g.items.filter((c) => c.active).length;

/** Slug libre proposé pour une ancre : `<ancre>-<n>`, n le plus petit non pris. */
export function suggestSlug(anchor: ConseilAnchor | null, taken: string[]): string {
  if (!anchor || !anchorSlug(anchor)) return "";
  const base = anchorSlug(anchor);
  let n = 1;
  while (taken.includes(`${base}-${n}`)) n++;
  return `${base}-${n}`;
}

/** Formulaire d'un conseil : l'ancre en deux champs (genre + slug), `ref` vide = absent. */
export type ConseilForm = {
  text: string;
  source: ConseilSource;
  kind: "exercice" | "seance";
  target: string;
  date: string;
  ref: string;
  active: boolean;
  body: string;
};

export const formAnchor = (f: Pick<ConseilForm, "kind" | "target">): ConseilAnchor =>
  f.kind === "exercice" ? { exercice: f.target } : { seance: f.target };

export function conseilToForm(c: Conseil): ConseilForm {
  return {
    text: c.text,
    source: c.source,
    kind: "exercice" in c.anchor ? "exercice" : "seance",
    target: anchorSlug(c.anchor),
    date: c.date,
    ref: c.ref ?? "",
    active: c.active,
    body: c.notes,
  };
}

export function conseilPayload(f: ConseilForm): { data: Record<string, unknown>; body: string } {
  return {
    data: {
      text: f.text,
      source: f.source,
      anchor: formAnchor(f),
      date: f.date,
      ...(f.ref.trim() ? { ref: f.ref.trim() } : {}),
      ...(f.active ? {} : { active: false }),
    },
    body: f.body,
  };
}

/** Égalité profonde, ordre des clés indifférent. */
export const sameConseilForm = (a: ConseilForm, b: ConseilForm): boolean => deepEqual(a, b);

/** La ligne telle que le téléphone l'affiche (préfixe de source compris) ; vide si inactive ou sans texte. */
export function conseilPhoneLine(f: ConseilForm): string {
  if (!f.active || !f.text.trim() || !f.target) return "";
  const anchor = formAnchor(f);
  const [line] = conseilLines(
    [{ id: "form", source: f.source, date: f.date, anchor, text: f.text }],
    anchor,
    { all: true, moi: true, soignant: true, coach: true },
    { max: maxShown(anchor) },
  );
  return line ? `${line.prefix} ${line.text}` : "";
}

const FIELD_LABELS: Record<keyof ConseilForm, string> = {
  text: "Texte",
  source: "Source",
  kind: "Ancre",
  target: "Cible",
  date: "Date",
  ref: "Référence",
  active: "Actif",
  body: "Corps",
};

/** Libellés des champs modifiés, pour la barre d'enregistrement. */
export const conseilChanges = (before: ConseilForm, after: ConseilForm): string[] =>
  (Object.keys(FIELD_LABELS) as (keyof ConseilForm)[])
    .filter((k) => before[k] !== after[k])
    .map((k) => FIELD_LABELS[k]);
