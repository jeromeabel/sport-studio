import { useEventListener } from "@vueuse/core";
import { useMoi } from "./moi";
import { useProgrammeDrafts } from "./programme-drafts";
import { useSeanceDrafts } from "./seance-drafts";

/** Fermer l'onglet avec des séances, des programmes ou des notes pas enregistrées : le navigateur demande d'abord. */
export function useDraftGuard(): void {
  const drafts = useSeanceDrafts();
  const moi = useMoi();
  const programmes = useProgrammeDrafts();
  useEventListener(window, "beforeunload", (e: BeforeUnloadEvent) => {
    if ([drafts.allDirty, moi.dirty, programmes.allDirty].some((d) => d.length > 0))
      e.preventDefault();
  });
}
