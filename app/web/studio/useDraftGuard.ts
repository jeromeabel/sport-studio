import { useEventListener } from "@vueuse/core";
import { useMoi } from "./moi";
import { useSeanceDrafts } from "./seance-drafts";

/** Fermer l'onglet avec des séances ou des notes pas enregistrées : le navigateur demande d'abord. */
export function useDraftGuard(): void {
  const drafts = useSeanceDrafts();
  const moi = useMoi();
  useEventListener(window, "beforeunload", (e: BeforeUnloadEvent) => {
    if (drafts.dirty.length > 0 || moi.dirty.length > 0) e.preventDefault();
  });
}
