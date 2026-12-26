import type { Bundle } from "./bundle.ts";
import {
  doseText,
  effectiveDose,
  plannedDose,
  plannedRounds,
  type Adjustment,
} from "./dose-view.ts";
import { repereImage } from "./player.ts";
import { addWeeks } from "./programme.ts";
import { roundsText } from "./rounds.ts";
import { DAY_NAMES } from "./home.ts";
import { DAYS, type Activity, type Day, type SeanceType } from "./schema.ts";
import {
  dayOf,
  mondayOf,
  principalItem,
  programmeWeek,
  weekDates,
  type BundleProgramme,
} from "./week.ts";

/** Place pour écrire le résultat d'un test sur la feuille. */
export const TEST_BLANK = "Résultat : ____________";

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
  type?: SeanceType;
  quick: boolean;
  plannedDays: Day[];
  phases: SheetPhase[];
};

const plannedDays = (p: BundleProgramme | null, slug: string, week: number | null): Day[] => {
  if (!p) return [];
  const plan = p.schedule.find((w) => w.week === (week ?? 1)) ?? p.schedule[0];
  return DAYS.filter((d) => plan?.days[d]?.items.some((i) => "seance" in i && i.seance === slug));
};

/** Pied de sécurité obligatoire, répété sur chaque page des fiches. */
export const PRINT_SAFETY = [
  "Douleur > 3/10 : on arrête l'exercice, pas la séance.",
  "Consulter sans attendre : engourdissement, perte de force, douleur continue, réveils nocturnes.",
] as const;

/** Avertissement d'une étape `caution`, en texte sur la fiche. */
export const PRINT_CAUTION = "⚠ Prudence : passer à la moindre douleur";

/** Semaines contiguës du bloc qui contient `week`. */
export function blockWeeks(p: BundleProgramme, week: number): { from: number; to: number } {
  const block = p.schedule.find((w) => w.week === week)?.block;
  if (block === undefined) return { from: week, to: week };
  let from = week;
  let to = week;
  while (p.schedule.find((w) => w.week === from - 1)?.block === block) from -= 1;
  while (p.schedule.find((w) => w.week === to + 1)?.block === block) to += 1;
  return { from, to };
}

export function weeksLabel(r: { from: number; to: number }): string {
  return r.from === r.to ? `semaine ${r.from}` : `semaines ${r.from} à ${r.to}`;
}

/** Fiche d'une séance ; avec `day`, seulement les étapes de ce jour. Ajustements durables seulement. */
function buildSheet(
  bundle: Bundle,
  s: Bundle["seances"][number],
  week: number | null,
  adjustments: Adjustment[],
  day?: Day,
): SeanceSheet {
  const planned = plannedDays(bundle.programme, s.slug, week);
  const phases = s.phases
    .map((ph): SheetPhase => ({
      title: ph.title,
      ...((ph.subtitle !== undefined || ph.rounds) && {
        subtitle: [ph.subtitle, roundsText(plannedRounds(bundle, s.slug, ph, week))]
          .filter(Boolean)
          .join(" · "),
      }),
      steps: ph.steps
        .filter((st) => st.status !== "paused")
        .filter((st) => day === undefined || !st.days || st.days.includes(day))
        .map((st): SheetStep => {
          const adj = adjustments.find(
            (a) => a.seance === s.slug && a.step === st.id && a.date === undefined,
          );
          const { dose, adjusted } = effectiveDose(plannedDose(bundle, s.slug, st.id, week), adj);
          const exo = st.slug ? bundle.exos.find((e) => e.slug === st.slug) : undefined;
          const test = st.repere ? bundle.reperes?.find((r) => r.slug === st.repere) : undefined;
          const followsSeance =
            !st.days || (planned.length > 0 && planned.every((d) => st.days!.includes(d)));
          return {
            id: st.id,
            label: st.label || test?.label || "",
            text: test
              ? TEST_BLANK
              : doseText({ detail: st.detail, dose, base: st.dose, adjusted }),
            image: exo?.postures[0]?.image ?? repereImage(test) ?? null,
            days: followsSeance ? [] : (st.days ?? []),
            caution: st.status === "caution",
          };
        }),
    }))
    .filter((ph) => ph.steps.length > 0);
  return {
    slug: s.slug,
    title: s.title,
    ...(s.type !== undefined && { type: s.type }),
    quick: s.quick === true,
    plannedDays: planned,
    phases,
  };
}

/** Fiches séance : doses de la semaine `week` (ou de base), ajustements durables, `paused` exclues. */
export function seanceSheets(
  bundle: Bundle,
  week: number | null,
  adjustments: Adjustment[],
): SeanceSheet[] {
  const sheets = bundle.seances.map((s) => buildSheet(bundle, s, week, adjustments));
  return [...sheets.filter((s) => !s.quick), ...sheets.filter((s) => s.quick)];
}

export type DaySheetPart =
  | { kind: "seance"; sheet: SeanceSheet; main: boolean }
  | { kind: "activity"; activity: Activity; label: string; main: boolean }
  | { kind: "quick"; slug: string; title: string; type?: SeanceType };
export type DaySheet = { day: Day; title: string; note?: string; parts: DaySheetPart[] };

/** Fiches du jour de la semaine `week` : principal, autres séances, activités, pause bureau. */
export function daySheets(
  bundle: Bundle,
  week: number | null,
  adjustments: Adjustment[],
): DaySheet[] {
  const p = bundle.programme;
  const plan = p && week !== null ? p.schedule.find((w) => w.week === week) : undefined;
  if (!p || !plan) return [];
  return DAYS.flatMap((day): DaySheet[] => {
    const dayPlan = plan.days[day];
    if (!dayPlan) return [];
    const main = principalItem(dayPlan);
    const seances: DaySheetPart[] = [];
    const activities: DaySheetPart[] = [];
    const quicks: DaySheetPart[] = [];
    const dailies: DaySheetPart[] = [];
    const lineOf = (s: Bundle["seances"][number]): DaySheetPart => ({
      kind: "quick",
      slug: s.slug,
      title: s.title,
      ...(s.type !== undefined && { type: s.type }),
    });
    for (const item of dayPlan.items) {
      const isMain = item === main;
      if ("seance" in item) {
        const s = bundle.seances.find((x) => x.slug === item.seance);
        if (!s) continue;
        // « chaque jour » : une ligne simple, sauf si elle est l'élément principal
        if (s.daily && !isMain) continue;
        if (s.quick) {
          quicks.push(lineOf(s));
          continue;
        }
        const sheet = buildSheet(bundle, s, week, adjustments, day);
        if (sheet.phases.length === 0) continue;
        const part: DaySheetPart = { kind: "seance", sheet, main: isMain };
        seances.push(part);
      } else {
        const part: DaySheetPart = {
          kind: "activity",
          activity: item.activity,
          label: item.label,
          main: isMain,
        };
        activities.push(part);
      }
    }
    // le principal passe en tête, quelle que soit sa nature
    const ordered = [...seances, ...activities];
    const mainIndex = ordered.findIndex((x) => x.kind !== "quick" && x.main);
    if (mainIndex > 0) ordered.unshift(...ordered.splice(mainIndex, 1));
    if (!ordered.length) return [];
    // séances `daily` : une ligne par jour qui a une fiche, sauf celle qui est l'élément principal
    for (const s of bundle.seances) {
      if (s.daily && !ordered.some((x) => x.kind === "seance" && x.sheet.slug === s.slug)) {
        dailies.push(lineOf(s));
      }
    }
    const parts = [...ordered, ...dailies, ...quicks];
    return [
      {
        day,
        title: DAY_NAMES[day],
        ...(dayPlan.note !== undefined && { note: dayPlan.note }),
        parts,
      },
    ];
  });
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

/** Texte brut d'une note : sans les marques d'emphase markdown (`**`, `__`, `*`, `_`). */
export const stripMarkdown = (s: string): string =>
  s
    .replace(/(\*\*|__)(.+?)\1/g, "$2")
    .replace(/(^|[\s(])([*_])(\S(?:.*?\S)?)\2(?=$|[\s).,;:!?])/g, "$1$3");

/** Hauteur utile d'une fiche du jour (mm) et hauteurs estimées de ses éléments. */
const DAY_PAGE_MM = 235;
/** Côté (mm) de la case posture par nombre de colonnes ; miroir de `--box` dans `app/web/style.css` (`.print-sheet-day`, `.print-cols-4`, `.print-cols-5`), un test les compare. */
export const BOX_MM: Record<3 | 4 | 5, number> = { 3: 40, 4: 30, 5: 23 };
/** Caractères d'une ligne de la note du jour (estimation du nombre de lignes). */
export const NOTE_LINE_CHARS = 90;
/** Un libellé plus long que 28 caractères passe à la ligne dans une carte de 23 mm. */
export const TALL_LABEL_CHARS = 28;
const ROW_EXTRA_MM = 13; // nom, dose, interstices
const PHASE_HEAD_MM = 8;
const SEANCE_HEAD_MM = 9;
const LINE_MM = 8;
const SUBTITLE_MM = 5;
const TALL_ROW_MM = 6;

/** Une phase d'une fiche du jour : étapes, sous-titre, étapes hautes (`caution`, texte ou libellé long). */
export type DayPhaseSize = { steps: number; subtitle: boolean; tallRows: number };

/**
 * Colonnes de la grille d'une fiche du jour : la première de 3, 4, 5 dont la hauteur estimée
 * tient sur la page. `seances` = phases de chaque séance ; `lines` = éléments d'une seule ligne
 * (activités, pauses) et lignes de la note du jour.
 */
export function pickColumns(seances: DayPhaseSize[][], lines: number): 3 | 4 | 5 {
  const fits = (cols: 3 | 4 | 5) => {
    const rowMm = BOX_MM[cols] + ROW_EXTRA_MM;
    const phaseMm = (ph: DayPhaseSize) =>
      PHASE_HEAD_MM +
      (ph.subtitle ? SUBTITLE_MM : 0) +
      Math.ceil(ph.steps / cols) * rowMm +
      Math.min(ph.tallRows, Math.ceil(ph.steps / cols)) * TALL_ROW_MM;
    const total =
      lines * LINE_MM +
      seances.reduce(
        (h, phases) => h + SEANCE_HEAD_MM + phases.reduce((k, ph) => k + phaseMm(ph), 0),
        0,
      );
    return total <= DAY_PAGE_MM;
  };
  return ([3, 4] as const).find(fits) ?? 5;
}
