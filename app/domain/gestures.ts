import type { Bundle } from "./bundle.ts";
import { buildImprevuEntry, moveTargets } from "./imprevu.ts";
import type {
  ActivityEntry,
  ImprevuEntry,
  JournalEntry,
  NoteEntry,
  Pain,
  SeanceEntry,
} from "./journal.ts";
import type { Activity } from "./schema.ts";

type Ctx = { date: string; seance: string; programme?: string; week?: number; now?: string };
const ctx = (a: Ctx) => ({
  date: a.date,
  seance: a.seance,
  ...(a.programme !== undefined && { programme: a.programme }),
  ...(a.week !== undefined && { week: a.week }),
  ...(a.now !== undefined && { now: a.now }),
});

/** « Laisser tomber » en un tap : imprévu sans raison. */
export function dropEntry(a: Ctx): ImprevuEntry {
  return buildImprevuEntry({ ...ctx(a), option: { choice: "dropped", label: "Laisser tomber" } });
}

/** Premier jour libre où reporter la séance ; aucun → `undefined`. */
export function firstFreeDay(a: {
  bundle: Bundle;
  date: string;
  today: string;
  seance: string;
  entries: JournalEntry[];
}): string | undefined {
  return moveTargets(a)[0];
}

/** Lendemain de `today` s'il peut recevoir la séance, même déjà occupé (même semaine, 48 h jambes). */
export function tomorrowTarget(a: {
  bundle: Bundle;
  date: string;
  today: string;
  seance: string;
  entries: JournalEntry[];
}): string | undefined {
  const d = new Date(`${a.today}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  const tomorrow = d.toISOString().slice(0, 10);
  return moveTargets({ ...a, busy: true }).includes(tomorrow) ? tomorrow : undefined;
}

export function moveEntry(a: Ctx & { to: string }): ImprevuEntry {
  return buildImprevuEntry({
    ...ctx(a),
    option: { choice: "moved", to: a.to, label: "Décaler" },
  });
}

export function planReplacementEntry(a: Ctx & { replacement: string }): ImprevuEntry {
  return buildImprevuEntry({
    ...ctx(a),
    option: { choice: "replaced", replacement: a.replacement, label: "Remplacer" },
  });
}

/** « Fait » en un tap : séance déclarée, sans détail. */
export function declaredSeanceEntry(a: {
  date: string;
  seance: string;
  now: string;
  replaces?: string;
  id?: string;
}): SeanceEntry {
  return {
    kind: "seance",
    id: a.id ?? crypto.randomUUID(),
    date: a.date,
    startedAt: a.now,
    seance: a.seance,
    ...(a.replaces !== undefined && { replaces: a.replaces }),
    durationSec: 0,
    note: "",
    steps: [],
    status: "declared",
    updatedAt: a.now,
  };
}

export function activityEntry(a: {
  date: string;
  label: string;
  activity?: Activity;
  durationMin?: number;
  distanceKm?: number;
  parcours?: string;
  note?: string;
  replaces?: string;
  now: string;
  id?: string;
}): ActivityEntry {
  return {
    kind: "activity",
    id: a.id ?? crypto.randomUUID(),
    date: a.date,
    ...(a.activity !== undefined && { activity: a.activity }),
    label: a.label,
    ...(a.durationMin !== undefined && { durationMin: a.durationMin }),
    ...(a.distanceKm !== undefined && { distanceKm: a.distanceKm }),
    ...(a.parcours !== undefined && { parcours: a.parcours }),
    ...(a.note !== undefined && a.note !== "" && { note: a.note }),
    ...(a.replaces !== undefined && { replaces: a.replaces }),
    updatedAt: a.now,
  };
}

/** Ce que note la feuille d'une activité ; `distanceKm: null` = plus de distance. */
export type Effort = { durationMin?: number; distanceKm?: number | null; parcours?: string };
type NoteInput = { note: string; pain?: Pain } & Effort;

/** Ajoute note après coup (douleur : séance seulement ; durée : activité seulement) ; ne mute pas. */
export function withNote(e: SeanceEntry, n: NoteInput, now: string): SeanceEntry;
export function withNote(e: ActivityEntry, n: NoteInput, now: string): ActivityEntry;
export function withNote(
  e: SeanceEntry | ActivityEntry,
  n: NoteInput,
  now: string,
): SeanceEntry | ActivityEntry {
  if (e.kind === "seance") {
    const next: SeanceEntry = { ...e, note: n.note, updatedAt: now };
    delete next.pain;
    return n.pain === undefined ? next : { ...next, pain: n.pain };
  }
  const next: ActivityEntry = {
    ...e,
    ...(n.durationMin !== undefined && { durationMin: n.durationMin }),
    updatedAt: now,
  };
  delete next.note;
  if (n.distanceKm !== undefined) {
    delete next.distanceKm;
    delete next.parcours;
    if (n.distanceKm !== null) {
      next.distanceKm = n.distanceKm;
      if (n.parcours !== undefined) next.parcours = n.parcours;
    }
  }
  return n.note.trim() === "" ? next : { ...next, note: n.note };
}

/** Note posée sur un imprévu (séance laissée ou décalée) ; vide → retirée ; ne mute pas. */
export function withImprevuNote(e: ImprevuEntry, note: string, now: string): ImprevuEntry {
  const next: ImprevuEntry = { ...e, updatedAt: now };
  delete next.note;
  return note.trim() === "" ? next : { ...next, note: note.trim() };
}

/** Pauses du jour : entrées de séance de ce slug, tout statut. */
export function pauseCount(entries: JournalEntry[], date: string, slug: string): number {
  return entries.filter((e) => e.kind === "seance" && e.date === date && e.seance === slug).length;
}

/** Une note du jour par date : réécrire le même `id` fait revivre une note effacée. */
export const dayNoteId = (date: string): string => `note-${date}`;

/** Note du jour ; texte vide = effacement. */
export function dayNoteEntry(a: { date: string; text: string; now: string }): NoteEntry {
  const text = a.text.trim();
  return {
    kind: "note",
    id: dayNoteId(a.date),
    date: a.date,
    text,
    updatedAt: a.now,
    ...(text === "" && { removed: true as const }),
  };
}

/** Même entrée, effacée : la fusion propage l'effacement. */
export function markRemoved<T extends JournalEntry>(entry: T, now: string): T {
  return { ...entry, removed: true, updatedAt: now };
}

export type NoteTarget =
  | { kind: "entry"; entry: SeanceEntry | ActivityEntry }
  | { kind: "imprevu"; entry: ImprevuEntry }
  | { kind: "day"; date: string };

/** Où va la note du carnet : ce qui a été fait, un imprévu déjà annoté, sinon le jour. */
export function noteTarget(a: {
  date: string;
  entry?: SeanceEntry | ActivityEntry;
  imprevu?: ImprevuEntry;
}): NoteTarget {
  if (a.entry) return { kind: "entry", entry: a.entry };
  if (a.imprevu?.note) return { kind: "imprevu", entry: a.imprevu };
  return { kind: "day", date: a.date };
}

export function dayNoteOf(entries: readonly JournalEntry[], date: string): NoteEntry | undefined {
  const id = dayNoteId(date);
  const e = entries.find((x) => x.kind === "note" && x.id === id && !x.removed);
  return e?.kind === "note" ? e : undefined;
}

/**
 * « Pas fait » : défait un « Fait » déclaré (séance déclarée ou activité), même s'il porte une
 * durée ou une note. Ce qui a été écrit n'est pas perdu : la note passe à la note du jour (`keep`).
 * Une séance faite au lecteur, ou arrêtée, ne se défait pas → `undefined`.
 */
export function undeclare(
  e: SeanceEntry | ActivityEntry,
  entries: readonly JournalEntry[],
  now: string,
): { remove: string; keep?: NoteEntry } | undefined {
  if (e.kind === "seance" && e.status !== "declared") return undefined;
  const written = [
    e.note?.trim(),
    e.kind === "seance" && e.pain !== undefined ? `Douleur ${e.pain}/10` : undefined,
  ].filter((t) => t !== undefined && t !== "");
  if (written.length === 0) return { remove: e.id };
  const text = [dayNoteOf(entries, e.date)?.text, ...written].filter(Boolean).join("\n");
  return { remove: e.id, keep: dayNoteEntry({ date: e.date, text, now }) };
}
