import { computed, toRaw } from "vue";
import { useRoute, useRouter } from "vue-router";
import type { Exercise } from "../../domain/schema";
import { useDesk } from "./desk";
import { useIdeas } from "./idea-actions";
import { useStudioStore } from "./store";

/** Séance (ou idée de séance) au centre : ce que Claude et les références peuvent y ajouter. */
export function useOpenSeance() {
  const route = useRoute();
  const router = useRouter();
  const desk = useDesk();
  const ideas = useIdeas();
  const store = useStudioStore();

  const open = computed(
    () =>
      desk.form !== null &&
      (route.name === "studio-seance-settings" ||
        (route.name === "studio-proposition" &&
          ideas.kindOf(String(route.params.slug)) === "seance")),
  );
  const exercises = computed(() => (store.state ? toRaw(store.state).studio.exercises : []));
  const find = (slug: string): Exercise | null =>
    exercises.value.find((e) => e.slug === slug) ?? null;
  const has = (slug: string): boolean =>
    open.value && desk.form!.phases.some((p) => p.steps.some((s) => s.slug === slug));

  /** Fiche à droite quand une séance est ouverte, sinon au centre. */
  function show(slug: string): void {
    if (open.value) desk.sheet = slug;
    else void router.push({ name: "studio-exercise", params: { slug } });
  }
  const add = (e: Exercise): void => desk.addExercise(e);

  return { open, find, has, show, add };
}
