import { ref } from "vue";
import { defineStore } from "pinia";
import { useEventListener } from "@vueuse/core";
import { getState, type StudioState } from "./api";

export const useStudioStore = defineStore("studio", () => {
  const state = ref<StudioState | null>(null);
  const error = ref<string | null>(null);

  async function load(): Promise<void> {
    const res = await getState();
    if (res.ok) {
      state.value = res.data;
      error.value = null;
    } else {
      error.value = res.error;
    }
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

  const imageUrl = (exercise: { private: boolean }, image: string): string =>
    `/api/studio/image/${exercise.private ? "private" : "public"}/${image}`;

  return { state, error, load, reloadOnFocus, version, imageUrl };
});
