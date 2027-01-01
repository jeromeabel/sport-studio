import { addDays } from "./calendar.ts";
import { isLive, type JournalEntry } from "./journal.ts";
import {
  doseText,
  doseVolume,
  isActive,
  planName,
  roundsIn,
  servesGoal,
  sorteOf,
  type Sorte,
} from "./plan-grid.ts";
import type { Objectif } from "./profil.ts";
import { resolveSchedule, type ResolvedWeek } from "./programme.ts";
import { isOldMeasure, palierText, rankOf, relevesOf, valueText, type Repere } from "./reperes.ts";
import {
  DAYS,
  type Day,
  type DayItem,
  type Exercise,
  type Programme,
  type Seance,
  type Step,
} from "./schema.ts";
import { weeksText } from "./seance-list.ts";
import { mondayOf } from "./week.ts";

export type ObjectifContext = {
  reperes: readonly Repere[];
  entries: readonly JournalEntry[];
  programme: Programme | null;
  seances: Seance[];
  exercises: Exercise[];
  today: string;
};
/** `declared` : dit par l'utilisateur, pas encore mesuré. */
export type NowState = "measured" | "declared" | "none";
export type PathStep = { text: string; image: string | null; state: "past" | "here" | "next" };
export type GoalItem = {
  key: string;
  name: string;
  sorte: Sorte | null;
  weeks: string;
  /** Exercice dont on donne la dose ; rien pour une activité. */
  exercise: string | null;
  dose: string | null;
};
export type ObjectifView = {
  title: string;
  test: Repere | null;
  now: { value: string | null; state: NowState; date: string | null };
  /** Ce qui remplace l'image dans la liste, faute d'image. */
  tile: string;
  steps: PathStep[];
  /** La dernière étape est tenue. */
  done: boolean;
  next: string | null;
  nextTest: string | null;
  /** Quand noter le test, si aucun jour n'est prévu. */
  when: string | null;
  /** Ce qu'il faut savoir du chemin, là où on en est. */
  note: string | null;
  /** Le plan le vise, y touche par ses exercices, ou ne le travaille pas. */
  plan: "aims" | "touches" | "none";
  days: { day: Day; items: GoalItem[] }[];
};

export const goalTitle = (o: Objectif): string => o.titre ?? o.court ?? o.texte;

/** Test qui dit où on en est : celui que la note nomme, sinon le premier qui suit l'objectif. */
export function goalTest(o: Objectif, reperes: readonly Repere[]): Repere | null {
  const live = reperes.filter((r) => r.status !== "paused");
  return (
    live.find((r) => r.slug === o.test) ??
    live
      .filter((r) => r.objectifs?.includes(o.id))
      .sort((a, b) => (a.order ?? Infinity) - (b.order ?? Infinity))[0] ??
    null
  );
}

/** Relevés qui donnent un niveau ; « je ne sais pas » et « passé » n'en donnent aucun. */
const known = (r: Repere, entries: readonly JournalEntry[]) =>
  relevesOf(entries, r.slug).filter(
    (e) => isLive(e) && !isOldMeasure(r, e) && (e.mode === undefined || e.mode === "declare"),
  );

/** Textes écrits pour ce niveau ; `amount` : le nombre noté avec la version. */
function levelAt(o: Objectif, niveau: number, amount?: number) {
  const l = o.niveaux?.find((x) => x.niveau === niveau);
  const counted = l?.valeur?.includes("{n}");
  return {
    valeur: counted && amount === undefined ? undefined : l?.valeur?.replace("{n}", `${amount}`),
    suite:
      l?.avant !== undefined && (amount === undefined || amount >= l.avant) ? undefined : l?.suite,
    extra: { when: l?.quand ?? null, note: l?.note ?? null },
  };
}

function pathOf(o: Objectif, test: Repere | null, entries: readonly JournalEntry[]) {
  const now: ObjectifView["now"] = { value: null, state: "none", date: null };
  if (!test) {
    const steps = (o.etapes ?? []).map((text): PathStep => ({ text, image: null, state: "next" }));
    const at = levelAt(o, 0);
    return { now, steps, done: false, next: at.suite ?? steps[0]?.text ?? null, ...at.extra };
  }
  const releves = known(test, entries);
  const [first, last] = [releves[0], releves.at(-1)];
  const said = last ? undefined : o.declare;
  const level = last?.value ?? said?.valeur;
  const kilos = test.kind === "poids" ? o.paliers : undefined;
  const count = kilos?.length ?? test.paliers.length;
  const rank = ((): number => {
    if (level === undefined) return 0;
    if (kilos) return kilos.filter((kg) => level <= kg).length;
    const gain = test.kind === "poids" ? (first?.value ?? level) - level : level;
    return Math.min(rankOf(test, gain), count);
  })();
  const at = levelAt(o, rank, last?.amount);
  const text = (i: number): string => {
    if (kilos) return valueText(test, kilos[i]!);
    return test.kind === "poids" && first
      ? valueText(test, Math.round((first.value - test.paliers[i]!) * 10) / 10)
      : palierText(test, i);
  };
  const steps = Array.from({ length: count }, (_, i): PathStep => ({
    text: text(i),
    image: test.images?.[i] ?? null,
    state: i + 1 < rank ? "past" : i + 1 === rank ? "here" : "next",
  }));
  const from: ObjectifView["now"] = last
    ? {
        value: at.valeur ?? valueText(test, last.value),
        state: last.mode === "declare" ? "declared" : "measured",
        date: last.date,
      }
    : said
      ? { value: said.texte, state: "declared", date: said.date ?? null }
      : now;
  if (level === undefined)
    return {
      now: from,
      steps,
      done: false,
      next: at.suite ?? "Savoir d'où tu pars",
      ...at.extra,
    };
  if (rank === 0 && test.kind !== "palier")
    steps.unshift({ text: from.value!, image: null, state: "here" });
  // Sans paliers (une longueur), il n'y a ni bout du chemin ni suite à inventer.
  const done = count > 0 && rank === count;
  return {
    now: from,
    steps,
    done,
    next: at.suite ?? (done ? "Tenir ce résultat" : text(rank) || null),
    ...at.extra,
  };
}

/** Unité montrée sans image ; les autres types n'en ont pas. */
const TILES: Partial<Record<Repere["kind"], string>> = {
  poids: "kg",
  distance: "km",
  longueur: "cm",
};

const stepsOf = (s: Seance): Step[] => s.phases.flatMap((ph) => ph.steps);

function nextTest(test: Repere, c: ObjectifContext, weeks: ResolvedWeek[]): string | null {
  if (!c.programme) return null;
  const monday = mondayOf(c.programme.start);
  const at = (week: number, day: Day) => addDays(monday, (week - 1) * 7 + DAYS.indexOf(day));
  const planned = (c.programme.tests ?? [])
    .filter((t) => t.repere === test.slug)
    .map((t) => at(t.week, t.day));
  const inSeance = weeks.flatMap((w) =>
    DAYS.filter((day) =>
      w.days[day]?.items.some(
        (i) =>
          "seance" in i &&
          c.seances
            .filter((s) => s.slug === i.seance)
            .flatMap(stepsOf)
            .some(
              (st) =>
                st.repere === test.slug &&
                st.status !== "paused" &&
                (!st.days || st.days.includes(day)),
            ),
      ),
    ).map((day) => at(w.week, day)),
  );
  const noted = new Set(known(test, c.entries).map((e) => e.date));
  return [...planned, ...inSeance].filter((d) => d >= c.today && !noted.has(d)).sort()[0] ?? null;
}

const nameOfItem = (i: DayItem, c: ObjectifContext): string => {
  if ("activity" in i) return i.label;
  const s = c.seances.find((x) => x.slug === i.seance);
  return s ? planName(s) : i.seance;
};

/**
 * Dose de l'exercice qui travaille l'objectif : départ, puis la plus haute si elle monte. L'exercice
 * clé de la séance d'abord, sinon le plus chargé : jamais un échauffement quand il y a mieux.
 */
function doseOf(
  item: DayItem,
  day: Day,
  weeks: ResolvedWeek[],
  o: Objectif,
  c: ObjectifContext,
): Pick<GoalItem, "exercise" | "dose"> {
  const nothing = { exercise: null, dose: null };
  if ("activity" in item) {
    if (!item.minutes) return nothing;
    const [min, max] = item.minutes;
    return { exercise: null, dose: min === max ? `${min} min` : `${min} à ${max} min` };
  }
  const seance = c.seances.find((s) => s.slug === item.seance);
  if (!seance) return nothing;
  const dosesOf = (step: Step) => {
    const inRounds = seance.phases.some((ph) => ph.rounds && ph.steps.includes(step));
    return weeks.flatMap((w) => {
      const dose = w.doses[seance.slug]?.[step.id];
      if (!dose) return [];
      return [inRounds ? { ...dose, sets: roundsIn(w, seance, step.id) } : dose];
    });
  };
  const all = stepsOf(seance)
    .filter((st) => isActive(st, day) && works(st, o))
    .map((step) => ({ step, doses: dosesOf(step) }))
    .filter((x) => x.doses.length > 0);
  const volume = (x: (typeof all)[number]) => Math.max(...x.doses.map(doseVolume));
  const best =
    all.find((x) => seance.plan?.cle?.includes(x.step.id)) ??
    all.sort((a, b) => volume(b) - volume(a))[0];
  if (!best) return nothing;
  const { step, doses } = best;
  const top = doses.reduce((a, b) => (doseVolume(b) > doseVolume(a) ? b : a));
  const [from, to] = [doseText(doses[0]), doseText(top)];
  const exercise = c.exercises.find((e) => e.slug === step.slug)?.name ?? null;
  return { exercise, dose: from === to ? from : `${from} → ${to}` };
}

const works = (st: Step, o: Objectif): boolean =>
  st.slug !== undefined && (o.exercices?.includes(st.slug) ?? false);

function inPlan(o: Objectif, c: ObjectifContext, weeks: ResolvedWeek[]) {
  const aim = c.programme?.objectifs?.find((g) => g.id === o.id);
  const serves = (item: DayItem, day: Day): boolean => {
    const seance = "seance" in item ? c.seances.find((s) => s.slug === item.seance) : undefined;
    // Un bilan mesure, il ne travaille rien.
    if (seance && stepsOf(seance).some((st) => st.repere !== undefined)) return false;
    if (aim) return servesGoal(item, { cibles: aim.cibles ?? [] });
    if ("activity" in item) return o.activites?.includes(item.activity) ?? false;
    return !!seance && stepsOf(seance).some((st) => isActive(st, day) && works(st, o));
  };
  const days = DAYS.map((day) => {
    const found = new Map<string, { item: DayItem; weeks: ResolvedWeek[] }>();
    for (const w of weeks)
      for (const item of w.days[day]?.items ?? []) {
        if (!serves(item, day)) continue;
        const key = "seance" in item ? `s:${item.seance}` : `a:${item.activity}`;
        const seen = found.get(key);
        if (seen) seen.weeks.push(w);
        else found.set(key, { item, weeks: [w] });
      }
    const items = [...found].map(([key, f]): GoalItem => ({
      key,
      name: nameOfItem(f.item, c),
      sorte: sorteOf(f.item, c),
      weeks:
        weeksText(
          f.weeks.map((w) => w.week),
          weeks.length,
        ).replace(/^, /, "") || "chaque semaine",
      ...doseOf(f.item, day, f.weeks, o, c),
    }));
    return { day, items };
  });
  const some = days.some((d) => d.items.length > 0);
  return { days, plan: aim ? ("aims" as const) : some ? ("touches" as const) : ("none" as const) };
}

/** Tout ce que la page Objectifs montre d'un objectif ; rien n'est deviné. */
export function objectifView(o: Objectif, c: ObjectifContext): ObjectifView {
  const weeks = c.programme ? resolveSchedule(c.programme, c.seances).weeks : [];
  const test = goalTest(o, c.reperes);
  return {
    title: goalTitle(o),
    test,
    tile: (test && TILES[test.kind]) ?? "—",
    ...pathOf(o, test, c.entries),
    nextTest: test && nextTest(test, c, weeks),
    ...inPlan(o, c, weeks),
  };
}
