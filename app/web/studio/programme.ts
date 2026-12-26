import { ACTIVITY_LABEL } from "../lib/seance-icons";
import { deepEqualDose } from "../../domain/dose-view";
import { addWeeks } from "../../domain/programme";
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
} from "../../domain/schema";
import { mondayOf } from "../../domain/week";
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
  /** Objectifs du profil servis par le plan, et ce qu'ils visent. */
  objectifs?: ProgrammeFrontmatter["objectifs"];
  /** Alertes dites voulues (clés). */
  voulu?: string[];
  body: string;
};

// Copies à la main : le formulaire est un proxy Vue, que `structuredClone` refuse.
const copyDose = (d: Dose): Dose =>
  Object.fromEntries(Object.entries(d).map(([k, v]) => [k, Array.isArray(v) ? [...v] : v])) as Dose;

function cleanItem(item: DayItem): DayItem {
  const main = item.main ? { main: true } : {};
  return "seance" in item
    ? { seance: item.seance, ...main }
    : {
        activity: item.activity,
        label: item.label,
        ...main,
        ...(item.minutes && { minutes: [item.minutes[0], item.minutes[1]] }),
      };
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
  ...(b.rounds?.length && { rounds: b.rounds.map((r) => ({ ...r })) }),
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
    ...(f.objectifs?.length && {
      objectifs: f.objectifs.map((o) => ({ id: o.id, cibles: [...o.cibles] })),
    }),
    ...(f.voulu?.length && { voulu: [...f.voulu] }),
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
    ...(fm.objectifs && { objectifs: fm.objectifs }),
    ...(fm.voulu && { voulu: fm.voulu }),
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
    : "activity" in a &&
      "activity" in b &&
      a.activity === b.activity &&
      a.label === b.label &&
      a.minutes?.join() === b.minutes?.join());

const samePlan = (a: DayPlan | undefined, b: DayPlan | undefined): boolean =>
  (a?.note ?? "") === (b?.note ?? "") && sameList(a?.items ?? [], b?.items ?? [], sameItem);

const sameBlock = (a: Block, b: Block): boolean =>
  a.weeks === b.weeks &&
  DAYS.every((d) => samePlan(a.days[d], b.days[d])) &&
  sameList(
    a.changes,
    b.changes,
    (x, y) => x.seance === y.seance && x.step === y.step && deepEqualDose(x.dose, y.dose),
  ) &&
  sameList(
    a.rounds ?? [],
    b.rounds ?? [],
    (x, y) => x.seance === y.seance && x.step === y.step && x.count === y.count,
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
    sameList(x.cles ?? [], y.cles ?? [], (c, d) => c === d) &&
    sameList(
      x.objectifs ?? [],
      y.objectifs ?? [],
      (o, q) => o.id === q.id && sameList(o.cibles, q.cibles, (c, d) => c === d),
    ) &&
    sameList(x.voulu ?? [], y.voulu ?? [], (c, d) => c === d)
  );
}

// --- Semaine type ----------------------------------------------------------------------------

/** Libellé français d'une activité, repris comme libellé par défaut d'un nouvel élément. */
export const ACTIVITY_LABELS: Record<Activity, string> = ACTIVITY_LABEL;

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

/** Semaine du programme qui contient `today` (1..weeks), `null` avant le début ou après la fin. */
export function currentWeek(p: { start: string; weeks: number }, today: string): number | null {
  if (today < p.start || today >= programmeEnd(p)) return null;
  for (let w = p.weeks; w >= 1; w--) if (today >= addWeeks(p.start, w - 1)) return w;
  return null;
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
export const shortDayMonth = fmt({ day: "numeric", month: "short" });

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

export const capital = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

export const DAY_NAME: Record<Day, string> = {
  lun: "lundi",
  mar: "mardi",
  mer: "mercredi",
  jeu: "jeudi",
  ven: "vendredi",
  sam: "samedi",
  dim: "dimanche",
};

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

/** Programme de la semaine du jour, sinon le prochain, sinon le dernier (par `start`) ; null si aucun. */
export function currentProgrammeSlug(programmes: Programme[], today: string): string | null {
  const byStart = [...programmes].sort((a, b) => a.start.localeCompare(b.start));
  const during = byStart.filter((p) => currentWeek(p, today) !== null);
  const next = byStart.find((p) => p.start > today);
  return (during.at(-1) ?? next ?? byStart.at(-1))?.slug ?? null;
}
