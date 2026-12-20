import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { importJournal, importSummary } from "./journal-import.ts";
import { copyFromPhone, listJournalExports, type Gio } from "./phone.ts";

export type PullResult = { name: string; ok: boolean; message: string };

/**
 * Ramène et fusionne chaque `journal-*.json` du téléphone. Un fichier refusé n'arrête pas les
 * suivants (rien n'est supprimé sur le téléphone : il bloquerait sinon chaque `pull`).
 */
export async function pullJournals(
  root: string,
  gio: Gio,
  download: string,
): Promise<PullResult[]> {
  const files = await listJournalExports(gio, download);
  if (files.length === 0) return [];
  const tmp = await mkdtemp(join(tmpdir(), "sport-pull-"));
  try {
    const results: PullResult[] = [];
    for (const [i, f] of files.entries()) {
      try {
        // Préfixe d'index : un même nom peut être dans Download/ et Download/SportStudio/.
        const local = join(tmp, `${i}-${f.name}`);
        await copyFromPhone(gio, f.uri, local);
        const text = await readFile(local, "utf8");
        if (text === "") throw new Error("journal vide, refaire l'export depuis le téléphone");
        const r = await importJournal(root, text);
        results.push({ name: f.name, ok: true, message: importSummary(r) });
      } catch (e) {
        results.push({
          name: f.name,
          ok: false,
          message: e instanceof Error ? e.message : String(e),
        });
      }
    }
    return results;
  } finally {
    await rm(tmp, { recursive: true, force: true });
  }
}
