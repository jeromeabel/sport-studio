import { familleOf, type Famille } from "./famille.ts";
import { minutesText } from "./dose-view.ts";
import { phaseRounds, resolveSchedule, type ResolvedWeek } from "./programme.ts";
import { phaseRole } from "./rules.ts";
import {
  DAYS,
  type Day,
  type DayItem,
  type Dose,
  type Exercise,
  type Programme,
  type ProgrammeTest,
  type Range,
  type Seance,
  type Step,
} from "./schema.ts";
import { principalItem } from "./week.ts";

export type Sorte = "force" | "souffle" | "souplesse";
export const SORTE_LABEL: Record<Sorte, string> = {
  force: "Force",
  souffle: "Souffle",
  souplesse: "Souplesse",
};

export type PlanContext = { programme: Programme; seances: Seance[]; exercises: Exercise[] };
/** `what` : étape que le texte décrit ; `null` quand le texte se suffit (tours, minutes). */
export type CellPart = { text: string; what: string | null };
export type PlanCell = {
  from: number;
  to: number;
  text: string | null;
  /** Au-dessus de toutes les semaines d'avant. */
  up: boolean;
  parts: CellPart[];
};
export type PlanBand = {
  from: number;
  to: number;
  items: DayItem[];
  sorte: Sorte | null;
  title: string;
  cells: PlanCell[];
};
export type PlanRow = { day: Day; sortes: Sorte[]; bands: PlanBand[] };
/** Un test prévu ce jour-là, ou une séance de bilan et son nombre de tests. */
export type PlanTest = ProgrammeTest | { week: number; day: Day; bilan: string; count: number };
export type WeekRole = "Départ" | "On monte" | "On allège" | "On change" | "Pareil";
export type MainStep = { step: string; kind: "dose" | "rounds" };

const SORTE_OF: Record<Famille, Sorte> = {
  endurance: "souffle",
  renforcement: "force",
  equilibre: "force",
  souplesse: "souplesse",
};
const high = (r: Range): number => (typeof r === "number" ? r : r[1]);
const show = (r: Range): string => (typeof r === "number" ? String(r) : `${r[0]}–${r[1]}`);

const bodyPhases = (s: Seance) => s.phases.filter((ph) => phaseRole(ph.title) === "body");
const isActive = (st: Step, day?: Day): boolean =>
  st.status !== "paused" &&
  st.repere === undefined &&
  (day === undefined || !st.days || st.days.includes(day));
const seanceOf = (item: DayItem, c: PlanContext): Seance | undefined =>
  "seance" in item ? c.seances.find((s) => s.slug === item.seance) : undefined;

/** Sorte d'effort d'un élément du plan ; pause bureau ou séance sans type : celle de ses exercices. */
export function sorteOf(item: DayItem, c: PlanContext): Sorte | null {
  if ("activity" in item) return "souffle";
  const seance = seanceOf(item, c);
  if (!seance) return null;
  if (seance.type && seance.type !== "bureau") return SORTE_OF[familleOf(seance.type)];
  const count = new Map<Sorte, number>();
  for (const st of bodyPhases(seance).flatMap((ph) => ph.steps)) {
    const exo = c.exercises.find((e) => e.slug === st.slug);
    if (!exo || !isActive(st)) continue;
    const sorte = SORTE_OF[familleOf(exo.type)];
    count.set(sorte, (count.get(sorte) ?? 0) + 1);
  }
  return (
    [...count].reduce<[Sorte, number] | null>((a, b) => (a && a[1] >= b[1] ? a : b), null)?.[0] ??
    null
  );
}

/** Tests d'une séance de bilan faits ce jour-là. */
export const testsOf = (seance: Seance, day: Day): number =>
  seance.phases
    .flatMap((ph) => ph.steps)
    .filter(
      (st) =>
        st.repere !== undefined && st.status !== "paused" && (!st.days || st.days.includes(day)),
    ).length;

const plansSeance = (w: ResolvedWeek, slug: string, day?: Day): boolean =>
  (day ? [day] : DAYS).some((d) =>
    w.days[d]?.items.some((i) => "seance" in i && i.seance === slug),
  );

const doseVolume = (dose: Dose | undefined): number =>
  dose
    ? (dose.sets === undefined ? 1 : high(dose.sets)) *
      high(dose.reps ?? dose.hold ?? dose.duration ?? 1)
    : 0;

const phaseOf = (seance: Seance, step: string) =>
  seance.phases.find((ph) => ph.steps.some((st) => st.id === step));
const roundsIn = (w: ResolvedWeek, seance: Seance, step: string): number => {
  const phase = phaseOf(seance, step);
  return (phase && phaseRounds(phase, w.rounds?.[seance.slug])?.count) ?? 1;
};

function findMain(seance: Seance, weeks: ResolvedWeek[], day?: Day): MainStep | null {
  const planned = weeks.filter((w) => plansSeance(w, seance.slug, day));
  const seen = planned.length > 0 ? planned : weeks;
  const dose = (w: ResolvedWeek, step: string) => w.doses[seance.slug]?.[step];
  const candidates = bodyPhases(seance).flatMap((ph) => {
    const steps = ph.steps.filter((st) => isActive(st, day));
    const doses = steps
      .filter((st) => seen.some((w) => dose(w, st.id)))
      .map((st) => ({
        main: { step: st.id, kind: "dose" } as MainStep,
        values: seen.map((w) => JSON.stringify(doseText(dose(w, st.id)))),
      }));
    if (!ph.rounds || !steps[0]) return doses;
    const first = steps[0].id;
    return [
      {
        main: { step: first, kind: "rounds" } as MainStep,
        values: seen.map((w) => String(roundsIn(w, seance, first))),
      },
      ...doses,
    ];
  });
  const moves = (values: string[]) => values.filter((v, i) => i > 0 && v !== values[i - 1]).length;
  return (
    candidates.reduce<(typeof candidates)[number] | null>(
      (best, x) => (best && moves(best.values) >= moves(x.values) ? best : x),
      null,
    )?.main ?? null
  );
}

/**
 * Étape qui dit le mieux comment la séance évolue : celle du corps qui change le plus souvent, à
 * égalité la première. Jamais l'échauffement, une étape en pause ni un test. `day` : écarte les
 * étapes réservées à d'autres jours.
 */
export function mainStep(seance: Seance, c: PlanContext, day?: Day): MainStep | null {
  return findMain(seance, resolveSchedule(c.programme, c.seances).weeks, day);
}

const secondsText = (r: Range): string =>
  high(r) >= 60 && [r].flat().every((n) => n % 60 === 0)
    ? `${show(typeof r === "number" ? r / 60 : [r[0] / 60, r[1] / 60])} min`
    : `${show(r)} s`;

/** Dose courte de la grille, sans repos ni côté : « 3 × 8 », « 2 × 30 s », « 5 min ». */
export function doseText(dose: Dose | undefined): string | null {
  if (!dose) return null;
  const time = dose.hold ?? dose.duration;
  const amount =
    dose.reps !== undefined ? show(dose.reps) : time !== undefined ? secondsText(time) : null;
  if (dose.sets !== undefined) {
    if (amount !== null) return `${show(dose.sets)} × ${amount}`;
    return high(dose.sets) > 1 ? `${show(dose.sets)} séries` : "1 série";
  }
  return dose.reps !== undefined ? `${amount} rép.` : amount;
}

type Shown = CellPart & { key: string; volume: number };

/** Ce qu'un élément montre une semaine donnée ; `null` : rien à dire. */
function shownOf(item: DayItem, w: ResolvedWeek, weeks: ResolvedWeek[], day: Day, c: PlanContext) {
  if ("activity" in item) {
    if (!item.minutes) return null;
    const key = `${item.activity}|${item.label}`;
    return { text: minutesText(item.minutes), what: null, key, volume: item.minutes[1] };
  }
  const seance = seanceOf(item, c);
  const main = seance && findMain(seance, weeks, day);
  if (seance && !main) {
    const n = testsOf(seance, day);
    const text = n === 1 ? "1 test" : `${n} tests`;
    return n === 0 ? null : { text, what: null, key: `${seance.slug}|tests`, volume: 0 };
  }
  if (!main) return null;
  const key = `${seance.slug}|${main.kind}|${main.step}`;
  if (main.kind === "rounds") {
    const n = roundsIn(w, seance, main.step);
    return { text: n === 1 ? "1 tour" : `${n} tours`, what: null, key, volume: n };
  }
  const dose = w.doses[seance.slug]?.[main.step];
  const text = doseText(dose);
  const what = phaseOf(seance, main.step)?.steps.find((st) => st.id === main.step)?.label ?? null;
  return text === null ? null : { text, what, key, volume: doseVolume(dose) };
}

/** Cet élément du jour demande plus que toutes les semaines d'avant. */
export function itemRises(item: DayItem, at: { week: number; day: Day }, c: PlanContext): boolean {
  const { weeks } = resolveSchedule(c.programme, c.seances);
  const name = (i: DayItem) => ("seance" in i ? i.seance : `${i.activity}|${i.label}`);
  const shown = weeks.map((w) => {
    const here = w.days[at.day]?.items.find((i) => name(i) === name(item));
    return here ? shownOf(here, w, weeks, at.day, c) : null;
  });
  const now = shown[at.week - 1];
  const before = shown.slice(0, at.week - 1).filter((s) => s !== null && s.key === now?.key);
  return !!now && before.length > 0 && before.every((s) => s!.volume < now.volume);
}

const bandKey = (items: DayItem[]): string =>
  JSON.stringify(
    items.map((i) => ("seance" in i ? [i.seance, !!i.main] : [i.activity, i.label, !!i.main])),
  );

/** Suites de semaines voisines de même clé. */
function runs<T>(values: T[], key: (v: T) => string): T[][] {
  return values.reduce<T[][]>((out, v) => {
    const last = out.at(-1);
    if (last && key(last[0]!) === key(v)) last.push(v);
    else out.push([v]);
    return out;
  }, []);
}

type Shot = { week: number; items: DayItem[]; shown: Shown[] };

/** Volume du corps d'une semaine, par séance ou activité, chaque étape ramenée à son maximum. */
function weekVolumes(weeks: ResolvedWeek[], c: PlanContext) {
  const lines = weeks.map((w) =>
    DAYS.flatMap((day) =>
      (w.days[day]?.items ?? []).flatMap((item) => {
        if ("activity" in item) {
          const from = `activity:${item.activity}`;
          return [{ from, key: from, volume: item.minutes?.[1] ?? 0 }];
        }
        const seance = seanceOf(item, c);
        if (!seance) return [];
        return bodyPhases(seance).flatMap((ph) =>
          ph.steps
            .filter((st) => isActive(st, day))
            .map((st) => ({
              from: `seance:${seance.slug}`,
              key: `${seance.slug}/${st.id}`,
              volume:
                doseVolume(w.doses[seance.slug]?.[st.id]) *
                (ph.rounds ? roundsIn(w, seance, st.id) : 1),
            })),
        );
      }),
    ),
  );
  const max = new Map<string, number>();
  for (const l of lines.flat()) max.set(l.key, Math.max(max.get(l.key) ?? 0, l.volume));
  return lines.map((week) =>
    week.map((l) => ({ ...l, share: l.volume === 0 ? 0 : l.volume / max.get(l.key)! })),
  );
}

const contents = (w: ResolvedWeek): string[] =>
  DAYS.flatMap((d) =>
    (w.days[d]?.items ?? []).map((i) =>
      "seance" in i ? `seance:${i.seance}` : `activity:${i.activity}`,
    ),
  ).sort();

function rolesOf(weeks: ResolvedWeek[], ups: Set<number>, c: PlanContext): WeekRole[] {
  const volumes = weekVolumes(weeks, c);
  const best = new Map<string, number>();
  return weeks.map((w, i) => {
    const now = volumes[i]!;
    const rises = now.some((l) => best.has(l.key) && l.volume > best.get(l.key)!);
    for (const l of now) best.set(l.key, Math.max(best.get(l.key) ?? 0, l.volume));
    if (i === 0) return "Départ";
    if (ups.has(w.week)) return "On monte";
    const [mine, before] = [contents(w), contents(weeks[i - 1]!)];
    // Une séance arrivée cette semaine ne se compare à rien : seules les communes comptent.
    const arrived = mine.some((x) => !before.includes(x));
    const total = (lines: typeof now, others: string[]) =>
      lines.filter((l) => !arrived || others.includes(l.from)).reduce((sum, l) => sum + l.share, 0);
    if (total(now, before) < total(volumes[i - 1]!, mine) - 1e-9) return "On allège";
    if (rises) return "On monte";
    return mine.join() === before.join() ? "Pareil" : "On change";
  });
}

/** Le plan en grille : une ligne par jour, des bandes de semaines pareilles, un rôle par semaine. */
export function planGrid(c: PlanContext): {
  rows: PlanRow[];
  roles: WeekRole[];
  tests: PlanTest[][];
} {
  const { weeks } = resolveSchedule(c.programme, c.seances);
  const ups = new Set<number>();

  const rows = DAYS.map((day): PlanRow => {
    const best = new Map<string, number>();
    const upWeeks = new Set<number>();
    const shots = weeks.map((w): Shot => {
      const items = w.days[day]?.items ?? [];
      const shown = items.flatMap((item) => shownOf(item, w, weeks, day, c) ?? []);
      for (const s of shown) {
        const before = best.get(s.key);
        if (before !== undefined && s.volume > before) upWeeks.add(w.week);
        best.set(s.key, Math.max(before ?? 0, s.volume));
      }
      return { week: w.week, items, shown };
    });
    upWeeks.forEach((w) => ups.add(w));

    const bands = runs(shots, (s) => bandKey(s.items)).map((band): PlanBand => {
      const items = band[0]!.items;
      const main = principalItem({ items });
      // Un bilan ne travaille rien : pas de couleur d'effort.
      const bilan = main && seanceOf(main, c);
      const tested = bilan && testsOf(bilan, day) > 0 && !findMain(bilan, weeks, day);
      const cells = runs(band, (s) => JSON.stringify(s.shown.map((x) => x.text)));
      return {
        from: band[0]!.week,
        to: band.at(-1)!.week,
        items,
        sorte: main && !tested ? sorteOf(main, c) : null,
        title:
          items
            .map((i) => ("seance" in i ? (seanceOf(i, c)?.title ?? i.seance) : i.label))
            .join(" + ") || "Repos",
        cells: cells.map((cell) => ({
          from: cell[0]!.week,
          to: cell.at(-1)!.week,
          text: cell[0]!.shown.map((x) => x.text).join(" · ") || null,
          up: upWeeks.has(cell[0]!.week),
          parts: cell[0]!.shown.map(({ text, what }) => ({ text, what })),
        })),
      };
    });
    return {
      day,
      sortes: [...new Set(bands.flatMap((b) => b.sorte ?? []))],
      bands,
    };
  });

  return {
    rows,
    roles: rolesOf(weeks, ups, c),
    tests: weeks.map((w) =>
      [
        ...(c.programme.tests ?? []).filter((t) => t.week === w.week),
        ...DAYS.flatMap((day) =>
          (w.days[day]?.items ?? []).flatMap((i) => {
            const seance = seanceOf(i, c);
            const count = seance ? testsOf(seance, day) : 0;
            return seance && count > 0 ? [{ week: w.week, day, bilan: seance.title, count }] : [];
          }),
        ),
      ].sort((a, b) => DAYS.indexOf(a.day) - DAYS.indexOf(b.day)),
    ),
  };
}

/** Un objectif du plan vise des séances (slug) ou des activités. */
export const servesGoal = (item: DayItem, goal: { cibles: string[] }): boolean =>
  goal.cibles.includes("seance" in item ? item.seance : item.activity);
