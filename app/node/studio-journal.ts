import { join } from "node:path";
import { JournalEntry, liveEntries } from "../domain/journal.ts";
import { localDate } from "./compile-disk.ts";
import { importJournal, JOURNAL_DIR, loadNotes } from "./journal-import.ts";
import { HttpError, json, type ApiResponse, type Json } from "./studio-write.ts";

const message = (e: unknown): string => (e instanceof Error ? e.message : String(e));

async function readNotes(root: string): Promise<JournalEntry[]> {
  try {
    return (await loadNotes(join(root, JOURNAL_DIR))).map((n) => n.entry);
  } catch (e) {
    throw new HttpError(422, message(e));
  }
}

/** Journal ramené du téléphone, entrées effacées exclues. */
export const getJournal = async (root: string): Promise<ApiResponse> =>
  json({ entries: liveEntries(await readNotes(root)) });

function isDate(text: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return false;
  const d = new Date(`${text}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(text);
}

/** Les seuls gestes du calendrier : « Je l'ai fait » et « Décaler ». Le reste vient du téléphone. */
const isGesture = (e: JournalEntry): boolean =>
  (e.kind === "seance" && e.status === "declared") ||
  e.kind === "activity" ||
  (e.kind === "imprevu" && e.choice === "moved");

/** Écrit un geste du calendrier dans `data/journal/` ; jamais par-dessus une séance suivie. */
export async function postJournal(root: string, input: Json, now: Date): Promise<ApiResponse> {
  const parsed = JournalEntry.safeParse(input.entry);
  if (!parsed.success) throw new HttpError(400, "entrée de journal invalide");
  const entry = parsed.data;
  if (!isGesture(entry)) throw new HttpError(422, "ce geste se note sur le téléphone");
  const dates = [entry.date, ...(entry.kind === "imprevu" && entry.to ? [entry.to] : [])];
  if (!dates.every(isDate)) throw new HttpError(400, "date invalide");
  if (entry.kind !== "imprevu" && entry.date > localDate(now))
    throw new HttpError(422, "ce jour n'est pas encore passé");
  const known = (await readNotes(root)).find((e) => e.id === entry.id);
  if (known && !(known.kind === entry.kind && (known.removed || isGesture(known))))
    throw new HttpError(409, "déjà noté autrement, recharger");
  const updatedAt = now.toISOString();
  const result = await importJournal(
    root,
    JSON.stringify({ format: 2, exportedAt: updatedAt, entries: [{ ...entry, updatedAt }] }),
  );
  if (result.added + result.updated === 0)
    throw new HttpError(409, "une version plus récente existe déjà, recharger");
  return getJournal(root);
}
