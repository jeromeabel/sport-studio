import { dayOf, mondayOf, weekDates } from "./week.ts";

export const DAY_NAMES = {
  lun: "Lundi",
  mar: "Mardi",
  mer: "Mercredi",
  jeu: "Jeudi",
  ven: "Vendredi",
  sam: "Samedi",
  dim: "Dimanche",
} as const;

/** `AAAA-MM-JJ` → `JJ/MM`. */
export const ddmm = (date: string): string => `${date.slice(8, 10)}/${date.slice(5, 7)}`;

/** « Aujourd'hui » ou « Mercredi 25 ». */
export function dayHeading(date: string, today: string): string {
  if (date === today) return "Aujourd'hui";
  return `${DAY_NAMES[dayOf(date)]} ${Number(date.slice(8, 10))}`;
}

const MONTHS = [
  ["janvier", "janv."],
  ["février", "févr."],
  ["mars", "mars"],
  ["avril", "avr."],
  ["mai", "mai"],
  ["juin", "juin"],
  ["juillet", "juil."],
  ["août", "août"],
  ["septembre", "sept."],
  ["octobre", "oct."],
  ["novembre", "nov."],
  ["décembre", "déc."],
] as const;

/** « 15 déc. » (numéro, mois abrégé). */
export function dayMonth(date: string): string {
  return `${Number(date.slice(8, 10))} ${MONTHS[Number(date.slice(5, 7)) - 1]?.[1] ?? ""}`;
}

/** Semaine de `date`, du lundi au dimanche : « 14 – 20 déc. », « 28 déc. – 3 janv. ». */
export function weekRange(date: string): string {
  const days = weekDates(date);
  const [first, last] = [days[0]!, days[6]!];
  const from =
    first.slice(0, 7) === last.slice(0, 7) ? Number(first.slice(8, 10)) : dayMonth(first);
  return `${from} – ${dayMonth(last)}`;
}

/** Semaine de `date` dite par rapport à aujourd'hui : « Cette semaine », « Dans 3 semaines ». */
export function weekRelation(date: string, today: string): string {
  const weeks = (dayNumber(mondayOf(date)) - dayNumber(mondayOf(today))) / 7;
  if (weeks === 0) return "Cette semaine";
  if (weeks === 1) return "Semaine prochaine";
  if (weeks === -1) return "Semaine dernière";
  return weeks > 0 ? `Dans ${weeks} semaines` : `Il y a ${-weeks} semaines`;
}

/** « Samedi 2 janvier ». */
export function fullDay(date: string): string {
  return `${DAY_NAMES[dayOf(date)]} ${Number(date.slice(8, 10))} ${MONTHS[Number(date.slice(5, 7)) - 1]?.[0] ?? ""}`;
}

/** « mar. 15 déc. » (jour abrégé, numéro, mois abrégé). */
export function shortDate(date: string): string {
  const day = DAY_NAMES[dayOf(date)].slice(0, 3).toLowerCase();
  const short = MONTHS[Number(date.slice(5, 7)) - 1]?.[1] ?? "";
  return `${day}. ${Number(date.slice(8, 10))} ${short}`;
}

/** Au-delà, la date ne tient plus sur une ligne au palier Headline à 360 px (mesuré : 268 px). */
const HEAD_DATE_MAX = 17;

/**
 * Date en titre de l'accueil et de la page d'un jour, toujours sur une ligne : « Lundi 7 décembre » ;
 * trop longue, le mois s'abrège (« Mercredi 30 sept. »).
 */
export function headDate(date: string): string {
  const day = `${DAY_NAMES[dayOf(date)]} ${Number(date.slice(8, 10))}`;
  const [full, short] = MONTHS[Number(date.slice(5, 7)) - 1] ?? ["", ""];
  const long = `${day} ${full}`;
  return long.length <= HEAD_DATE_MAX ? long : `${day} ${short}`;
}

/** Date locale d'un horodatage (ms). */
export function dateOfMs(ms: number): string {
  const d = new Date(ms);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** Millisecondes jusqu'au prochain minuit local. */
export function msToNextMidnight(ms: number): number {
  const d = new Date(ms);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1).getTime() - ms;
}

const dayNumber = (date: string): number => {
  const [y, m, d] = date.split("-").map(Number);
  return Math.round(Date.UTC(y!, m! - 1, d!) / 86_400_000);
};

/** `null` si commencée aujourd'hui ; « hier » ou la date sinon. */
export function startedLabel(startedDate: string, today: string): string | null {
  if (startedDate >= today) return null;
  return dayNumber(today) - dayNumber(startedDate) === 1
    ? "commencée hier"
    : `commencée le ${ddmm(startedDate)}`;
}

type SessionLike = { plan: readonly unknown[]; state: { finished: boolean; stepIndex: number } };

/** Séance terminée : `finish` reçu, ou fin du plan atteinte (écran de fin) sans `finish`. */
const isDone = (row: SessionLike): boolean =>
  row.state.finished || row.state.stepIndex >= row.plan.length;

/** Séance « en cours » : il y en a une et elle n'est pas finie (une séance finie va au journal). */
export const isSessionActive = (row: SessionLike | null | undefined): boolean =>
  !!row && !isDone(row);

/** Surtitre de la page d'un jour : « Hier », « Demain », sinon « Jour passé » / « Jour à venir ». */
export function dayRelation(date: string, today: string): string {
  const days = Math.round(
    (Date.parse(`${date}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 864e5,
  );
  if (days === 0) return "Aujourd'hui";
  if (days === -1) return "Hier";
  if (days === 1) return "Demain";
  return days < 0 ? "Jour passé" : "Jour à venir";
}
