import type { Bundle } from "./bundle.ts";
import type { JournalEntry } from "./journal.ts";
import { ACTIVITY_LABEL } from "./kit.ts";
import { ACTIVITIES, type Activity, type SeanceType } from "./schema.ts";

export type Choice =
  | {
      kind: "seance";
      slug: string;
      title: string;
      type?: SeanceType;
      minutes?: number;
      favorite: boolean;
    }
  | { kind: "activity"; label: string; activity?: Activity; lastMinutes?: number };

const RECENT_MAX = 5;

type ActivityLog = Extract<JournalEntry, { kind: "activity" }>;

const activityLogs = (entries: JournalEntry[]): ActivityLog[] =>
  entries.filter((e): e is ActivityLog => e.kind === "activity");

/** Plus récent d'abord ; à date égale, la dernière écrite l'emporte. */
const newestFirst = <T extends { date: string }>(items: T[]): T[] =>
  items
    .map((item, i) => ({ item, i }))
    .sort((a, b) => b.item.date.localeCompare(a.item.date) || b.i - a.i)
    .map(({ item }) => item);

/** `durationMin` de la dernière activité de ce libellé. */
export function lastDuration(entries: JournalEntry[], label: string): number | undefined {
  return newestFirst(activityLogs(entries).filter((e) => e.label === label))[0]?.durationMin;
}

/** Activité de la liste dont c'est le libellé (« Vélo » tapé à la main garde son icône). */
export function activityFromLabel(label: string): Activity | undefined {
  return ACTIVITIES.find((x) => ACTIVITY_LABEL[x] === label);
}

const choiceKey = (c: Choice): string => (c.kind === "seance" ? `s:${c.slug}` : `a:${c.label}`);

/** Une seule liste, sans doublon : versions courtes, puis favoris et récents, puis le reste. */
export function flatChoices(l: { shorter: Choice[]; recent: Choice[]; all: Choice[] }): Choice[] {
  const seen = new Set<string>();
  return [...l.shorter, ...l.recent, ...l.all].filter((c) => {
    const key = choiceKey(c);
    return !seen.has(key) && !!seen.add(key);
  });
}

export function otherChoices(a: {
  bundle: Bundle;
  entries: JournalEntry[];
  favorites: string[];
  planned?: string;
  onlyFavorites: boolean;
}): { shorter: Choice[]; recent: Choice[]; all: Choice[] } {
  const { bundle, entries, favorites, planned, onlyFavorites } = a;

  const seanceChoice = (s: Bundle["seances"][number]): Choice => ({
    kind: "seance",
    slug: s.slug,
    title: s.title,
    type: s.type,
    minutes: s.minutes,
    favorite: favorites.includes(s.slug),
  });
  // Une passe : dernière durée de chaque libellé (plutôt qu'un `lastDuration` par choix).
  const lastByLabel = new Map<string, number | undefined>();
  for (const e of newestFirst(activityLogs(entries)))
    if (!lastByLabel.has(e.label)) lastByLabel.set(e.label, e.durationMin);
  const activityChoice = (label: string, activity?: Activity): Choice => {
    const lastMinutes = lastByLabel.get(label);
    return {
      kind: "activity",
      label,
      ...(activity && { activity }),
      ...(lastMinutes !== undefined && { lastMinutes }),
    };
  };
  const keep = (c: Choice): boolean => !onlyFavorites || (c.kind === "seance" && c.favorite);
  const isShorter = (s: Bundle["seances"][number]): boolean =>
    planned !== undefined && s.variantOf === planned;
  // Une version courte est déjà en tête, sous « Plus court » : pas deux fois à l'écran.
  const offered = (s: Bundle["seances"][number]): boolean =>
    !s.quick && !s.depart && s.slug !== planned && !isShorter(s);
  const bySlug = new Map(bundle.seances.map((s) => [s.slug, s]));

  const shorter = bundle.seances.filter(isShorter).map(seanceChoice).filter(keep);

  const favoriteSlugs = favorites.filter((slug) => {
    const s = bySlug.get(slug);
    return s !== undefined && offered(s);
  });
  const seen = new Set<string>(favoriteSlugs.map((slug) => `s:${slug}`));
  const recentLogs: Choice[] = [];
  for (const e of newestFirst(entries.filter((e) => e.kind !== "imprevu"))) {
    if (e.kind === "seance") {
      const s = bySlug.get(e.seance);
      if (!s || !offered(s) || seen.has(`s:${s.slug}`)) continue;
      seen.add(`s:${s.slug}`);
      recentLogs.push(seanceChoice(s));
    } else if (e.kind === "activity") {
      if (seen.has(`a:${e.label}`)) continue;
      seen.add(`a:${e.label}`);
      recentLogs.push(activityChoice(e.label, e.activity ?? activityFromLabel(e.label)));
    }
  }
  const recent = [...favoriteSlugs.map((slug) => seanceChoice(bySlug.get(slug)!)), ...recentLogs]
    .filter(keep)
    .slice(0, RECENT_MAX);

  const freeLabels = [...new Set(activityLogs(entries).map((e) => e.label))].filter(
    (l) => activityFromLabel(l) === undefined,
  );
  const title = (c: Choice): string => (c.kind === "seance" ? c.title : c.label);
  const all = [
    ...bundle.seances.filter(offered).map(seanceChoice),
    ...ACTIVITIES.map((x) => activityChoice(ACTIVITY_LABEL[x], x)),
    ...freeLabels.map((l) => activityChoice(l)),
  ]
    .filter(keep)
    .sort((x, y) => title(x).localeCompare(title(y), "fr"));

  return { shorter, recent, all };
}
