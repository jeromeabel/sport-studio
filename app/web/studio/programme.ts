import { ACTIVITY_LABEL } from "../lib/seance-icons";
import { deepEqualDose, formatDose } from "../../domain/dose-view";
import { addWeeks, pickActiveProgramme, resolveSchedule } from "../../domain/programme";
import { withTotalWeeks } from "../../domain/programme-edit";
import {
  DAYS,
  type Activity,
  type Block,
  type Change,
  type Day,
  type DayItem,
  type DayPlan,
  type Dose,
  type Programme,
  type ProgrammeFrontmatter,
  type ProgrammeTest,
  type Seance,
  type SeanceType,
} from "../../domain/schema";
import { mondayOf, principalItem } from "../../domain/week";
import { ddmmyyyy } from "./text";

/** Même règle que `notePath("programme", …)` côté serveur (app/node/studio-state.ts). */
export const programmePath = (slug: string): string => `data/programmes/${slug}.md`;

/** Date locale `AAAA-MM-JJ` ; remplaçable dans les tests. */
export const studioClock = {
  today: (): string => {
    const d = new Date();
    const p = (n: number) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
  },
};

type Rule = ProgrammeFrontmatter["rules"][number];
type Days = Block["days"];

/** Formulaire d'un programme : `weeks` n'y est pas, il est calculé à l'envoi. */
export type ProgrammeForm = {
  name: string;
  start: string;
  goal: string;
  rules: Rule[];
  blocks: Block[];
  /** Tests prévus : lus et gardés, pas édités ici (panneau du jour en lecture). */
  tests?: ProgrammeTest[];
  /** Tests clés : lus et gardés, jamais édités ici. */
  cles?: string[];
  body: string;
};

// Copies à la main : le formulaire est un proxy Vue, que `structuredClone` refuse.
const copyDose = (d: Dose): Dose =>
  Object.fromEntries(Object.entries(d).map(([k, v]) => [k, Array.isArray(v) ? [...v] : v])) as Dose;

function cleanItem(item: DayItem): DayItem {
  const main = item.main ? { main: true } : {};
  return "seance" in item
    ? { seance: item.seance, ...main }
    : { activity: item.activity, label: item.label, ...main };
}

/** Jour vide (aucun élément, pas de note) retiré ; note vide retirée. */
function cleanDays(days: Days): Days {
  const out: Days = {};
  for (const day of DAYS) {
    const plan = days[day];
    if (!plan || (plan.items.length === 0 && !plan.note)) continue;
    out[day] = { ...(plan.note ? { note: plan.note } : {}), items: plan.items.map(cleanItem) };
  }
  return out;
}

const cleanBlock = (b: Block): Block => ({
  weeks: b.weeks,
  days: cleanDays(b.days),
  changes: b.changes.map((c) => ({ seance: c.seance, step: c.step, dose: copyDose(c.dose) })),
});

export function programmeFrontmatter(f: ProgrammeForm): ProgrammeFrontmatter {
  return withTotalWeeks({
    name: f.name,
    start: f.start,
    weeks: 0,
    goal: f.goal,
    rules: f.rules.map((r) => ({ title: r.title, items: [...r.items] })),
    blocks: f.blocks.map(cleanBlock),
    ...(f.tests && { tests: f.tests.map((t) => ({ ...t })) }),
    ...(f.cles && { cles: [...f.cles] }),
  });
}

/** Bloc tel qu'écrit dans la note : `changes` absent quand il n'y en a pas. */
export type PayloadBlock = Omit<Block, "changes"> & { changes?: Change[] };
export type ProgrammePayloadData = Omit<ProgrammeFrontmatter, "blocks"> & {
  blocks: PayloadBlock[];
};

export function programmePayload(f: ProgrammeForm): { data: ProgrammePayloadData; body: string } {
  const fm = programmeFrontmatter(f);
  const blocks = fm.blocks.map(({ changes, ...b }): PayloadBlock =>
    changes.length > 0 ? { ...b, changes } : b,
  );
  return { data: { ...fm, blocks }, body: f.body };
}

export function programmeForm(p: ProgrammeFrontmatter, body: string): ProgrammeForm {
  const fm = programmeFrontmatter({ ...p, body });
  return {
    name: fm.name,
    start: fm.start,
    goal: fm.goal,
    rules: fm.rules,
    blocks: fm.blocks,
    tests: fm.tests ?? [],
    ...(fm.cles && { cles: fm.cles }),
    body,
  };
}

/** Programme du formulaire, sous la forme attendue par le domaine (grille, résolution). */
export const formProgramme = (f: ProgrammeForm, slug: string): Programme => ({
  slug,
  notes: f.body,
  ...programmeFrontmatter(f),
});

const sameList = <T>(a: T[], b: T[], eq: (x: T, y: T) => boolean): boolean =>
  a.length === b.length && a.every((x, i) => eq(x, b[i]!));

const sameItem = (a: DayItem, b: DayItem): boolean =>
  (a.main === true) === (b.main === true) &&
  ("seance" in a && "seance" in b
    ? a.seance === b.seance
    : "activity" in a && "activity" in b && a.activity === b.activity && a.label === b.label);

const samePlan = (a: DayPlan | undefined, b: DayPlan | undefined): boolean =>
  (a?.note ?? "") === (b?.note ?? "") && sameList(a?.items ?? [], b?.items ?? [], sameItem);

const sameBlock = (a: Block, b: Block): boolean =>
  a.weeks === b.weeks &&
  DAYS.every((d) => samePlan(a.days[d], b.days[d])) &&
  sameList(
    a.changes,
    b.changes,
    (x, y) => x.seance === y.seance && x.step === y.step && deepEqualDose(x.dose, y.dose),
  );

/** Comparaison champ par champ, après nettoyage (doses : ordre des clés indifférent). */
export function sameProgrammeForm(a: ProgrammeForm, b: ProgrammeForm): boolean {
  const x = programmeFrontmatter(a);
  const y = programmeFrontmatter(b);
  return (
    a.body === b.body &&
    x.name === y.name &&
    x.start === y.start &&
    x.goal === y.goal &&
    sameList(
      x.rules,
      y.rules,
      (r, s) => r.title === s.title && r.items.join("\n") === s.items.join("\n"),
    ) &&
    sameList(x.blocks, y.blocks, sameBlock) &&
    sameList(
      x.tests ?? [],
      y.tests ?? [],
      (t, u) => t.week === u.week && t.day === u.day && t.repere === u.repere,
    ) &&
    sameList(x.cles ?? [], y.cles ?? [], (c, d) => c === d)
  );
}

/**
 * Raison de refuser la suppression du bloc `bi`, `null` si permise. Le bloc 2 deviendrait le
 * bloc 1, qui ne peut pas porter de changes (le schéma refuserait la note).
 */
export function blockRemovalBlocker(blocks: Block[], bi: number): string | null {
  if (blocks.length <= 1) return "Un programme a au moins un bloc.";
  if (bi === 0 && (blocks[1]?.changes.length ?? 0) > 0) {
    return "Le bloc 2 a des changements : il deviendrait le bloc 1, qui n'en a pas. Retirer d'abord ses changements.";
  }
  return null;
}

// --- Semaine type ----------------------------------------------------------------------------

const withPlan = (days: Days, day: Day, f: (plan: DayPlan) => DayPlan): Days => ({
  ...days,
  [day]: f(days[day] ?? { items: [] }),
});

export const addDayItem = (days: Days, day: Day, item: DayItem): Days =>
  withPlan(days, day, (p) => ({ ...p, items: [...p.items, item] }));

export const removeDayItem = (days: Days, day: Day, index: number): Days =>
  withPlan(days, day, (p) => ({ ...p, items: p.items.filter((_, i) => i !== index) }));

export const setDayNote = (days: Days, day: Day, note: string): Days =>
  withPlan(days, day, (p) => ({ ...p, note }));

/** Clé du jour = `seance` : remplace la clé à sa place, ou l'ajoute à un jour sans clé. */
export function setDayMain(days: Days, day: Day, seance: string): Days {
  const item: DayItem = { seance, main: true };
  return withPlan(days, day, (p) => {
    const key = principalItem(p);
    if (!key) return { ...p, items: [...p.items, item] };
    return { ...p, items: p.items.map((it) => (it === key ? item : it)) };
  });
}

/** Libellé français d'une activité, repris comme libellé par défaut d'un nouvel élément. */
export const ACTIVITY_LABELS: Record<Activity, string> = ACTIVITY_LABEL;

export const setActivityLabel = (days: Days, day: Day, index: number, label: string): Days =>
  withPlan(days, day, (p) => ({
    ...p,
    items: p.items.map((it, i) => (i === index && "activity" in it ? { ...it, label } : it)),
  }));

// --- Changes ---------------------------------------------------------------------------------

export type ChangeTarget = { slug: string; title: string; steps: { id: string; label: string }[] };

/** Séances et leurs étapes avec dose (seules cibles possibles d'un change). */
export function changeTargets(seances: Seance[]): ChangeTarget[] {
  return seances
    .map((s) => ({
      slug: s.slug,
      title: s.title,
      steps: s.phases
        .flatMap((ph) => ph.steps)
        .filter((st) => st.dose !== undefined)
        .map((st) => ({ id: st.id, label: st.label })),
    }))
    .filter((t) => t.steps.length > 0);
}

// --- Grille ----------------------------------------------------------------------------------

export type GridStep = { id: string; label: string; dose: string; changed: boolean };
/** `main` : la clé du jour (`principalItem`, comme au téléphone). */
export type GridItem = {
  label: string;
  main: boolean;
  steps: GridStep[];
  /** Type de la séance ou activité : l'icône de la case. */
  type?: SeanceType;
  activity?: Activity;
};
export type GridCell = { day: Day; note?: string; items: GridItem[]; changed: boolean };
export type GridWeek = { week: number; block: number; cells: GridCell[] };

/**
 * Semaines × jours, doses résolues ; étapes filtrées par jour et étapes `paused` retirées,
 * comme sur le téléphone.
 */
export function gridModel(
  p: Programme,
  seances: Seance[],
): { weeks: GridWeek[]; errors: string[] } {
  const { weeks, errors } = resolveSchedule(p, seances);
  const bySlug = new Map(seances.map((s) => [s.slug, s]));
  const item = (it: DayItem, day: Day, w: (typeof weeks)[number], key: boolean): GridItem => {
    if (!("seance" in it)) {
      return { label: it.label, main: key, steps: [], activity: it.activity };
    }
    const s = bySlug.get(it.seance);
    const doses = w.doses[it.seance] ?? {};
    const steps = (s?.phases.flatMap((ph) => ph.steps) ?? [])
      .filter((st) => st.status !== "paused" && (!st.days || st.days.includes(day)))
      .flatMap((st): GridStep[] => {
        const dose = doses[st.id];
        if (!dose) return [];
        const changed = w.changed.some((c) => c.seance === it.seance && c.step === st.id);
        return [{ id: st.id, label: st.label, dose: formatDose(dose), changed }];
      });
    return { label: s?.title ?? it.seance, main: key, steps, ...(s?.type ? { type: s.type } : {}) };
  };
  return {
    errors,
    weeks: weeks.map((w) => ({
      week: w.week,
      block: w.block,
      cells: DAYS.map((day): GridCell => {
        const plan = w.days[day];
        const key = plan && principalItem(plan);
        const items = (plan?.items ?? []).map((it) => item(it, day, w, it === key));
        return {
          day,
          ...(plan?.note ? { note: plan.note } : {}),
          items,
          changed: items.some((i) => i.steps.some((s) => s.changed)),
        };
      }),
    })),
  };
}

export type GridDay = {
  date: string;
  /** Clé du jour (titre, type ou activité) ; absente = « Rien de prévu ». */
  key?: GridItem;
  optionals: string[];
  changed: boolean;
};
export type GridRow = { week: number; range: string; days: GridDay[] };
export type GridBlock = { label: string; rows: GridRow[] };

/** Grille de la page Programme : semaines datées, groupées par bloc, une case par jour. */
export function gridBlocks(
  p: Programme,
  seances: Seance[],
): { blocks: GridBlock[]; errors: string[] } {
  const { weeks, errors } = gridModel(p, seances);
  const blocks: GridBlock[] = p.blocks.map((_, bi) => ({
    label: blockLabel(p.blocks, bi),
    rows: [],
  }));
  for (const w of weeks) {
    const monday = addWeeks(p.start, w.week - 1);
    blocks[w.block - 1]?.rows.push({
      week: w.week,
      range: weekRange(monday),
      days: w.cells.map((c, i) => {
        const key = c.items.find((it) => it.main);
        return {
          date: addDays(monday, i),
          ...(key ? { key } : {}),
          optionals: c.items.filter((it) => it !== key).map((it) => it.label),
          changed: c.changed,
        };
      }),
    });
  }
  return { blocks, errors };
}

/** Semaine du programme qui contient `today` (1..weeks), `null` avant le début ou après la fin. */
export function currentWeek(p: { start: string; weeks: number }, today: string): number | null {
  if (today < p.start || today >= programmeEnd(p)) return null;
  for (let w = p.weeks; w >= 1; w--) if (today >= addWeeks(p.start, w - 1)) return w;
  return null;
}

export type WeekDay = { day: Day; date: string; key?: string; others: number; changed: boolean };
export type WeekSummary = {
  slug: string;
  name: string;
  goal?: string;
  phase: "before" | "during" | "after";
  /** Semaine affichée : en cours, ou la 1 avant le début ; absente après la fin. */
  week?: number;
  of: number;
  start: string;
  days: WeekDay[];
};

/** Accueil du studio : la semaine du programme actif, la clé de chaque jour (comme au téléphone). */
export function weekSummary(
  programmes: Programme[],
  seances: Seance[],
  today: string,
): WeekSummary | null {
  const p = pickActiveProgramme(programmes, today);
  if (!p) return null;
  const now = currentWeek(p, today);
  const phase = now !== null ? "during" : today < p.start ? "before" : "after";
  const base = {
    slug: p.slug,
    name: p.name,
    ...(p.goal ? { goal: p.goal } : {}),
    phase,
    of: p.weeks,
    start: p.start,
  } as const;
  if (phase === "after") return { ...base, days: [] };
  const week = now ?? 1;
  const row = gridModel(p, seances).weeks.find((w) => w.week === week);
  const monday = addWeeks(p.start, week - 1);
  const days = DAYS.map((day, i): WeekDay => {
    const cell = row?.cells.find((c) => c.day === day);
    const key = cell?.items.find((it) => it.main)?.label;
    return {
      day,
      date: addDays(monday, i),
      ...(key ? { key } : {}),
      others: (cell?.items.length ?? 0) - (key ? 1 : 0),
      changed: cell?.changed ?? false,
    };
  });
  return { ...base, week, days };
}

export const addDays = (iso: string, n: number): string => {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

// --- Textes de la page Programme -------------------------------------------------------------

/** « semaine 3 », « semaines 3 et 4 », « semaines 1 à 3 ». */
export const weeksLabel = (from: number, to: number): string =>
  from === to
    ? `semaine ${from}`
    : to === from + 1
      ? `semaines ${from} et ${to}`
      : `semaines ${from} à ${to}`;

const plural = (n: number, one: string, many: string): string => `${n} ${n > 1 ? many : one}`;

const fmt = (opts: Intl.DateTimeFormatOptions) => (iso: string) =>
  new Intl.DateTimeFormat("fr-FR", { ...opts, timeZone: "UTC" }).format(
    new Date(`${iso}T00:00:00Z`),
  );
export const longDay = fmt({ weekday: "long", day: "numeric", month: "long" });
const longDayYear = fmt({ weekday: "long", day: "numeric", month: "long", year: "numeric" });
const shortDayMonth = fmt({ day: "numeric", month: "short" });

/** Première lettre en minuscule, sauf sigle (« Régularité » → « régularité », « PPG » reste). */
const lowerFirst = (s: string): string =>
  /^\p{Lu}\p{Lu}/u.test(s) ? s : s.charAt(0).toLocaleLowerCase("fr") + s.slice(1);

/** Dernier jour du programme (dimanche de sa dernière semaine). */
const lastDay = (p: { start: string; weeks: number }): string => addDays(programmeEnd(p), -1);

/** « 4 semaines · du lundi 30 novembre au dimanche 27 décembre 2026 · objectif : régularité » */
export function programmeSummary(p: { start: string; weeks: number; goal?: string }): string {
  const end = lastDay(p);
  const from = p.start.slice(0, 4) === end.slice(0, 4) ? longDay(p.start) : longDayYear(p.start);
  return [
    plural(p.weeks, "semaine", "semaines"),
    `du ${from} au ${longDayYear(end)}`,
    p.goal ? `objectif : ${lowerFirst(p.goal)}` : "",
  ]
    .filter(Boolean)
    .join(" · ");
}

/** Identité repliée : « Démo · début lundi 30 novembre · 4 semaines · objectif : régularité ». */
export const identityLine = (p: {
  name: string;
  start: string;
  weeks: number;
  goal?: string;
}): string =>
  [
    p.name,
    `début ${longDay(p.start)}`,
    plural(p.weeks, "semaine", "semaines"),
    p.goal ? `objectif : ${lowerFirst(p.goal)}` : "",
  ]
    .filter(Boolean)
    .join(" · ");

/** Règles repliées : « 1 règle · Séries : Finir avec… » (la première, en aperçu). */
export function rulesLine(rules: ProgrammeFrontmatter["rules"]): string {
  const first = rules[0];
  if (!first) return "aucune règle";
  const head = [first.title, first.items[0]].filter(Boolean).join(" : ");
  return [plural(rules.length, "règle", "règles"), head].filter(Boolean).join(" · ");
}

/** Dates d'une semaine qui commence le lundi `monday` : « 30 nov. – 6 déc. », « 7 – 13 déc. ». */
export const weekRange = (monday: string): string => dayRange(monday, addDays(monday, 6));

/** « 14 – 20 déc. », « 30 nov. – 27 déc. ». */
export function dayRange(first: string, last: string): string {
  const from =
    first.slice(0, 7) === last.slice(0, 7)
      ? String(Number(first.slice(8, 10)))
      : shortDayMonth(first);
  return `${from} – ${shortDayMonth(last)}`;
}

/** Semaines (1-based) couvertes par chaque bloc. */
export const blockWeeks = (blocks: { weeks: number }[]): { first: number; last: number }[] => {
  let next = 1;
  return blocks.map((b) => {
    const first = next;
    next += b.weeks;
    return { first, last: next - 1 };
  });
};

const changesCount = (n: number): string => (n === 0 ? "" : plural(n, "changement", "changements"));

/** En-tête de bloc dans la grille : « Bloc 2 · semaines 3 et 4 · 1 changement ». */
export function blockLabel(blocks: Block[], bi: number): string {
  const { first, last } = blockWeeks(blocks)[bi]!;
  return [`Bloc ${bi + 1}`, weeksLabel(first, last), changesCount(blocks[bi]!.changes.length)]
    .filter(Boolean)
    .join(" · ");
}

export const DAY_NAME: Record<Day, string> = {
  lun: "lundi",
  mar: "mardi",
  mer: "mercredi",
  jeu: "jeudi",
  ven: "vendredi",
  sam: "samedi",
  dim: "dimanche",
};

/** Bloc replié : « semaines 3 et 4 · semaine type : lundi, jeudi · 1 changement ». */
export function blockSummary(blocks: Block[], bi: number): string {
  const { first, last } = blockWeeks(blocks)[bi]!;
  const b = blocks[bi]!;
  const days = DAYS.filter((d) => (b.days[d]?.items.length ?? 0) > 0).map((d) => DAY_NAME[d]);
  return [
    weeksLabel(first, last),
    `semaine type : ${days.length ? days.join(", ") : "vide"}`,
    changesCount(b.changes.length),
  ]
    .filter(Boolean)
    .join(" · ");
}

// --- Divers ----------------------------------------------------------------------------------

/** Lundis proposés : 12 semaines avant ce lundi, 52 après, plus la valeur actuelle. */
export function mondayOptions(today: string, current: string): { value: string; label: string }[] {
  const first = addWeeks(mondayOf(today), -12);
  const values = Array.from({ length: 65 }, (_, i) => addWeeks(first, i));
  if (current && !values.includes(current)) values.push(current);
  return values.sort().map((value) => ({ value, label: `lun. ${ddmmyyyy(value)}` }));
}

/** Fin du programme (lundi qui suit sa dernière semaine), `AAAA-MM-JJ`. */
export const programmeEnd = (p: { start: string; weeks: number }): string =>
  addWeeks(p.start, p.weeks);

export type ProgrammeErrors = {
  /** Champs du haut (`name`, `start`, `goal`, `weeks`). */
  fields: Record<string, string>;
  /** Par index de bloc : « champ : message ». */
  blocks: Record<number, string[]>;
  other: [string, string][];
};

/** Erreurs de champ d'un 422 rangées sous le champ ou le bloc. */
export function splitProgrammeErrors(fields: Record<string, string>): ProgrammeErrors {
  const out: ProgrammeErrors = { fields: {}, blocks: {}, other: [] };
  for (const [key, message] of Object.entries(fields)) {
    const block = /^blocks\.(\d+)\.?(.*)$/.exec(key);
    if (block) {
      (out.blocks[Number(block[1])] ??= []).push(block[2] ? `${block[2]} : ${message}` : message);
    } else if (["name", "start", "goal", "weeks"].includes(key)) {
      out.fields[key] = message;
    } else {
      out.other.push([key, message]);
    }
  }
  return out;
}

/** Création : slug valide et libre. */
export function programmeSlugError(slug: string, taken: string[]): string | null {
  if (!/^[a-z0-9-]+$/.test(slug)) return "Slug : a-z, 0-9 et - seulement.";
  if (taken.includes(slug)) return `Un programme « ${slug} » existe déjà.`;
  return null;
}

/** Programme de la semaine du jour, sinon le prochain, sinon le dernier (par `start`) ; null si aucun. */
export function currentProgrammeSlug(programmes: Programme[], today: string): string | null {
  const byStart = [...programmes].sort((a, b) => a.start.localeCompare(b.start));
  const during = byStart.filter((p) => currentWeek(p, today) !== null);
  const next = byStart.find((p) => p.start > today);
  return (during.at(-1) ?? next ?? byStart.at(-1))?.slug ?? null;
}
