import { computed, ref, shallowRef } from "vue";
import {
  allowed,
  canSync,
  compareFolder,
  importFromFolder,
  JournalNotWritten,
  pickFolder,
  syncFolder,
  type NothingNew,
  type SyncDir,
} from "../sync";
import { pendingExport } from "../../domain/journal-view";
import type { ImportResult } from "../db";
import { appDeps, useAppStore } from "../stores/app";
import { useLastExport } from "./useLastExport";
import { usePublished } from "./usePublished";

/** Réponse au dernier import, quel que soit son chemin (dossier, fichier choisi, partage). */
export type ImportReply =
  | ImportResult
  | NothingNew
  | "running"
  | "denied"
  | "unreadable"
  | "nothing-received"
  | "cancelled";

/** Dernière comparaison avec le dossier ; ne vaut que pour les données `compiledAt` du téléphone. */
export type FolderState = NothingNew | "newer" | "unreadable";
const compared = shallowRef<{ state: FolderState; compiledAt: string | null } | null>(null);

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

  const compiledAt = () => store.bundle?.manifest.compiledAt ?? null;
  /** Où en sont les données face au dossier ; `null` : pas comparé (accès non donné). */
  const folderState = computed(() =>
    compared.value?.compiledAt === compiledAt() ? compared.value.state : null,
  );
  const { published, check } = usePublished();
  /** Des données attendent, vues dans le dossier ou annoncées en ligne. */
  const newer = computed(
    () => !!store.bundle && (folderState.value === "newer" || published.value === "newer"),
  );
  const setCompared = (state: FolderState) => {
    compared.value = { state, compiledAt: compiledAt() };
  };
  const noteImport = (r: ImportResult | NothingNew) => {
    if (typeof r === "string") setCompared(r);
    else if (r.ok) setCompared("same");
    else compared.value = null;
  };

  async function restore(): Promise<void> {
    if (!canSync() || folder.value) return;
    try {
      folder.value = (await appDeps.db.folder.get("current"))?.handle ?? null;
    } catch {
      folder.value = null;
    }
  }

  const readOptions = () => ({
    compiledAt: compiledAt(),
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
      if (!(await allowed(folder.value, true))) {
        reply.value = "denied";
        return;
      }
      const r = await importFromFolder(folder.value, readOptions());
      noteImport(r);
      reply.value = r;
    } catch {
      reply.value = "unreadable";
    } finally {
      busy.value = false;
    }
  }

  async function forget(): Promise<void> {
    folder.value = null;
    reply.value = null;
    compared.value = null;
    journalFailed.value = false;
    await appDeps.db.folder.clear();
  }

  /**
   * À l'ouverture, au retour au premier plan et en arrivant sur Paramètres, seulement si l'accès
   * est déjà donné ; la date en ligne se lit dans tous les cas, sans attendre. Séance en cours : on compare, sans rien importer ni écrire. Le journal
   * n'est réécrit que s'il a changé, sauf à l'ouverture (`opening`).
   */
  async function auto(opening = false): Promise<void> {
    if (store.status !== "ready") return;
    void check();
    await restore();
    const dir = folder.value;
    if (!dir || busy.value) return;
    busy.value = true;
    try {
      if (!(await allowed(dir, false))) {
        compared.value = null;
        return;
      }
      if (store.session) {
        setCompared(await compareFolder(dir, compiledAt()));
        return;
      }
      const o = readOptions();
      const all = await store.exportEntries();
      const journal = opening || pendingExport(all, lastExportAt.value) > 0 ? all : [];
      const r = await syncFolder(dir, { ...o, journal, today: store.today });
      if (journal.length > 0) {
        journalFailed.value = false;
        lastExportAt.value = o.now;
      }
      noteImport(r.imported);
      if (typeof r.imported !== "string") reply.value = r.imported;
    } catch (e) {
      if (!(e instanceof JournalNotWritten)) {
        setCompared("unreadable");
        return;
      }
      // Le fichier du jour vient d'être abîmé : le dernier export ne vaut plus.
      lastExportAt.value = null;
      journalFailed.value = true;
    } finally {
      busy.value = false;
    }
  }

  return {
    supported: canSync(),
    folder,
    folderState,
    published,
    newer,
    reply,
    journalFailed,
    busy,
    importNew,
    forget,
    auto,
  };
}
