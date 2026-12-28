import type { Bundle } from "./bundle.ts";
import { entryState } from "./endroit-notes.ts";
import { targetTitle } from "./kit.ts";
import { isLive, type JournalEntry } from "./journal.ts";

export interface NoteRow {
  entryId: string;
  /** Id de l'étape, pour une note d'exercice. */
  step?: string;
  date: string;
  subject: string;
  text: string;
  updatedAt?: string;
}

/** Les notes d'un jour, regroupées en une carte. */
export interface NoteDay {
  date: string;
  rows: NoteRow[];
}

/** Un groupe par jour, dans l'ordre reçu (`allNotes` : le plus récent d'abord). */
export function noteDays(rows: readonly NoteRow[]): NoteDay[] {
  const days = new Map<string, NoteRow[]>();
  for (const r of rows) days.set(r.date, [...(days.get(r.date) ?? []), r]);
  return [...days].map(([date, list]) => ({ date, rows: list }));
}

/** Le sujet n'est dit que s'il apprend quelque chose : pas sur la note du jour. */
export const DAY_NOTE_SUBJECT = "Note du jour";

/** Aperçu d'une note sur une carte repliée : « Pompe : arrêté à 8 ». */
export const notePreview = (r: NoteRow): string =>
  r.subject === DAY_NOTE_SUBJECT ? r.text : `${r.subject} : ${r.text}`;

/** Toutes les notes non vides du journal, de la plus récente à la plus ancienne. */
export function allNotes(bundle: Bundle | null, entries: readonly JournalEntry[]): NoteRow[] {
  const seanceTitle = (slug: string) => targetTitle(bundle, slug);
  const exoName = (slug: string | undefined, label: string) =>
    (slug && bundle?.exos.find((x) => x.slug === slug)?.name) || label;

  const rows: NoteRow[] = [];
  const add = (e: JournalEntry, subject: string, text: string | undefined, step?: string): void => {
    const t = text?.trim();
    if (!t) return;
    rows.push({
      entryId: e.id,
      ...(step !== undefined && { step }),
      date: e.date,
      subject,
      text: t,
      ...("updatedAt" in e && e.updatedAt !== undefined && { updatedAt: e.updatedAt }),
    });
  };

  for (const e of entries.filter(isLive)) {
    switch (e.kind) {
      case "note":
        add(e, DAY_NOTE_SUBJECT, e.text);
        break;
      case "seance":
        add(e, seanceTitle(e.seance), e.note);
        for (const s of e.steps) add(e, exoName(s.slug, s.label), s.note, s.id);
        break;
      case "activity":
        add(e, e.label, e.note);
        break;
      case "imprevu":
        add(e, seanceTitle(e.seance), e.note);
        break;
      case "releve":
        add(e, e.label, e.note);
        break;
      case "endroit":
        add(e, e.label, [entryState(e), e.text].filter(Boolean).join(" · "));
        break;
    }
  }
  return rows.sort(
    (a, b) =>
      b.date.localeCompare(a.date) ||
      (b.updatedAt ?? "").localeCompare(a.updatedAt ?? "") ||
      a.entryId.localeCompare(b.entryId),
  );
}
