import { computed, ref } from "vue";
import { useStorage } from "@vueuse/core";
import { buildJournalExport, type JournalEntry } from "../../domain/journal";
import { ddmm } from "../../domain/home";
import { allowed, writeJournal } from "../sync";
import { useAppStore } from "../stores/app";
import { useSync } from "./useSync";

/**
 * « Exporter le journal » : dans le dossier de synchronisation s'il est choisi, sinon par la
 * feuille de partage ou en téléchargement. Paramètres et fin du bilan de départ (lot 18).
 */
export function useJournalExport() {
  const store = useAppStore();
  const { folder } = useSync();
  const lastExportAt = useStorage<string | null>("lastExportAt", null);
  const exported = ref<number | null>(null);
  /** Où est parti le fichier ; rien à dire quand c'est la feuille de partage qui l'a pris. */
  const exportedTo = ref<string | null>(null);
  const exportError = ref<string | null>(null);

  const lastExportText = computed(() =>
    lastExportAt.value ? `dernier export le ${ddmm(lastExportAt.value)}` : "jamais exporté",
  );

  /** Dossier déjà choisi : le journal y est écrit, sans passer par un téléchargement. */
  async function writeToFolder(now: Date, all: JournalEntry[]): Promise<boolean> {
    const dir = folder.value;
    if (!dir) return false;
    try {
      if (!(await allowed(dir, true))) return false;
      await writeJournal(dir, {
        journal: all,
        today: store.today,
        now: now.toISOString(),
      });
      return true;
    } catch {
      return false;
    }
  }

  async function exportJournal(): Promise<void> {
    exportError.value = null;
    exportedTo.value = null;
    const now = new Date();
    // Fichier complet, effacements compris : sans eux, l'ordinateur garderait une note effacée.
    const all = await store.exportEntries();
    if (await writeToFolder(now, all)) {
      exportedTo.value = `dans le dossier ${folder.value?.name}`;
      lastExportAt.value = store.today;
      exported.value = store.journal.length;
      return;
    }
    const data = buildJournalExport(all, now.toISOString());
    // L'heure dans le nom : un deuxième export du jour ne fait pas demander « télécharger à nouveau ? ».
    const time = [now.getHours(), now.getMinutes(), now.getSeconds()]
      .map((n) => String(n).padStart(2, "0"))
      .join("");
    const name = `journal-${store.today}-${time}.json`;
    const file = new File([JSON.stringify(data, null, 2)], name, { type: "application/json" });
    const download = () => {
      const url = URL.createObjectURL(file);
      const a = document.createElement("a");
      a.href = url;
      a.download = name;
      a.click();
      exportedTo.value = "dans Téléchargements";
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    };
    try {
      if (navigator.canShare?.({ files: [file] })) {
        try {
          await navigator.share({ files: [file] });
        } catch (e) {
          if (e instanceof DOMException && e.name === "AbortError") return;
          download();
        }
      } else {
        download();
      }
    } catch {
      exportError.value = "Export impossible.";
      return;
    }
    lastExportAt.value = store.today;
    exported.value = data.entries.length;
  }

  const hasExported = computed(() => !!lastExportAt.value);
  return { exported, exportedTo, exportError, lastExportText, hasExported, exportJournal };
}
