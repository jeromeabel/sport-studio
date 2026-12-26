import type { Family, Fiche, Moment, MomentKind } from "./fiche.ts";

/** Historique de la page Profil : filtres, frise par mois, textes à copier. */
type History = Fiche["historique"];

export const FAMILY_NAME: Record<Family, string> = {
  activite: "Activités",
  gene: "Gênes",
  soin: "Rendez-vous et examens",
};
export const familyOf = (kind: MomentKind): Family =>
  kind === "gene" ? "gene" : kind.startsWith("soin") ? "soin" : "activite";

/** `ligne` : une seule ligne de gêne ; `periode` : le trimestre touché, il l'emporte sur l'année. */
export type HistoryFilter = {
  familles: readonly Family[];
  ligne: string | null;
  annee: number | null;
  periode: Period | null;
};
export type Period = { du: string; au: string };
export const NO_FILTER: HistoryFilter = {
  familles: ["activite", "gene", "soin"],
  ligne: null,
  annee: null,
  periode: null,
};

const yearOf = (month: string) => Number(month.slice(0, 4));
const pad = (n: number) => String(n).padStart(2, "0");
const wholeYear = (y: number): Period => ({ du: `${y}-01`, au: `${y}-12` });

export function historyYears(h: History): number[] {
  if (h.moments.length === 0) return [];
  const first = Math.min(...h.moments.map((m) => yearOf(m.du)));
  const last = Math.max(...h.moments.map((m) => yearOf(m.au)));
  return Array.from({ length: last - first + 1 }, (_, i) => first + i);
}

const inside = (m: Moment, p: Period) => m.du <= p.au && m.au >= p.du;

/** Moments affichés, le plus récent en premier, avec leur rang dans la note. */
export function shownMoments(
  h: History,
  f: HistoryFilter,
): { moment: Moment; index: number; famille: Family }[] {
  const p = f.periode ?? (f.annee === null ? null : wholeYear(f.annee));
  return h.moments
    .map((moment, index) => ({ moment, index, famille: familyOf(moment.sorte) }))
    .filter(({ moment, famille }) => {
      if (!f.familles.includes(famille)) return false;
      if (famille === "gene" && f.ligne !== null && !moment.lignes.includes(f.ligne)) return false;
      return !p || inside(moment, p);
    })
    .sort((a, b) => b.moment.du.localeCompare(a.moment.du));
}

/**
 * Colonnes de la frise : un mois chacune ; la première année, aux dates peu précises, tient en une
 * seule colonne dès qu'il y en a d'autres.
 */
export type Column = { key: string; year: number; period: Period };
export type Quarter = Period & { name: string; short: string; from: number; span: number };
const QUARTERS = [
  ["Janvier à mars", "janv."],
  ["Avril à juin", "avr."],
  ["Juillet à septembre", "juil."],
  ["Octobre à décembre", "oct."],
] as const;

export function frieze(h: History, f: HistoryFilter) {
  const all = historyYears(h);
  const coarse = all.length > 1 ? all[0]! : null;
  const years = f.annee === null ? all : [f.annee];
  const columns: Column[] = years.flatMap((year) =>
    year === coarse
      ? [{ key: String(year), year, period: wholeYear(year) }]
      : Array.from({ length: 12 }, (_, i) => {
          const m = `${year}-${pad(i + 1)}`;
          return { key: m, year, period: { du: m, au: m } };
        }),
  );
  const quarters: Quarter[] = years.flatMap((year) => {
    const from = columns.findIndex((c) => c.year === year);
    if (year === coarse)
      return [{ ...wholeYear(year), name: String(year), short: "l'année", from, span: 1 }];
    return QUARTERS.map(([name, short], q) => ({
      du: `${year}-${pad(q * 3 + 1)}`,
      au: `${year}-${pad(q * 3 + 3)}`,
      name: `${name} ${year}`,
      short,
      from: from + q * 3,
      span: 3,
    }));
  });
  const rows = h.lignes
    // Une ligne que rien ne remplit ne se montre pas.
    .filter((l) => h.moments.some((m) => m.lignes.includes(l.id)))
    .filter(
      (l) =>
        f.familles.includes(l.famille) &&
        (l.famille !== "gene" || f.ligne === null || l.id === f.ligne),
    )
    .map((line) => {
      const mine = h.moments.filter((m) => m.lignes.includes(line.id));
      const cells = columns.flatMap((c, at) => {
        const here = mine.filter((m) => m.sorte !== "soin-sans-mois" && inside(m, c.period));
        if (here.length === 0) return [];
        const count = here.reduce((n, m) => n + (m.nombre ?? 1), 0);
        return [{ at, span: 1, kind: here[0]!.sorte, count }];
      });
      // Mois inconnu : un seul signe, posé sur toute la durée possible.
      const loose = mine
        .filter((m) => m.sorte === "soin-sans-mois")
        .flatMap((m) => {
          const at = columns.findIndex((c) => inside(m, c.period));
          const span = columns.filter((c) => inside(m, c.period)).length;
          return at < 0 ? [] : [{ at, span, kind: m.sorte, count: 1 }];
        });
      return { line, cells: [...cells, ...loose] };
    });
  return { years, coarse, columns, quarters, rows };
}

export function periodName(h: History, f: HistoryFilter): string {
  const years = historyYears(h);
  if (f.periode) {
    const p = f.periode;
    const q = frieze(h, { ...f, annee: null }).quarters.find((x) => x.du === p.du && x.au === p.au);
    return q?.name ?? "";
  }
  if (f.annee !== null) return String(f.annee);
  return years.length > 1 ? `${years[0]} à ${years.at(-1)}` : String(years[0] ?? "");
}

const NUANCE: Partial<Record<MomentKind, string>> = {
  partie: "en partie, ou pas sûr",
  suspendu: "fait puis arrêté",
};
export type HistoryText = {
  title: string;
  what: string;
  blocks: { name: string; items: string[] }[];
};
/** Ce qui est copié ou exporté : exactement ce qui est affiché. */
export function historyText(h: History, f: HistoryFilter): HistoryText {
  const shown = shownMoments(h, f);
  const families = (["activite", "gene", "soin"] as const).filter((k) => f.familles.includes(k));
  const line = h.lignes.find((l) => l.id === f.ligne);
  return {
    title: `Historique : ${periodName(h, f).toLowerCase()}`,
    what: families
      .map((k) => (k === "gene" && line ? `${FAMILY_NAME.gene} (${line.nom})` : FAMILY_NAME[k]))
      .join(", "),
    blocks: families.map((k) => ({
      name: FAMILY_NAME[k],
      items: shown
        .filter((x) => x.famille === k)
        .map(({ moment: m }) => {
          const nuance = NUANCE[m.sorte];
          return `${m.quand} ${yearOf(m.du)} : ${m.texte}${nuance ? ` (${nuance})` : ""}`;
        }),
    })),
  };
}
export const plainHistory = (t: HistoryText): string =>
  [
    `${t.title}\n${t.what}`,
    ...t.blocks.map((b) =>
      [b.name, ...(b.items.length ? b.items.map((i) => `- ${i}`) : ["Rien de noté."])].join("\n"),
    ),
  ].join("\n\n");
