import { defineStore } from "pinia";
import { ref } from "vue";

/** Entrée du journal que l'écran de fête montre (séance finie au lecteur, ou principale déclarée). */
export const useCelebrationStore = defineStore("celebration", () => {
  const entryId = ref<string | null>(null);
  const show = (id: string): void => void (entryId.value = id);
  const clear = (): void => void (entryId.value = null);
  return { entryId, show, clear };
});
