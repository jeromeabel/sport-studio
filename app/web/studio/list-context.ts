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
