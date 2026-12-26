import { useEventListener } from "@vueuse/core";
import { useExerciseDrafts } from "./exercise-drafts";
import { useIdeas } from "./idea-actions";
import { useMoi } from "./moi";
import { useProgrammeDrafts } from "./programme-drafts";
import { useSeanceDrafts } from "./seance-drafts";

/** Fermer l'onglet avec des séances, des programmes ou des notes pas enregistrées : le navigateur demande d'abord. */
export function useDraftGuard(): void {
  const drafts = useSeanceDrafts();
  const exercises = useExerciseDrafts();
  const moi = useMoi();
  const programmes = useProgrammeDrafts();
  const ideas = useIdeas();
  useEventListener(window, "beforeunload", (e: BeforeUnloadEvent) => {
    const dirty = [drafts.allDirty, exercises.allDirty, moi.dirty, programmes.allDirty].some(
      (d) => d.length > 0,
    );
    // Un refus attend encore ses 6 s : fermer maintenant le perdrait.
    if (dirty || ideas.leaving) e.preventDefault();
    // Page Plan : le dernier geste part sans attendre son délai.
    programmes.flushQuietly();
    exercises.flushQuietly();
  });
}
