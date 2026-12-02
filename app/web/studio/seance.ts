import { deepEqualDose } from "../../domain/dose-view";
import {
  DAYS,
  type Day,
  type Dose,
  type SeanceFrontmatter,
  type SeanceType,
  type Step,
} from "../../domain/schema";
import type { Studio } from "../../domain/studio";

/** Même règle que `notePath("seance", …)` côté serveur (app/node/studio-state.ts). */
export const seancePath = (slug: string): string => `data/seances/${slug}.md`;

/** Formulaire d'une séance : le frontmatter, `quick` et `light` en booléens, le corps tel quel. */
export type SeanceForm = {
  title: string;
  quick: boolean;
  light: boolean;
  /** Vide au formulaire = absent de la note. */
  type?: SeanceType;
  variantOf?: string;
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
      ...(f.light ? { light: true } : {}),
      ...(f.type ? { type: f.type } : {}),
      ...(f.variantOf ? { variantOf: f.variantOf } : {}),
      phases: f.phases.map((p) => ({
        title: p.title,
        ...(p.subtitle ? { subtitle: p.subtitle } : {}),
        steps: p.steps.map(cleanStep),
      })),
    },
    body: f.body,
  };
}

const sameList = <T>(a: T[], b: T[], eq: (x: T, y: T) => boolean): boolean =>
  a.length === b.length && a.every((x, i) => eq(x, b[i]!));

function sameStep(a: Step, b: Step): boolean {
  const x = cleanStep(a);
  const y = cleanStep(b);
  return (
    x.id === y.id &&
    x.slug === y.slug &&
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
    a.light === b.light &&
    (a.type ?? "") === (b.type ?? "") &&
    (a.variantOf ?? "") === (b.variantOf ?? "") &&
    a.body === b.body &&
    sameList(
      a.phases,
      b.phases,
      (p, q) =>
        p.title === q.title &&
        (p.subtitle ?? "") === (q.subtitle ?? "") &&
        sameList(p.steps, q.steps, sameStep),
    )
  );
}

export type FieldErrors = {
  /** Par `id` d'étape : « champ : message ». */
  steps: Record<string, string[]>;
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
      (out.steps[id] ??= []).push(step[3] ? `${step[3]} : ${message}` : message);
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

export type LibraryGroup = { key: "light" | "used" | "other"; title: string; hint: string };
export const LIBRARY_GROUPS: LibraryGroup[] = [
  { key: "light", title: "Légères", hint: "proposées par l'imprévu au téléphone" },
  { key: "used", title: "Dans un programme", hint: "placées un jour de la grille" },
  { key: "other", title: "Hors programme", hint: "prêtes à placer ou à alléger" },
];

/** Groupe d'une séance dans la bibliothèque : légère d'abord, puis utilisée, puis le reste. */
export function libraryGroup(s: { light?: boolean }, usedIn: string[]): LibraryGroup["key"] {
  if (s.light) return "light";
  return usedIn.length > 0 ? "used" : "other";
}

export const stepCount = (s: { phases: { steps: unknown[] }[] }): number =>
  s.phases.reduce((n, p) => n + p.steps.length, 0);

/** Création : slug valide et libre. */
export function seanceSlugError(slug: string, taken: string[]): string | null {
  if (!/^[a-z0-9-]+$/.test(slug)) return "Slug : a-z, 0-9 et - seulement.";
  if (taken.includes(slug)) return `Une séance « ${slug} » existe déjà.`;
  return null;
}
