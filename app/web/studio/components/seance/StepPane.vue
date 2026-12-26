<script setup lang="ts">
import { computed } from "vue";
import { Minus, Plus } from "@lucide/vue";
import { RouterLink } from "vue-router";
import { bumpDose, type DoseField } from "../../../../domain/dose-edit";
import { PLAN_STEPS } from "../../../../domain/plan-choices";
import type { Exercise, Seance } from "../../../../domain/schema";
import { moveStep } from "../../../../domain/seance-edit";
import type { ListContext } from "../../../../domain/seance-list";
import { CARE_TEXT, dayIn, detailLines, stepWeeks } from "../../../../domain/seance-view";
import { similarExercises, type Limits } from "../../../../domain/step-choices";
import { doseFields } from "../../dose-fields";
import { missingImage } from "../../exercise";
import { DAY_NAME } from "../../programme";
import { useSeanceDrafts } from "../../seance-drafts";
import { studioImageUrl, useStudioStore } from "../../store";
import ExerciseOption from "./ExerciseOption.vue";

/** Un exercice de la séance : ses images, combien, par quoi le remplacer, sa place. */
const props = defineProps<{
  context: ListContext;
  seance: Seance;
  id: string;
  week: number | null;
  limits: Limits;
}>();
const emit = defineEmits<{ replace: [e: Exercise]; remove: [] }>();
const store = useStudioStore();
const drafts = useSeanceDrafts();

const phase = computed(() =>
  props.seance.phases.find((p) => p.steps.some((s) => s.id === props.id)),
);
const at = computed(() => phase.value?.steps.findIndex((s) => s.id === props.id) ?? -1);
const step = computed(() => phase.value?.steps[at.value]);
const exercise = computed(
  () => props.context.exercises.find((e) => e.slug === step.value?.slug) ?? null,
);
const images = computed(() => {
  const e = exercise.value;
  if (!e || missingImage(store.state?.errors ?? [], e)) return [];
  return e.postures.slice(0, 2).map((p) => studioImageUrl(e, p.image));
});
const care = computed(() => !!step.value?.status);
const lines = computed(() => detailLines(step.value?.detail, !!step.value?.dose));

const weeks = computed(() => stepWeeks(props.context, props.seance, props.id));
const toPlan = computed(() => {
  const { programme } = props.context;
  const day = dayIn(props.context, props.seance.slug, props.week);
  if (!programme || !day || !weeks.value.length) return null;
  return {
    name: "studio-plan",
    params: { slug: programme.slug },
    query: { volet: "jour", semaine: String(props.week), jour: DAY_NAME[day] },
  };
});
const fields = computed(() => doseFields(step.value?.dose));
function bump(field: DoseField, dir: 1 | -1): void {
  const old = step.value?.dose;
  if (!old) return;
  const dose = bumpDose(old, field, dir, PLAN_STEPS);
  // Au minimum, le geste ne change rien : rien à écrire.
  if (JSON.stringify(dose) === JSON.stringify(old)) return;
  drafts.editForm(
    props.seance.slug,
    (f) => ({
      ...f,
      phases: f.phases.map((p) => ({
        ...p,
        steps: p.steps.map((s) => (s.id === props.id ? { ...s, dose } : s)),
      })),
    }),
    { toast: "Dose changée", merge: `dose:${props.id}` },
  );
}

const similar = computed(() =>
  exercise.value && !care.value
    ? similarExercises(exercise.value, props.context.exercises, props.limits)
    : [],
);
const move = (dir: 1 | -1): void =>
  drafts.editForm(props.seance.slug, (f) => ({ ...f, ...moveStep(f, props.id, dir) }), {
    toast: dir < 0 ? "Placé plus haut" : "Placé plus bas",
  });
</script>

<template>
  <div v-if="step && phase">
    <div v-if="images.length" class="mt-4 flex gap-3">
      <span v-for="i in images" :key="i" class="posture plate"><img :src="i" alt="" /></span>
    </div>
    <ul v-if="lines.length" class="mt-4 flex flex-col gap-1">
      <li v-for="l in lines" :key="l">{{ l }}</li>
    </ul>
    <p v-if="care" class="mt-5 font-semibold">{{ CARE_TEXT }}</p>
    <section v-else-if="weeks.length || fields.length" class="mt-6">
      <h3 class="font-bold">Combien</h3>
      <template v-if="weeks.length">
        <ul class="mt-1">
          <li v-for="w in weeks" :key="w.dose" class="line">
            <span class="text-muted-foreground">{{ w.weeks }}</span>
            <b>{{ w.dose }}</b>
          </li>
        </ul>
        <RouterLink v-if="toPlan" :to="toPlan" class="action mt-3" data-testid="change-in-plan"
          >Changer dans Plan ›</RouterLink
        >
      </template>
      <div v-else class="mt-2 flex flex-wrap gap-x-6 gap-y-2">
        <div v-for="f in fields" :key="f.id" class="flex items-center gap-1">
          <button
            type="button"
            class="round"
            :aria-label="`Moins, ${f.name}`"
            @click="bump(f.id, -1)"
          >
            <Minus class="size-4" aria-hidden="true" />
          </button>
          <span class="value" aria-live="polite">
            <b>{{ f.value }}</b><span class="block text-sm text-muted-foreground">{{
              f.unit
            }}</span>
          </span>
          <button
            type="button"
            class="round"
            :aria-label="`Plus, ${f.name}`"
            @click="bump(f.id, 1)"
          >
            <Plus class="size-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </section>
    <section v-if="similar.length" class="mt-7">
      <h3 class="font-bold">Remplacer par</h3>
      <div class="mt-3 flex flex-col gap-2.5">
        <ExerciseOption
          v-for="e in similar"
          :key="e.slug"
          :exercise="e"
          @pick="emit('replace', e)"
        />
      </div>
    </section>
    <div class="mt-7 flex flex-wrap gap-2">
      <RouterLink
        v-if="exercise"
        :to="{
          name: 'studio-seance-exercise',
          params: { slug: seance.slug, exo: exercise.slug },
          query: { titre: seance.title, phase: phase.title },
        }"
        class="action"
        >Voir l'exercice ›</RouterLink
      >
      <button type="button" class="action" :disabled="at === 0" @click="move(-1)">Plus haut</button>
      <button
        type="button"
        class="action"
        :disabled="at === phase.steps.length - 1"
        @click="move(1)"
      >
        Plus bas
      </button>
      <button type="button" class="action" @click="emit('remove')">Retirer</button>
    </div>
  </div>
</template>

<style scoped>
.posture {
  display: grid;
  grid-template: 100% / 100%;
  height: 12rem;
  max-width: 60%;
  flex: 1;
  overflow: hidden;
  border-radius: 1rem;
}
.posture img {
  width: 100%;
  height: 100%;
  object-fit: contain;
}
.line {
  display: flex;
  min-height: 2.75rem;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  border-bottom: 1px solid var(--border);
}
.action {
  display: inline-flex;
  min-height: 2.5rem;
  align-items: center;
  border: 1px solid var(--border-strong);
  border-radius: 2rem;
  padding-inline: 1rem;
  font-weight: 600;
}
.action:disabled {
  opacity: 0.45;
}
.round {
  display: grid;
  width: 2.4rem;
  height: 2.4rem;
  place-items: center;
  border: 1px solid var(--border-strong);
  border-radius: 50%;
}
.value {
  min-width: 3.6rem;
  text-align: center;
}
</style>
