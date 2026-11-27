import { useStorage } from "@vueuse/core";
import type { ConseilPrefs } from "../../domain/conseil-lines";

/** Réglages d'affichage des conseils, partagés par les écrans et les réglages. */
export function useConseilPrefs() {
  return useStorage<ConseilPrefs>("conseils", {
    all: true,
    moi: true,
    soignant: true,
    coach: true,
  });
}
