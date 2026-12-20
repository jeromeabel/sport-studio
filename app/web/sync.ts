import { buildJournalExport, liveEntries, type JournalEntry } from "../domain/journal";
import { readBundle } from "../domain/read-bundle";
import type { ImportResult } from "./db";

/**
 * Synchroniser (lot 15) : un dossier du téléphone choisi une fois (`Download/SportStudio`, celui de
 * `pnpm send` et `pnpm pull`). On y lit `bundle.zip` s'il est plus récent, on y écrit le journal.
 * Seule une partie des navigateurs sait le faire : sans elle, il reste importer et exporter.
 */
export const SYNC_BUNDLE = "bundle.zip";

type Mode = { mode: "readwrite" };
/** Le strict nécessaire de `FileSystemDirectoryHandle` (les permissions manquent aux types du DOM). */
export type SyncDir = {
  name: string;
  getFileHandle(
    name: string,
    options?: { create?: boolean },
  ): Promise<{
    getFile(): Promise<Blob>;
    createWritable(): Promise<{ write(data: string): Promise<void>; close(): Promise<void> }>;
  }>;
  queryPermission?(m: Mode): Promise<PermissionState>;
  requestPermission?(m: Mode): Promise<PermissionState>;
};
type Picker = (o: Mode & { id: string; startIn: string }) => Promise<SyncDir>;

/** Remplaçable dans les tests. */
export const syncDeps: { picker: () => Picker | undefined } = {
  picker: () => {
    const w = globalThis as unknown as { showDirectoryPicker?: Picker };
    return w.showDirectoryPicker?.bind(globalThis) as Picker | undefined;
  },
};

export const canSync = (): boolean => syncDeps.picker() !== undefined;

/** Dossier choisi, ou `null` si l'utilisateur ferme le choix. */
export async function pickFolder(): Promise<SyncDir | null> {
  const picker = syncDeps.picker();
  if (!picker) return null;
  try {
    return await picker({ mode: "readwrite", id: "sport-studio", startIn: "downloads" });
  } catch (e) {
    if (e instanceof DOMException && e.name === "AbortError") return null;
    throw e;
  }
}

/** `ask` : demander l'accès (il faut un geste) ; sinon seulement regarder s'il est déjà donné. */
export async function allowed(dir: SyncDir, ask: boolean): Promise<boolean> {
  const mode: Mode = { mode: "readwrite" };
  if (!dir.queryPermission) return ask;
  if ((await dir.queryPermission(mode)) === "granted") return true;
  if (!ask || !dir.requestPermission) return false;
  return (await dir.requestPermission(mode)) === "granted";
}

/** Écart d'horloge toléré entre l'ordinateur et le téléphone. */
const CLOCK_SLACK_MS = 24 * 3600 * 1000;
const FUTURE = "bundle.zip est daté du futur : vérifier la date de l'ordinateur ou du téléphone.";
/** Un fichier daté du futur bloquerait tous les suivants (« déjà à jour ») : il n'est pas importé. */
const fromFuture = (compiledAt: string | null, now: string): boolean =>
  compiledAt !== null && Date.parse(compiledAt) > Date.parse(now) + CLOCK_SLACK_MS;

type Found = { file: Blob; compiledAt: string | null };
async function readNewer(dir: SyncDir, than: string | null): Promise<Found | null> {
  let file: Blob;
  try {
    file = await (await dir.getFileHandle(SYNC_BUNDLE)).getFile();
  } catch (e) {
    if (e instanceof DOMException && e.name === "NotFoundError") return null;
    throw e;
  }
  const read = readBundle(new Uint8Array(await file.arrayBuffer()));
  // Illisible : on le passe à l'import, qui refuse et dit pourquoi.
  if (!read.ok) return { file, compiledAt: null };
  const { compiledAt } = read.bundle.manifest;
  return than === null || compiledAt > than ? { file, compiledAt } : null;
}

/** Le fichier relu n'a pas la taille du texte écrit. */
export class JournalNotWritten extends Error {
  constructor() {
    super("Journal non écrit, réessaie.");
  }
}

/**
 * Écrit le journal du jour dans le dossier (le même fichier est remplacé dans la journée), puis le
 * relit : un fichier vide ou tronqué n'est jamais annoncé comme écrit.
 */
export async function writeJournal(
  dir: SyncDir,
  o: { journal: JournalEntry[]; today: string; now: string },
): Promise<void> {
  const data = buildJournalExport(o.journal, o.now);
  const handle = await dir.getFileHandle(`journal-${o.today}.json`, { create: true });
  const out = await handle.createWritable();
  const text = JSON.stringify(data, null, 2);
  await out.write(text);
  await out.close();
  const { size } = await handle.getFile();
  if (size !== new Blob([text]).size) throw new JournalNotWritten();
}

export type SyncResult = { imported: ImportResult | null; exported: number };

export async function syncFolder(
  dir: SyncDir,
  o: {
    compiledAt: string | null;
    journal: JournalEntry[];
    today: string;
    now: string;
    importFile: (f: Blob) => Promise<ImportResult>;
  },
): Promise<SyncResult> {
  // Le journal d'abord : il n'existe que sur ce téléphone. Les comptes ne disent que les entrées vives.
  const count = liveEntries(o.journal).length;
  if (o.journal.length > 0) await writeJournal(dir, o);
  const found = await readNewer(dir, o.compiledAt);
  if (found && fromFuture(found.compiledAt, o.now)) {
    return { imported: { ok: false, errors: [FUTURE] }, exported: count };
  }
  return {
    imported: found ? await o.importFile(found.file) : null,
    exported: count,
  };
}

const plural = (n: number, one: string, many: string) => `${n} ${n > 1 ? many : one}`;

export function syncText(r: SyncResult): string {
  const seances =
    r.imported === null
      ? "Séances déjà à jour"
      : r.imported.ok
        ? "Nouvelles séances importées"
        : "Séances refusées, rien n'a été modifié";
  return `${seances} · ${r.exported ? `journal écrit (${plural(r.exported, "entrée", "entrées")})` : "journal vide"}.`;
}
