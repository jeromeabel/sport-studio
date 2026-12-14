import { ref, shallowRef } from "vue";
import { allowed, canSync, pickFolder, syncFolder, syncText, type SyncDir } from "../sync";
import { appDeps, useAppStore } from "../stores/app";

/** État partagé : la vérification à l'ouverture et l'écran Paramètres parlent du même dossier. */
const folder = shallowRef<SyncDir | null>(null);
const message = ref<string | null>(null);
const failed = ref(false);
const busy = ref(false);

/** Synchroniser avec le dossier du téléphone (lot 15). */
export function useSync() {
  const store = useAppStore();

  async function restore(): Promise<void> {
    if (!canSync()) return;
    try {
      folder.value = (await appDeps.db.folder.get("current"))?.handle ?? null;
    } catch {
      folder.value = null;
    }
  }

  async function run(ask: boolean): Promise<void> {
    const dir = folder.value;
    if (!dir || busy.value) return;
    busy.value = true;
    failed.value = false;
    try {
      if (!(await allowed(dir, ask))) {
        if (ask) message.value = "Accès au dossier refusé.";
        return;
      }
      const r = await syncFolder(dir, {
        compiledAt: store.bundle?.manifest.compiledAt ?? null,
        journal: await store.exportEntries(),
        today: store.today,
        now: new Date().toISOString(),
        importFile: store.importFile,
      });
      message.value = syncText(r);
      failed.value = r.imported?.ok === false;
    } catch {
      // Sans geste, un échec se tait : importer et exporter restent là.
      if (ask) {
        failed.value = true;
        message.value = "Synchronisation impossible. Importer et exporter marchent toujours.";
      }
    } finally {
      busy.value = false;
    }
  }

  /** Bouton : le premier appui choisit le dossier, les suivants synchronisent. */
  async function sync(): Promise<void> {
    message.value = null;
    failed.value = false;
    if (!folder.value) {
      try {
        const dir = await pickFolder();
        if (!dir) return;
        folder.value = dir;
        await appDeps.db.folder.put({ id: "current", handle: dir });
      } catch {
        if (!folder.value) {
          failed.value = true;
          message.value = "Ce dossier ne peut pas être ouvert.";
          return;
        }
      }
    }
    await run(true);
  }

  async function forget(): Promise<void> {
    folder.value = null;
    message.value = null;
    await appDeps.db.folder.clear();
  }

  /** À l'ouverture : seulement si l'accès est déjà donné et qu'aucune séance n'est en cours. */
  async function auto(): Promise<void> {
    await restore();
    if (folder.value && !store.session) await run(false);
  }

  return { supported: canSync(), folder, message, failed, busy, sync, forget, auto, restore };
}
