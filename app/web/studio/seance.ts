import { roundsText } from "../../domain/rounds";
import { DAILY_LABEL } from "../../domain/day-extras";
import { deepEqualDose } from "../../domain/dose-view";
import {
  DAYS,
  type Day,
  type Dose,
  type Range,
  type Seance,
  type SeanceFrontmatter,
  type SeanceType,
  type Step,
} from "../../domain/schema";
import { sameRefs, type Ref } from "../../domain/refs";
import type { Studio } from "../../domain/studio";
import { SEANCE_TYPE_LABEL } from "../lib/seance-icons";

/** Même règle que `notePath("seance", …)` côté serveur (app/node/studio-state.ts). */
export const seancePath = (slug: string): string => `data/seances/${slug}.md`;

/** Formulaire d'une séance : le frontmatter, `quick`, `daily` et `light` en booléens, le corps tel quel. */
export type SeanceForm = {
  title: string;
  quick: boolean;
  daily: boolean;
  light: boolean;
  /** Échauffement du bilan de départ : gardé tel quel, jamais réglé ici. */
  depart?: true;
  /** Vide au formulaire = absent de la note. */
  type?: SeanceType;
  variantOf?: string;
  refs?: Ref[];
  /** `uid` : clé locale de l'éditeur (stabilité au déplacement), jamais envoyée. */
  phases: (SeanceFrontmatter["phases"][number] & { uid?: string })[];
  body: string;
};

/** Étape du formulaire (même forme que l'étape de la note). */
export type StepForm = SeanceForm["phases"][number]["steps"][number];

const sortDays = (days: Day[]): Day[] => DAYS.filter((d) => days.includes(d));

// Copies à la main : le formulaire est un proxy Vue, que `structuredClone` refuse.
const copyDose = (d: Dose): Dose =>
  Object.fromEntries(Object.entries(d).map(([k, v]) => [k, Array.isArray(v) ? [...v] : v])) as Dose;

/** Étape envoyée : texte vide = champ absent ; jours dans l'ordre L→D, aucun = tous les jours. */
function cleanStep(st: Step): Step {
  const out: Step = { id: st.id, label: st.label };
  if (st.slug) out.slug = st.slug;
  if (st.repere) out.repere = st.repere;
  if (st.detail) out.detail = st.detail;
  if (st.dose) out.dose = copyDose(st.dose);
  if (st.days?.length) out.days = sortDays(st.days);
  if (st.status) out.status = st.status;
  return out;
}

export function seancePayload(f: SeanceForm): { data: SeanceFrontmatter; body: string } {
  return {
    data: {
      title: f.title,
      ...(f.quick ? { quick: true } : {}),
      ...(f.daily ? { daily: true } : {}),
      ...(f.depart ? { depart: true as const } : {}),
      ...(f.light ? { light: true } : {}),
      ...(f.type ? { type: f.type } : {}),
      ...(f.variantOf ? { variantOf: f.variantOf } : {}),
      ...(f.refs?.length ? { refs: f.refs.map((r) => ({ ...r })) } : {}),
      phases: f.phases.map((p) => ({
        title: p.title,
        ...(p.subtitle ? { subtitle: p.subtitle } : {}),
        ...(p.rounds ? { rounds: { ...p.rounds } } : {}),
        steps: p.steps.map(cleanStep),
      })),
    },
    body: f.body,
  };
}

/** Formulaire d'une séance lue ; `quick`, `daily` et `light` absents valent faux. */
export const seanceForm = (s: SeanceFrontmatter, body: string): SeanceForm => ({
  title: s.title,
  quick: s.quick ?? false,
  daily: s.daily ?? false,
  light: s.light ?? false,
  ...(s.depart ? { depart: true as const } : {}),
  ...(s.type ? { type: s.type } : {}),
  ...(s.variantOf ? { variantOf: s.variantOf } : {}),
  ...(s.refs?.length ? { refs: s.refs } : {}),
  phases: s.phases,
  body,
});

const sameList = <T>(a: T[], b: T[], eq: (x: T, y: T) => boolean): boolean =>
  a.length === b.length && a.every((x, i) => eq(x, b[i]!));

function sameStep(a: Step, b: Step): boolean {
  const x = cleanStep(a);
  const y = cleanStep(b);
  return (
    x.id === y.id &&
    x.slug === y.slug &&
    x.repere === y.repere &&
    x.label === y.label &&
    x.detail === y.detail &&
    x.status === y.status &&
    deepEqualDose(x.dose, y.dose) &&
    (x.days ?? []).join() === (y.days ?? []).join()
  );
}

/** Comparaison champ par champ (doses comprises, ordre des clés indifférent). */
export function sameSeanceForm(a: SeanceForm, b: SeanceForm): boolean {
  return (
    a.title === b.title &&
    a.quick === b.quick &&
    a.daily === b.daily &&
    a.light === b.light &&
    a.depart === b.depart &&
    (a.type ?? "") === (b.type ?? "") &&
    (a.variantOf ?? "") === (b.variantOf ?? "") &&
    sameRefs(a.refs, b.refs) &&
    a.body === b.body &&
    sameList(
      a.phases,
      b.phases,
      (p, q) =>
        p.title === q.title &&
        (p.subtitle ?? "") === (q.subtitle ?? "") &&
        roundsText(p.rounds) === roundsText(q.rounds) &&
        sameList(p.steps, q.steps, sameStep),
    )
  );
}

export type FieldErrors = {
  /** Par `id` d'étape : champ (`label`, `dose.reps`, `""` pour l'étape) → message. */
  steps: Record<string, Record<string, string>>;
  /** Par index de phase. */
  phases: Record<number, string[]>;
  other: [string, string][];
};

/** Erreurs de champ d'un 422 (`phases.1.steps.0.label`) rangées sous l'étape ou la phase. */
export function splitFieldErrors(
  fields: Record<string, string>,
  phases: SeanceForm["phases"],
): FieldErrors {
  const out: FieldErrors = { steps: {}, phases: {}, other: [] };
  for (const [key, message] of Object.entries(fields)) {
    const step = /^phases\.(\d+)\.steps\.(\d+)\.?(.*)$/.exec(key);
    const id = step && phases[Number(step[1])]?.steps[Number(step[2])]?.id;
    if (step && id) {
      (out.steps[id] ??= {})[step[3] ?? ""] = message;
      continue;
    }
    const phase = /^phases\.(\d+)\.?(.*)$/.exec(key);
    if (phase && phases[Number(phase[1])]) {
      const pi = Number(phase[1]);
      (out.phases[pi] ??= []).push(phase[2] ? `${phase[2]} : ${message}` : message);
      continue;
    }
    out.other.push([key, message]);
  }
  return out;
}

/** Slugs des programmes qui placent la séance un jour d'un bloc. */
export function programmesUsing(studio: Studio, slug: string): string[] {
  return studio.programmes
    .filter((p) =>
      p.blocks.some((b) =>
        Object.values(b.days).some((plan) =>
          plan?.items.some((it) => "seance" in it && it.seance === slug),
        ),
      ),
    )
    .map((p) => p.slug);
}

/** Séances proposables comme base : ni elle-même, ni une version courte ; triées par titre. */
export function variantBases(
  studio: Studio,
  slug: string | null,
): { slug: string; title: string }[] {
  return studio.seances
    .filter((s) => s.slug !== slug && s.variantOf === undefined)
    .map((s) => ({ slug: s.slug, title: s.title }))
    .sort((a, b) => a.title.localeCompare(b.title, "fr"));
}

/** Slugs des versions courtes de cette séance. */
export function variantsOf(studio: Studio, slug: string): string[] {
  return studio.seances.filter((s) => s.variantOf === slug).map((s) => s.slug);
}

export type LibraryItem = { slug: string; title: string; sub: string };
export type LibraryGroup = {
  title: "Dans le programme" | "Accès rapide" | "Autres";
  items: (LibraryItem & { variants: LibraryItem[] })[];
};

const plural = (n: number, word: string): string => `${n} ${word}${n > 1 ? "s" : ""}`;

/** « Renfo · 3 phases · 5 exercices » (sans type : « 3 phases · 5 exercices »). */
export const seanceSummary = (s: Pick<Seance, "type" | "phases">): string =>
  [
    s.type ? SEANCE_TYPE_LABEL[s.type] : null,
    plural(s.phases.length, "phase"),
    plural(stepCount(s), "exercice"),
  ]
    .filter(Boolean)
    .join(" · ");

/**
 * Bibliothèque : « Dans le programme », « Accès rapide », « Autres » (une séance d'accès rapide
 * placée au programme reste en accès rapide). Une version courte est rangée sous sa base, jamais
 * à sa place propre, sauf si la base manque ou est elle-même une version courte (chaîne, cycle :
 * erreur signalée par la compilation, la séance reste visible). Un groupe vide n'apparaît pas.
 */
export function libraryGroups(studio: Studio): LibraryGroup[] {
  const sorted = [...studio.seances].sort((a, b) => a.title.localeCompare(b.title, "fr"));
  const bySlug = new Map(sorted.map((s) => [s.slug, s]));
  const nested = (s: Seance): boolean => {
    if (s.variantOf === undefined || s.variantOf === s.slug) return false;
    const base = bySlug.get(s.variantOf);
    return base !== undefined && base.variantOf === undefined;
  };
  const item = (s: Seance) => ({
    slug: s.slug,
    title: s.title,
    sub: [s.type ? SEANCE_TYPE_LABEL[s.type] : null, plural(stepCount(s), "exercice")]
      .filter(Boolean)
      .join(" · "),
    variants: sorted
      .filter((v) => v.variantOf === s.slug && nested(v))
      .map((v) => ({
        slug: v.slug,
        title: v.title,
        sub: `Version courte · ${plural(stepCount(v), "exercice")}`,
      })),
  });
  const groupOf = (s: Seance): LibraryGroup["title"] =>
    s.quick
      ? "Accès rapide"
      : programmesUsing(studio, s.slug).length
        ? "Dans le programme"
        : "Autres";
  const top = sorted.filter((s) => !nested(s));
  return (["Dans le programme", "Accès rapide", "Autres"] as const)
    .map((title) => ({ title, items: top.filter((s) => groupOf(s) === title).map(item) }))
    .filter((g) => g.items.length > 0);
}

export const stepCount = (s: { phases: { steps: unknown[] }[] }): number =>
  s.phases.reduce((n, p) => n + p.steps.length, 0);

/** Création : slug valide et libre. */
export function seanceSlugError(slug: string, taken: string[]): string | null {
  if (!/^[a-z0-9-]+$/.test(slug)) return "Slug : a-z, 0-9 et - seulement.";
  if (taken.includes(slug)) return `Une séance « ${slug} » existe déjà.`;
  return null;
}

const FIELD_LABEL: Record<keyof Dose, string> = {
  sets: "séries",
  reps: "rép.",
  hold: "tenue",
  rest: "repos",
  duration: "durée",
  side: "côté",
};

const rangeText = (r: Range): string => (Array.isArray(r) ? `${r[0]}–${r[1]}` : String(r));

/** Valeur d'un champ de dose, avec son unité (« 2 min », « 30 s », « 3 »). */
function fieldValue(key: keyof Dose, v: Dose[keyof Dose]): string {
  if (v === undefined) return "—";
  if (key === "side") return v ? "oui" : "non";
  const r = v as Range;
  if (key === "hold" || key === "rest") return `${rangeText(r)} s`;
  if (key === "duration") {
    return !Array.isArray(r) && r % 60 === 0 ? `${r / 60} min` : `${rangeText(r)} s`;
  }
  return rangeText(r);
}

/** `1 min` → `2 min` devient `1 → 2 min` quand l'unité est la même. */
function arrow(a: string, b: string): string {
  const ua = /\s(min|s)$/.exec(a)?.[1];
  const ub = /\s(min|s)$/.exec(b)?.[1];
  return ua && ua === ub ? `${a.slice(0, -ua.length - 1)} → ${b}` : `${a} → ${b}`;
}

export function doseChanges(label: string, a: Dose | undefined, b: Dose | undefined): string[] {
  if (deepEqualDose(a, b)) return [];
  return (Object.keys(FIELD_LABEL) as (keyof Dose)[]).flatMap((k) => {
    const x = a?.[k];
    const y = b?.[k];
    const same = k === "side" ? x === y : deepEqualDose({ [k]: x } as Dose, { [k]: y } as Dose);
    return same
      ? []
      : [`${label} : ${FIELD_LABEL[k]} ${arrow(fieldValue(k, x), fieldValue(k, y))}`];
  });
}

/** Une ligne par différence, ex. « Marche sur place : durée 1 → 2 min », « Nom : A → B », « Étape ajoutée : X ». */
export function seanceChanges(before: SeanceForm, after: SeanceForm, studio: Studio): string[] {
  const out: string[] = [];
  const flag = (name: string, a: unknown, b: unknown) => {
    if ((a ?? "") !== (b ?? "")) out.push(`${name} : ${a || "—"} → ${b || "—"}`);
  };
  const yesNo = (v: boolean) => (v ? "oui" : "non");
  flag("Nom", before.title, after.title);
  flag("Type", before.type, after.type);
  flag("Version courte de", before.variantOf, after.variantOf);
  if (before.quick !== after.quick)
    out.push(`Accès rapide : ${yesNo(before.quick)} → ${yesNo(after.quick)}`);
  if (before.daily !== after.daily)
    out.push(`${DAILY_LABEL} : ${yesNo(before.daily)} → ${yesNo(after.daily)}`);
  if (before.light !== after.light)
    out.push(`Légère : ${yesNo(before.light)} → ${yesNo(after.light)}`);
  if (!sameRefs(before.refs, after.refs)) out.push("Références modifiées");
  if (before.body !== after.body) out.push("Note modifiée");

  const stepsB = new Map(before.phases.flatMap((p) => p.steps.map((s) => [s.id, s] as const)));
  const stepsA = new Map(after.phases.flatMap((p) => p.steps.map((s) => [s.id, s] as const)));
  const exName = (slug: string | undefined) =>
    slug ? (studio.exercises.find((e) => e.slug === slug)?.name ?? slug) : "aucun";
  const phaseCount = Math.max(before.phases.length, after.phases.length);
  for (let i = 0; i < phaseCount; i++) {
    const pb = before.phases[i];
    const pa = after.phases[i];
    if (pb && pa && pb.title !== pa.title) out.push(`Phase : ${pb.title} → ${pa.title}`);
    if (pb && pa) flag(`${pa.title}, tours`, roundsText(pb.rounds), roundsText(pa.rounds));
    if (pb && !pa) out.push(`Phase retirée : ${pb.title}`);
    if (!pb && pa) out.push(`Phase ajoutée : ${pa.title}`);
  }
  for (const [id, a] of stepsA) {
    const b = stepsB.get(id);
    if (!b) {
      out.push(`Étape ajoutée : ${a.label}`);
      continue;
    }
    if (b.label !== a.label) out.push(`Étape : ${b.label} → ${a.label}`);
    if ((b.slug ?? "") !== (a.slug ?? "")) {
      out.push(`${a.label} : exercice ${exName(b.slug)} → ${exName(a.slug)}`);
    }
    out.push(...doseChanges(a.label, b.dose, a.dose));
    if ((b.detail ?? "") !== (a.detail ?? "")) out.push(`${a.label} : texte modifié`);
    if ((b.status ?? "") !== (a.status ?? "")) {
      out.push(`${a.label} : statut ${b.status ?? "aucun"} → ${a.status ?? "aucun"}`);
    }
    if ((b.days ?? []).join() !== (a.days ?? []).join()) out.push(`${a.label} : jours modifiés`);
  }
  for (const [id, b] of stepsB) if (!stepsA.has(id)) out.push(`Étape retirée : ${b.label}`);
  return out;
}
