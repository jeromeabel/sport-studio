import { roundsText } from "../../domain/rounds";
import { deepEqualDose } from "../../domain/dose-view";
import {
  DAYS,
  type Day,
  type Dose,
  type Range,
  type SeanceFrontmatter,
  type SeancePlan,
  type SeanceType,
  type Step,
} from "../../domain/schema";
import { sameRefs, type Ref } from "../../domain/refs";
import type { Studio } from "../../domain/studio";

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
  /** Réglages de la page Plan : gardés tels quels, jamais réglés ici. */
  plan?: SeancePlan;
  /** `uid` : clé locale de l'éditeur (stabilité au déplacement), jamais envoyée. */
  phases: (SeanceFrontmatter["phases"][number] & { uid?: string })[];
  body: string;
};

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

/** Réglages envoyés : une étape clé supprimée en sort, un réglage vide aussi. */
function cleanPlan({ plan, phases }: SeanceForm): SeancePlan | undefined {
  const ids = new Set(phases.flatMap((p) => p.steps.map((st) => st.id)));
  const { cle, ...rest } = plan ?? {};
  const kept = cle?.filter((id) => ids.has(id)) ?? [];
  const out: SeancePlan = { ...rest, ...(kept.length ? { cle: kept } : {}) };
  return Object.keys(out).length ? out : undefined;
}

const samePlan = (a: SeancePlan = {}, b: SeancePlan = {}): boolean =>
  a.court === b.court &&
  a.but === b.but &&
  a.mot === b.mot &&
  a.image === b.image &&
  (a.cle ?? []).join() === (b.cle ?? []).join();

export function seancePayload(f: SeanceForm): { data: SeanceFrontmatter; body: string } {
  const plan = cleanPlan(f);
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
      ...(plan ? { plan } : {}),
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
  ...(s.plan ? { plan: s.plan } : {}),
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
    samePlan(a.plan, b.plan) &&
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

export const stepCount = (s: { phases: { steps: unknown[] }[] }): number =>
  s.phases.reduce((n, p) => n + p.steps.length, 0);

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
