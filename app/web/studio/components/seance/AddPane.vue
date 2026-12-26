<script setup lang="ts">
import { computed, ref } from "vue";
import { weekCoverage } from "../../../../domain/coverage";
import { sorteOf, type PlanContext } from "../../../../domain/plan-grid";
import { resolveSchedule } from "../../../../domain/programme";
import type { Exercise, Seance } from "../../../../domain/schema";
import type { ListContext } from "../../../../domain/seance-list";
import { bodyPhase, goalExercises } from "../../../../domain/seance-view";
import { addChoices, type Limits } from "../../../../domain/step-choices";
import ExerciseOption from "./ExerciseOption.vue";

/** Quelques exercices pour la phase choisie ; la recherche ouvre tous les autres. */
const props = defineProps<{
  context: ListContext;
  seance: Seance;
  phase: number;
  week: number | null;
  limits: Limits;
}>();
const emit = defineEmits<{ phase: [index: number]; add: [e: Exercise] }>();
const query = ref("");

const sets = computed((): Partial<Record<string, number>> => {
  const { programme, seances, exercises } = props.context;
  const week =
    programme && resolveSchedule(programme, seances).weeks.find((w) => w.week === props.week);
  if (!week) return {};
  return Object.fromEntries(
    weekCoverage(week, seances, exercises).gestures.map((g) => [g.movement, g.total]),
  );
});
const zones = computed(() => {
  const body = props.seance.phases[bodyPhase(props.seance.phases)];
  const slugs = new Set(body?.steps.map((s) => s.slug));
  return props.context.exercises.filter((e) => slugs.has(e.slug)).flatMap((e) => e.zones);
});
const choices = computed(() =>
  addChoices(props.context.exercises, {
    ...props.limits,
    phase: props.seance.phases[props.phase]!.title,
    sorte: sorteOf({ seance: props.seance.slug }, props.context as PlanContext),
    query: query.value,
    goals: goalExercises(props.context),
    sets: sets.value,
    zones: zones.value,
  }),
);
</script>

<template>
  <div>
    <div class="mt-4 flex flex-wrap gap-2" role="group" aria-label="Où l'ajouter">
      <button
        v-for="(p, i) in seance.phases"
        :key="i"
        type="button"
        class="chip"
        :aria-pressed="i === phase"
        @click="
          query = '';
          emit('phase', i);
        "
      >
        {{ p.title }}
      </button>
    </div>
    <input
      v-model="query"
      type="search"
      class="search mt-4"
      placeholder="Chercher un exercice"
      aria-label="Chercher un exercice"
    />
    <div class="mt-4 flex flex-col gap-2.5">
      <ExerciseOption v-for="e in choices" :key="e.slug" :exercise="e" @pick="emit('add', e)" />
      <p v-if="!choices.length" class="text-muted-foreground" role="status">
        {{ query.trim() ? "Aucun exercice à ce nom." : "Rien à proposer ici : cherche un nom." }}
      </p>
    </div>
  </div>
</template>

<style scoped>
.chip {
  display: inline-flex;
  min-height: 2.5rem;
  align-items: center;
  border: 1px solid var(--border-strong);
  border-radius: 2rem;
  padding-inline: 1rem;
}
.chip[aria-pressed="true"] {
  border-color: var(--foreground);
  background: var(--foreground);
  color: var(--background);
}
.search {
  width: 100%;
  min-height: 2.75rem;
  border: 1px solid var(--border-strong);
  border-radius: 2rem;
  background: transparent;
  padding-inline: 1.25rem;
}
</style>
