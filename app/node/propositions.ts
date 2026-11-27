import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { noteToEntry } from "../domain/journal-note";
import { parsePropositionNote, type PropositionNote } from "../domain/proposition";
import { checkSavoirNote } from "../domain/savoir";
import type { Studio } from "../domain/studio";
import { JOURNAL_DIR } from "./journal-import";

export const PROPOSITIONS_DIR = "data/propositions";
export const SAVOIR_DIRS = ["data/savoir/sport", "data/savoir/medical"] as const;

export type JournalRef = { id: string; date: string; seance: string | null; label: string };

/** Noms des notes `.md` d'un dossier, triés ; dossier absent = vide. */
async function noteNames(dir: string): Promise<string[]> {
  const entries = await readdir(dir, { withFileTypes: true }).catch((e: NodeJS.ErrnoException) => {
    if (e.code === "ENOENT") return [];
    throw e;
  });
  return entries
    .filter((e) => e.isFile() && e.name.endsWith(".md"))
    .map((e) => e.name)
    .sort();
}

export async function loadPropositions(root: string, studio: Studio): Promise<PropositionNote[]> {
  const notes: PropositionNote[] = [];
  for (const name of await noteNames(join(root, PROPOSITIONS_DIR))) {
    const text = await readFile(join(root, PROPOSITIONS_DIR, name), "utf8");
    notes.push(parsePropositionNote(`${PROPOSITIONS_DIR}/${name}`, text, studio));
  }
  return notes;
}

export async function loadSavoirErrors(root: string): Promise<string[]> {
  const errors: string[] = [];
  for (const dir of SAVOIR_DIRS) {
    for (const name of await noteNames(join(root, dir))) {
      const text = await readFile(join(root, dir, name), "utf8");
      errors.push(...checkSavoirNote(`${dir}/${name}`, text));
    }
  }
  return errors;
}

/** Index du journal pour résoudre les `refs` ; une note illisible est ignorée. */
export async function loadJournalIndex(root: string): Promise<JournalRef[]> {
  const refs: JournalRef[] = [];
  for (const name of await noteNames(join(root, JOURNAL_DIR))) {
    try {
      const e = noteToEntry(await readFile(join(root, JOURNAL_DIR, name), "utf8"));
      refs.push(
        e.kind === "seance"
          ? { id: e.id, date: e.date, seance: e.seance, label: "" }
          : { id: e.id, date: e.date, seance: null, label: e.label },
      );
    } catch {
      continue;
    }
  }
  return refs;
}
