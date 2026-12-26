import { toRaw } from "vue";
import type { ListContext } from "../../domain/seance-list";
import type { StudioState } from "./api";
import { currentProgrammeSlug } from "./programme";

/** Les séances et le plan en cours, tels qu'enregistrés. */
export function listContext(state: StudioState | null, today: string): ListContext | null {
  if (!state) return null;
  const { programmes, seances, exercises } = toRaw(state).studio;
  const slug = currentProgrammeSlug(programmes, today);
  return { programme: programmes.find((p) => p.slug === slug) ?? null, seances, exercises };
}

/** Exercices et gestes dont une règle attend l'avis d'un soignant. */
export const waitingFor = (state: StudioState | null): ReadonlySet<string> =>
  new Set((state?.regles.items ?? []).flatMap((r) => (r.genre === "attente" ? [r.cible] : [])));
