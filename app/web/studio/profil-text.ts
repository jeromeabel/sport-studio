import { longDate } from "./home";

/** Écriture des nombres, des dates et des espaces sur les pages Profil et Objectifs. */
export const num = (n: number): string => String(n).replace(".", ",");

/** Espaces insécables : guillemets, ponctuation double, unités. */
export const tidy = (text: string): string =>
  text
    .replace(/« /g, "«\u00a0")
    .replace(/ ([»:;?!›])/g, "\u00a0$1")
    .replace(/(\d) (kg|m|cm|mm|min|km)\b/g, "$1\u00a0$2");

const WEEKDAYS = ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"];
export const weekday = (iso: string): string => WEEKDAYS[new Date(`${iso}T12:00:00Z`).getUTCDay()]!;
/** L'année n'est dite que si ce n'est pas celle en cours. */
export const nearDate = (iso: string, today: string): string =>
  iso.slice(0, 4) === today.slice(0, 4) ? longDate(iso) : `${longDate(iso)} ${iso.slice(0, 4)}`;

/** Le jour d'une note, ou sa période. */
export const spotWhen = (n: { du: string; au: string }, today: string): string =>
  !n.du
    ? "Sans date"
    : n.au === n.du
      ? nearDate(n.du, today)
      : `${nearDate(n.du, today)} au ${nearDate(n.au, today)}`;
