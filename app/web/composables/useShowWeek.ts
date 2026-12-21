import { useStorage } from "@vueuse/core";

/**
 * « Montrer la semaine » (lot 21) : la bande de la semaine sur l'accueil, cochée par défaut. La page
 * d'un jour la garde toujours : c'est par elle qu'on passe d'un jour à l'autre.
 */
export function useShowWeek() {
  return useStorage<boolean>("accueil-semaine", true);
}
