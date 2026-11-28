import type { Bundle } from "./bundle.ts";
import { doseText, effectiveDose, plannedDose, type Adjustment } from "./dose-view.ts";
import { addWeeks } from "./programme.ts";
import { DAYS, type Day } from "./schema.ts";
import {
  dayOf,
  mondayOf,
  principalItem,
  programmeWeek,
  weekDates,
  type BundleProgramme,
} from "./week.ts";

export type SheetStep = {
  id: string;
  label: string;
  text: string;
  image: string | null;
  days: Day[];
  caution: boolean;
};
export type SheetPhase = { title: string; subtitle?: string; steps: SheetStep[] };
export type SeanceSheet = {
  slug: string;
  title: string;
  quick: boolean;
  plannedDays: Day[];
  phases: SheetPhase[];
};

const plannedDays = (p: BundleProgramme | null, slug: string, week: number | null): Day[] => {
  if (!p) return [];
  const plan = p.schedule.find((w) => w.week === (week ?? 1)) ?? p.schedule[0];
  return DAYS.filter((d) => plan?.days[d]?.items.some((i) => "seance" in i && i.seance === slug));
};

/** Fiches séance : doses de la semaine `week` (ou de base), ajustements applicables, `paused` exclues. */
export function seanceSheets(
  bundle: Bundle,
  week: number | null,
  adjustments: Adjustment[],
): SeanceSheet[] {
  const sheets = bundle.seances.map((s): SeanceSheet => {
    const phases = s.phases
      .map((ph): SheetPhase => ({
        title: ph.title,
        ...(ph.subtitle !== undefined && { subtitle: ph.subtitle }),
        steps: ph.steps
          .filter((st) => st.status !== "paused")
          .map((st): SheetStep => {
            const adj = adjustments.find((a) => a.seance === s.slug && a.step === st.id);
            const { dose, adjusted } = effectiveDose(plannedDose(bundle, s.slug, st.id, week), adj);
            const exo = st.slug ? bundle.exos.find((e) => e.slug === st.slug) : undefined;
            return {
              id: st.id,
              label: st.label,
              text: doseText({ detail: st.detail, dose, base: st.dose, adjusted }),
              image: exo?.postures[0]?.image ?? null,
              days: st.days ?? [],
              caution: st.status === "caution",
            };
          }),
      }))
      .filter((ph) => ph.steps.length > 0);
    return {
      slug: s.slug,
      title: s.title,
      quick: s.quick === true,
      plannedDays: plannedDays(bundle.programme, s.slug, week),
      phases,
    };
  });
  return [...sheets.filter((s) => !s.quick), ...sheets.filter((s) => s.quick)];
}

export type MonthItem = { label: string; main: boolean };
export type MonthCell = {
  date: string;
  inMonth: boolean;
  inProgramme: boolean;
  items: MonthItem[];
};
export type MonthRow = { week: number | null; blockStart: number | null; cells: MonthCell[] };

export const MONTHS_FR = [
  "janvier",
  "février",
  "mars",
  "avril",
  "mai",
  "juin",
  "juillet",
  "août",
  "septembre",
  "octobre",
  "novembre",
  "décembre",
] as const;

export function monthTitle(month: string): string {
  const [y, m] = month.split("-") as [string, string];
  return `${MONTHS_FR[Number(m) - 1]} ${y}`;
}

const lastDayOf = (month: string): string => {
  const [y, m] = month.split("-").map(Number) as [number, number];
  return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
};

/** Mois (AAAA-MM) couverts par le programme, ordre croissant. */
export function programmeMonths(p: BundleProgramme): string[] {
  const first = p.start.slice(0, 7);
  const last = addWeeks(p.start, p.weeks).slice(0, 10);
  // dernier jour inclus = veille de la fin exclue
  const lastIncluded = new Date(Date.parse(`${last}T00:00:00Z`) - 86_400_000)
    .toISOString()
    .slice(0, 10)
    .slice(0, 7);
  const months: string[] = [];
  let [y, m] = first.split("-").map(Number) as [number, number];
  for (;;) {
    const key = `${y}-${String(m).padStart(2, "0")}`;
    months.push(key);
    if (key >= lastIncluded) break;
    m += 1;
    if (m > 12) {
      m = 1;
      y += 1;
    }
  }
  return months;
}

/** Grille d'un mois : lignes lundi → dimanche, éléments du programme sur les jours du mois. */
export function monthGrid(
  p: BundleProgramme,
  seances: Bundle["seances"],
  month: string,
): MonthRow[] {
  const first = `${month}-01`;
  const end = addWeeks(p.start, p.weeks);
  const inProgramme = (d: string) => p.start <= d && d < end;
  const titleOf = (slug: string) => seances.find((s) => s.slug === slug);
  const rows: MonthRow[] = [];
  const last = mondayOf(lastDayOf(month));
  for (let monday = mondayOf(first); monday <= last; monday = addWeeks(monday, 1)) {
    const inWeek = inProgramme(monday);
    const wk = inWeek ? programmeWeek(p, monday) : null;
    const blockNo = wk?.plan.block ?? null;
    const prevBlock = wk && wk.week > 1 ? p.schedule[wk.week - 2]?.block : undefined;
    const blockStart =
      wk && blockNo !== null && wk.week > 1 && prevBlock !== blockNo ? blockNo : null;
    rows.push({
      week: wk?.week ?? null,
      blockStart,
      cells: weekDates(monday).map((date): MonthCell => {
        const inM = date.startsWith(month);
        const inP = inProgramme(date);
        const plan = inM && inP ? programmeWeek(p, date).plan.days[dayOf(date)] : undefined;
        const main = plan && principalItem(plan);
        const items = (plan?.items ?? []).flatMap((i): MonthItem[] => {
          if ("seance" in i) {
            const s = titleOf(i.seance);
            return s?.quick ? [] : [{ label: s?.title ?? i.seance, main: i === main }];
          }
          return [{ label: i.label, main: i === main }];
        });
        return { date, inMonth: inM, inProgramme: inP, items };
      }),
    });
  }
  return rows;
}
