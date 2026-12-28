import { ref, shallowRef } from "vue";
import {
  allowed,
  canSync,
  importFromFolder,
  JournalNotWritten,
  pickFolder,
  syncFolder,
  type NothingNew,
  type SyncDir,
} from "../sync";
import type { ImportResult } from "../db";
import { appDeps, useAppStore } from "../stores/app";
import { useLastExport } from "./useLastExport";

/** Réponse au dernier import, quel que soit son chemin (dossier, fichier choisi, partage). */
export type ImportReply =
  | ImportResult
  | NothingNew
  | "running"
  | "denied"
  | "unreadable"
  | "nothing-received"
  | "cancelled";

/** État partagé : la vérification à l'ouverture et l'écran Paramètres parlent du même dossier. */
const folder = shallowRef<SyncDir | null>(null);
const reply = shallowRef<ImportReply | null>(null);
/** Le journal écrit à l'ouverture a été relu vide ou tronqué. */
const journalFailed = ref(false);
const busy = ref(false);

/** Dossier du téléphone (lots 15, 26) : importer d'un geste, tout synchroniser à l'ouverture. */
export function useSync() {
  const store = useAppStore();
  const lastExportAt = useLastExport();

  async function restore(): Promise<void> {
    if (!canSync()) return;
    try {
      folder.value = (await appDeps.db.folder.get("current"))?.handle ?? null;
    } catch {
      folder.value = null;
    }
  }

  const readOptions = () => ({
    compiledAt: store.bundle?.manifest.compiledAt ?? null,
    now: new Date().toISOString(),
    importFile: store.importFile,
  });

  /** Bouton « Importer » : le premier appui choisit le dossier, les suivants le relisent. */
  async function importNew(): Promise<void> {
    if (busy.value) return;
    busy.value = true;
    reply.value = null;
    try {
      if (!folder.value) {
        const dir = await pickFolder();
        if (!dir) return;
        folder.value = dir;
        // Dossier impossible à retenir : il sert quand même cette fois.
        await appDeps.db.folder.put({ id: "current", handle: dir }).catch(() => undefined);
      }
      reply.value = "running";
      reply.value = (await allowed(folder.value, true))
        ? await importFromFolder(folder.value, readOptions())
        : "denied";
    } catch {
      reply.value = "unreadable";
    } finally {
      busy.value = false;
    }
  }

  async function forget(): Promise<void> {
    folder.value = null;
    reply.value = null;
    journalFailed.value = false;
    await appDeps.db.folder.clear();
  }

  /**
   * À l'ouverture : seulement si l'accès est déjà donné et qu'aucune séance n'est en cours. Ne
   * parle que s'il y a du nouveau, un refus, ou un journal mal écrit.
   */
  async function auto(): Promise<void> {
    await restore();
    const dir = folder.value;
    if (!dir || store.session || busy.value) return;
    busy.value = true;
    try {
      if (!(await allowed(dir, false))) return;
      const o = readOptions();
      const r = await syncFolder(dir, {
        ...o,
        journal: await store.exportEntries(),
        today: store.today,
      });
      journalFailed.value = false;
      if (r.exported > 0) lastExportAt.value = o.now;
      if (typeof r.imported !== "string") reply.value = r.imported;
    } catch (e) {
      if (!(e instanceof JournalNotWritten)) return;
      // Le fichier du jour vient d'être abîmé : le dernier export ne vaut plus.
      lastExportAt.value = null;
      journalFailed.value = true;
    } finally {
      busy.value = false;
    }
  }

  return { supported: canSync(), folder, reply, journalFailed, busy, importNew, forget, auto };
}
