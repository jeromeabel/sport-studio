import type { Bundle } from "./bundle.ts";
import { DAY_NAMES } from "./home.ts";
import { buildImprevuEntry, moveTargets } from "./imprevu.ts";
import type { ActivityEntry, ImprevuEntry, JournalEntry, Pain, SeanceEntry } from "./journal.ts";
import type { Activity } from "./schema.ts";
import { dayOf } from "./week.ts";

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

/** Premier jour libre où décaler la séance, avec les textes de la suggestion ; sinon `null`. */
export function moveSuggestion(a: {
  bundle: Bundle;
  date: string;
  today: string;
  seance: string;
  entries: JournalEntry[];
}): { to: string; text: string; action: string } | null {
  const to = moveTargets(a)[0];
  if (to === undefined) return null;
  const name = DAY_NAMES[dayOf(to)];
  return { to, text: `${name} est libre`, action: `La mettre ${name.toLowerCase()}` };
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
    ...(a.note !== undefined && a.note !== "" && { note: a.note }),
    ...(a.replaces !== undefined && { replaces: a.replaces }),
    updatedAt: a.now,
  };
}

type NoteInput = { note: string; pain?: Pain; durationMin?: number };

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
  return n.note.trim() === "" ? next : { ...next, note: n.note };
}

/** Pauses du jour : entrées de séance de ce slug, tout statut. */
export function pauseCount(entries: JournalEntry[], date: string, slug: string): number {
  return entries.filter((e) => e.kind === "seance" && e.date === date && e.seance === slug).length;
}

export const pauseDots = (count: number): string =>
  count >= 3
    ? String(count)
    : Array.from({ length: 2 }, (_, i) => (i < count ? "●" : "○")).join(" ");
