import { useEventListener } from "@vueuse/core";
import { useSeanceDrafts } from "./seance-drafts";

/** Fermer l'onglet avec des séances pas enregistrées : le navigateur demande d'abord. */
export function useDraftGuard(): void {
  const drafts = useSeanceDrafts();
  useEventListener(window, "beforeunload", (e: BeforeUnloadEvent) => {
    if (drafts.dirty.length > 0) e.preventDefault();
  });
}
