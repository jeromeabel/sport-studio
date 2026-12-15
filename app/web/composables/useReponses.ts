import { computed } from "vue";
import { useStorage } from "@vueuse/core";
import { allNotes } from "../../domain/notes";
import { reponseSeenId, unreadReponses } from "../../domain/reponses";
import { useAppStore } from "../stores/app";

/**
 * Réponses du coach (lot 17b) : lues dans le bundle ; ce qui a déjà été montré dans Mes notes se
 * garde sur le téléphone, comme les réglages, hors journal et hors export.
 */
export function useReponses() {
  const store = useAppStore();
  const seen = useStorage<string[]>("reponses-vues", []);
  const reponses = computed(() => store.bundle?.reponses ?? []);
  const rows = computed(() => allNotes(store.bundle, store.journal));
  const unread = computed(() => unreadReponses(rows.value, reponses.value, new Set(seen.value)));

  /** Tout est lu ; ce qui n'est plus au bundle sort de la liste. */
  function markAllSeen(): void {
    const ids = new Set(reponses.value.map(reponseSeenId));
    const kept = seen.value.filter((id) => ids.has(id));
    const next = [...new Set([...kept, ...unread.value.map(reponseSeenId)])];
    if (next.length !== seen.value.length || next.some((id, i) => id !== seen.value[i])) {
      seen.value = next;
    }
  }

  return { reponses, unread, markAllSeen };
}
