import type { Day } from "../domain/schema.ts";

const DAY_NAMES: Record<Day, string> = {
  lun: "lundi",
  mar: "mardi",
  mer: "mercredi",
  jeu: "jeudi",
  ven: "vendredi",
  sam: "samedi",
  dim: "dimanche",
};

/** Noms des PDF : date de génération en préfixe, semaine imprimée, un fichier par mois et un nom pour chaque jour. */
export function pdfNames(o: { date: string; week: number | null; months: string[] }): {
  seances: string;
  months: Record<string, string>;
  days: Record<Day, string>;
} {
  const day = o.date.replaceAll("-", "");
  return {
    seances: `${day}_seances${o.week === null ? "" : `-s${o.week}`}.pdf`,
    months: Object.fromEntries(o.months.map((m) => [m, `${day}_mois-${m}.pdf`])),
    days: Object.fromEntries(
      (Object.keys(DAY_NAMES) as Day[]).map((d) => [d, `${day}_${DAY_NAMES[d]}.pdf`]),
    ) as Record<Day, string>,
  };
}
