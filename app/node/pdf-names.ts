/** Noms des PDF : date de génération en préfixe, semaine imprimée, un fichier par mois. */
export function pdfNames(o: { date: string; week: number | null; months: string[] }): {
  seances: string;
  months: Record<string, string>;
} {
  const day = o.date.replaceAll("-", "");
  return {
    seances: `${day}_seances${o.week === null ? "" : `-s${o.week}`}.pdf`,
    months: Object.fromEntries(o.months.map((m) => [m, `${day}_mois-${m}.pdf`])),
  };
}
