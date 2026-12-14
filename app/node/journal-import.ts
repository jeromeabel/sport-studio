import { mkdir, readdir, readFile } from "node:fs/promises";
import { basename, join } from "node:path";
import { JournalExport, liveEntries, type JournalEntry } from "../domain/journal.ts";
import { entryToNote, mergeJournal, noteFileName, noteToEntry } from "../domain/journal-note.ts";
import { writeFileAtomic } from "./write.ts";

export type ImportResult = { added: number; updated: number; same: number; conflicts: string[] };

export const JOURNAL_DIR = "data/journal";

/** Parse et valide un export du téléphone ; lève avec un message clair sinon. */
export function parseJournalExport(text: string): JournalExport {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error("export de journal : JSON invalide");
  }
  const r = JournalExport.safeParse(data);
  if (!r.success) {
    const first = r.error.issues[0];
    throw new Error(
      `export de journal invalide (${first?.path.join(".") || "racine"} : ${first?.message})`,
    );
  }
  return r.data;
}

/** Notes de `dir` (nom + entrée), triées par nom ; lève sur une note illisible. */
export async function loadNotes(dir: string): Promise<{ name: string; entry: JournalEntry }[]> {
  const names = await readdir(dir).catch((e: NodeJS.ErrnoException) => {
    if (e.code === "ENOENT") return [];
    throw e;
  });
  const notes: { name: string; entry: JournalEntry }[] = [];
  for (const name of names.filter((n) => n.endsWith(".md")).sort()) {
    try {
      notes.push({ name, entry: noteToEntry(await readFile(join(dir, name), "utf8")) });
    } catch {
      throw new Error(`${JOURNAL_DIR}/${name} illisible : corriger la note avant d'importer`);
    }
  }
  return notes;
}

/** Entrées de journal des notes de `dir`, triées par nom ; lève sur une note illisible. */
export async function loadEntries(dir: string): Promise<JournalEntry[]> {
  return liveEntries((await loadNotes(dir)).map((n) => n.entry));
}

/** `x.md`, sinon `x-2.md`, `x-3.md`… : deux id assainis pareil ne s'écrasent pas. */
function freeName(name: string, taken: Set<string>): string {
  const stem = name.slice(0, -3);
  let candidate = name;
  for (let i = 2; taken.has(candidate); i++) candidate = `${stem}-${i}.md`;
  return candidate;
}

/** Fusionne un export dans `data/journal/` (une note par entrée ; la plus récente remplace l'ancienne). */
export async function importJournal(root: string, exportText: string): Promise<ImportResult> {
  const incoming = parseJournalExport(exportText);
  const dir = join(root, JOURNAL_DIR);
  const notes = await loadNotes(dir);
  const merge = mergeJournal(
    notes.map((n) => n.entry),
    incoming.entries,
  );
  for (const e of merge.updated) {
    const name = notes.find((n) => n.entry.id === e.id)?.name;
    if (name === undefined) continue;
    await writeFileAtomic(join(dir, name), new TextEncoder().encode(entryToNote(e)));
  }
  if (merge.added.length > 0) await mkdir(dir, { recursive: true });
  const taken = new Set(await readdir(dir).catch(() => []));
  for (const e of merge.added) {
    const name = freeName(noteFileName(e), taken);
    if (basename(name) !== name) throw new Error(`nom de note refusé : ${name}`);
    taken.add(name);
    await writeFileAtomic(join(dir, name), new TextEncoder().encode(entryToNote(e)));
  }
  return {
    added: merge.added.length,
    updated: merge.updated.length,
    same: merge.same,
    conflicts: merge.conflicts,
  };
}

export const importSummary = (r: ImportResult): string =>
  `${r.added} nouvelle(s), ${r.updated} mise(s) à jour, ${r.same} déjà là` +
  (r.conflicts.length
    ? `, ${r.conflicts.length} en conflit gardée(s) telles quelles (${r.conflicts.join(", ")})`
    : "");
