import { useStorage } from "@vueuse/core";

/**
 * « Ajuster les doses sur le téléphone » (lot 14b) : coupé par défaut, la fiche séance ne montre
 * plus « Ajuster ». Les ajustements déjà enregistrés continuent de s'appliquer dans les deux cas.
 */
export function useAdjustPref() {
  return useStorage<boolean>("ajuster-doses", false);
}
