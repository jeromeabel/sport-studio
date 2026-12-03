import { ref } from "vue";
import { defineStore } from "pinia";
import { useEventListener } from "@vueuse/core";
import { getState, type StudioState } from "./api";

/** URL (dev) de l'image d'un exercice, publique ou privée. */
export const studioImageUrl = (exercise: { private: boolean }, image: string): string =>
  `/api/studio/image/${exercise.private ? "private" : "public"}/${image}`;

export const useStudioStore = defineStore("studio", () => {
  const state = ref<StudioState | null>(null);
  const error = ref<string | null>(null);

  // Chargements qui se chevauchent (focus, visibilité, après écriture) : seule la dernière
  // requête compte, sinon une réponse lente et ancienne ramènerait des versions périmées.
  let seq = 0;

  async function load(): Promise<void> {
    const id = ++seq;
    const res = await getState();
    if (id !== seq) return;
    if (res.ok) {
      state.value = res.data;
      error.value = null;
    } else {
      error.value = res.error;
    }
  }

  /** État renvoyé par une écriture : il remplace l'état et périme les chargements en cours. */
  function apply(next: StudioState): void {
    seq++;
    state.value = next;
    error.value = null;
  }

  /** Une édition faite ailleurs (Obsidian, Claude) apparaît au retour sur l'onglet. */
  function reloadOnFocus(): void {
    useEventListener(window, "focus", () => void load());
    useEventListener(document, "visibilitychange", () => {
      if (document.visibilityState === "visible") void load();
    });
  }

  /** Version (sha256) de la note à ce chemin, `null` si elle n'existe pas. */
  const version = (path: string): string | null => state.value?.versions[path] ?? null;

  const imageUrl = studioImageUrl;

  return { state, error, load, apply, reloadOnFocus, version, imageUrl };
});
