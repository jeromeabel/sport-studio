import { z } from "zod";
import type { EndroitNote, Fiche } from "./fiche.ts";
import { type EndroitEntry, isLive, type JournalEntry, type Pain } from "./journal.ts";
import { Intensity, painBand, type PainBand, intensityText } from "./pain.ts";
import { isoDate } from "./conseil.ts";
import { TREND_TEXT, type Trend } from "./trend.ts";

/** Une note d'un endroit, de la fiche (`index`, s'y corrige) ou du téléphone (se corrige là-bas). */
export type SpotNote = {
  key: string;
  index: number | null;
  du: string;
  au: string;
  texte?: string;
  tendance?: Trend;
  intensite?: Intensity;
};

/** Toutes les notes d'un endroit, la plus récente en premier. */
export function spotNotes(
  endroit: { id: string; notes: readonly EndroitNote[] },
  entries: readonly JournalEntry[],
): SpotNote[] {
  const own = endroit.notes.map((n, index): SpotNote => ({
    ...n,
    key: `fiche-${index}`,
    index,
    au: n.au ?? n.du,
  }));
  const phone = entries.flatMap((e): SpotNote[] =>
    e.kind === "endroit" && e.endroit === endroit.id && isLive(e)
      ? [
          {
            key: e.id,
            index: null,
            du: e.date,
            au: e.date,
            ...(e.text && { texte: e.text }),
            ...(e.trend && { tendance: e.trend }),
            ...(e.intensity !== undefined && { intensite: e.intensity }),
          },
        ]
      : [],
  );
  // Un volet ouvert peut avoir vidé la date : la note reste en tête en attendant.
  const at = (n: SpotNote) => n.du || "9999";
  return [...own.reverse(), ...phone].sort((a, b) => at(b).localeCompare(at(a)));
}

/** « Mieux · Modérée, 4 sur 10 » ; vide si rien n'est dit. */
export const noteState = (n: Pick<SpotNote, "tendance" | "intensite">): string =>
  [
    n.tendance && TREND_TEXT[n.tendance],
    n.intensite !== undefined ? intensityText(n.intensite) : undefined,
  ]
    .filter(Boolean)
    .join(" · ");

const DAY = 86_400_000;
const time = (iso: string): number => Date.parse(`${iso}T00:00:00Z`);
export const addDays = (iso: string, n: number): string =>
  new Date(time(iso) + n * DAY).toISOString().slice(0, 10);
const monday = (iso: string): string => addDays(iso, -((new Date(time(iso)).getUTCDay() + 6) % 7));

export type SpotWeek = {
  du: string;
  au: string;
  notes: number;
  /** La plus forte intensité de la semaine ; `null` : rien de dit. */
  band: PainBand | null;
  /** Seulement si la plus forte a été notée en chiffre. */
  digit: number | null;
};
export const WEEKS = 53;

export const inWeek = (n: SpotNote, w: Pick<SpotWeek, "du" | "au">): boolean =>
  !!n.du && n.du <= w.au && n.au >= w.du;

/** Les 53 dernières semaines, celle d'aujourd'hui à la fin. */
export function spotWeeks(notes: readonly SpotNote[], today: string): SpotWeek[] {
  const first = addDays(monday(today), -7 * (WEEKS - 1));
  return Array.from({ length: WEEKS }, (_, i) => {
    const du = addDays(first, i * 7);
    const week = { du, au: addDays(du, 6) };
    const here = notes.filter((n) => inWeek(n, week));
    const said = here.flatMap((n) => (n.intensite === undefined ? [] : [n.intensite]));
    const band = said.length ? (Math.max(...said.map(painBand)) as PainBand) : null;
    const digits = said.filter((x) => typeof x === "number" && painBand(x) === band) as number[];
    return { ...week, notes: here.length, band, digit: digits.length ? Math.max(...digits) : null };
  });
}

/** Où commence chaque mois sous les semaines : rang de la case qui contient le 1er. Pas sous la
 * dernière case : le nom sortirait du cadre. */
export function monthMarks(weeks: readonly SpotWeek[]): { at: number; month: string }[] {
  return weeks.flatMap((w, at) => {
    const month = w.au.slice(0, 7);
    return `${month}-01` >= w.du && at < weeks.length - 1 ? [{ at, month }] : [];
  });
}

/** Même texte, pour une entrée du journal. */
export const entryState = (e: Pick<EndroitEntry, "trend" | "intensity">): string =>
  noteState({ tendance: e.trend, intensite: e.intensity });

const LastIntensity = z.strictObject({ intensite: Intensity, date: isoDate });
/** Tout ce que le téléphone sait d'un endroit : jamais les mots des notes, ni un avis. */
export const BundleEndroit = z.strictObject({
  id: z.string(),
  titre: z.string(),
  last: LastIntensity.optional(),
});
export type BundleEndroit = z.infer<typeof BundleEndroit>;

const lastOf = (notes: readonly SpotNote[]): BundleEndroit["last"] => {
  const n = notes.find((x) => x.intensite !== undefined && x.au);
  return n && { intensite: n.intensite!, date: n.au };
};

export const bundleEndroits = (fiche: Pick<Fiche, "endroits">): BundleEndroit[] =>
  fiche.endroits
    .filter((e) => e.titre.trim() !== "")
    .map((e) => {
      const last = lastOf(spotNotes(e, []));
      return { id: e.id, titre: e.titre, ...(last && { last }) };
    });

/** Ce qui est dit d'un endroit un jour donné. */
export type SpotSaid = { text: string; trend?: Trend; intensity?: Pain };
/** Un endroit proposé au téléphone : ce qui est déjà noté ce jour-là, et la dernière intensité d'avant. */
export type PhoneSpot = BundleEndroit & { said: SpotSaid };

const entryId = (date: string, endroit: string): string => `endroit-${date}-${endroit}`;

export function phoneSpots(
  endroits: readonly BundleEndroit[],
  entries: readonly JournalEntry[],
  date: string,
): PhoneSpot[] {
  return endroits.map(({ id, titre, last }) => {
    const before = lastOf(spotNotes({ id, notes: [] }, entries).filter((n) => n.du < date));
    const known = last && last.date < date ? last : undefined;
    const latest = before && (!known || before.date >= known.date) ? before : known;
    const e = entries.find((x) => x.id === entryId(date, id) && isLive(x));
    const said: SpotSaid =
      e?.kind === "endroit"
        ? {
            text: e.text ?? "",
            ...(e.trend && { trend: e.trend }),
            ...(e.intensity !== undefined && { intensity: e.intensity }),
          }
        : { text: "" };
    return { id, titre, ...(latest && { last: latest }), said };
  });
}

/** Une entrée par endroit et par jour ; plus rien de dit = effacement. */
export function endroitEntry(a: {
  date: string;
  endroit: Pick<BundleEndroit, "id" | "titre">;
  said: SpotSaid;
  now: string;
}): EndroitEntry {
  const text = a.said.text.trim();
  const { trend, intensity } = a.said;
  return {
    kind: "endroit",
    id: entryId(a.date, a.endroit.id),
    date: a.date,
    endroit: a.endroit.id,
    label: a.endroit.titre,
    ...(text && { text }),
    ...(trend && { trend }),
    ...(intensity !== undefined && { intensity }),
    updatedAt: a.now,
    ...(!text && !trend && intensity === undefined && { removed: true as const }),
  };
}
