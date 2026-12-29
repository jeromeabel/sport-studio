import { buildJournalExport, liveEntries, type JournalEntry } from "../domain/journal";
import { readBundle } from "../domain/read-bundle";
import type { ImportResult } from "./db";

/**
 * Dossier du téléphone choisi une fois (lots 15, 26 : `Download/SportStudio`, celui de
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

/**
 * Date de compilation du dernier fichier lu : le même fichier (taille, date) n'est pas rouvert à
 * chaque retour au premier plan, il pèse des dizaines de mégaoctets.
 */
let lastRead: { size: number; lastModified: number; compiledAt: string } | null = null;

type Found = { file: Blob; compiledAt: string | null };
/** Rien à importer : pas de `bundle.zip` dans le dossier, ou pas plus récent que celui du téléphone. */
export type NothingNew = "absent" | "same";
async function readNewer(dir: SyncDir, than: string | null): Promise<Found | NothingNew> {
  let file: Blob;
  try {
    file = await (await dir.getFileHandle(SYNC_BUNDLE)).getFile();
  } catch (e) {
    if (e instanceof DOMException && e.name === "NotFoundError") return "absent";
    throw e;
  }
  const lastModified = file instanceof File ? file.lastModified : null;
  if (
    than !== null &&
    lastRead?.size === file.size &&
    lastRead.lastModified === lastModified &&
    lastRead.compiledAt <= than
  )
    return "same";
  const read = readBundle(new Uint8Array(await file.arrayBuffer()));
  // Illisible : on le passe à l'import, qui refuse et dit pourquoi.
  if (!read.ok) return { file, compiledAt: null };
  const { compiledAt } = read.bundle.manifest;
  if (lastModified !== null) lastRead = { size: file.size, lastModified, compiledAt };
  return than === null || compiledAt > than ? { file, compiledAt } : "same";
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

type ReadOptions = {
  compiledAt: string | null;
  now: string;
  importFile: (f: Blob) => Promise<ImportResult>;
};

/** « Importer » : lit `bundle.zip` et l'importe s'il est plus récent. N'écrit rien dans le dossier. */
export async function importFromFolder(
  dir: SyncDir,
  o: ReadOptions,
): Promise<ImportResult | NothingNew> {
  const found = await readNewer(dir, o.compiledAt);
  if (typeof found === "string") return found;
  if (fromFuture(found.compiledAt, o.now)) return { ok: false, errors: [FUTURE] };
  return o.importFile(found.file);
}

/** Compare sans rien importer. */
export async function compareFolder(
  dir: SyncDir,
  compiledAt: string | null,
): Promise<NothingNew | "newer"> {
  const found = await readNewer(dir, compiledAt);
  return typeof found === "string" ? found : "newer";
}

export type SyncResult = { imported: ImportResult | NothingNew; exported: number };

/** À l'ouverture : le journal d'abord (il n'existe que sur ce téléphone), puis les données. */
export async function syncFolder(
  dir: SyncDir,
  o: ReadOptions & { journal: JournalEntry[]; today: string },
): Promise<SyncResult> {
  if (o.journal.length > 0) await writeJournal(dir, o);
  // Le compte ne dit que les entrées vives, le fichier garde les effacements.
  return { imported: await importFromFolder(dir, o), exported: liveEntries(o.journal).length };
}
