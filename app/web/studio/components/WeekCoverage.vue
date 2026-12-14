<script setup lang="ts">
import { computed } from "vue";
import BodyMap from "@/components/BodyMap.vue";
import { MOVEMENT_LABELS, MUSCLE_LABELS } from "../../../domain/body";
import { gestureGaps, weekCoverage, weekRoles } from "../../../domain/coverage";
import { resolveSchedule } from "../../../domain/programme";
import { DAYS, MUSCLES, type Exercise, type Programme, type Seance } from "../../../domain/schema";
import { blockLabel, currentWeek } from "../programme";

/**
 * Séries de renfo par geste et par jour, pour une semaine du bloc : celui du jour ouvert, sinon
 * celui de la semaine en cours, sinon le premier. Dessous, la silhouette des muscles de la semaine. Un relevé, jamais une note ni un objectif.
 */
const props = defineProps<{
  programme: Programme;
  seances: Seance[];
  exercises: Exercise[];
  today: string;
  /** Index du bloc du jour ouvert. */
  block?: number;
}>();

const DAY_HEADS = ["Lun", "Mar", "Mer", "Jeu", "Ven", "Sam", "Dim"];

const week = computed(() => {
  const { weeks } = resolveSchedule(props.programme, props.seances);
  const current = currentWeek(props.programme, props.today);
  return (
    (props.block === undefined ? undefined : weeks.find((w) => w.block === props.block! + 1)) ??
    weeks.find((w) => w.week === current) ??
    weeks[0]
  );
});
const coverage = computed(() =>
  week.value ? weekCoverage(week.value, props.seances, props.exercises) : null,
);
const roles = computed(() => (coverage.value ? weekRoles(coverage.value) : {}));
const idle = computed(() => MUSCLES.filter((m) => !roles.value[m]).map((m) => MUSCLE_LABELS[m]));
const label = computed(() =>
  week.value ? blockLabel(props.programme.blocks, week.value.block - 1) : "",
);
</script>

<template>
  <section
    v-if="coverage"
    data-testid="coverage"
    class="flex flex-col gap-2"
    aria-labelledby="pr-coverage"
  >
    <div class="flex flex-wrap items-baseline justify-between gap-2">
      <h2 id="pr-coverage" class="text-lg font-semibold">Séries par geste</h2>
      <p class="text-sm text-muted-foreground" data-testid="coverage-block">{{ label }}</p>
    </div>
    <div class="overflow-x-auto">
      <table class="w-full min-w-[36rem] text-sm tabular-nums" aria-labelledby="pr-coverage">
        <thead>
          <tr class="text-muted-foreground">
            <th scope="col" class="py-1 pr-2 text-left font-semibold">Geste</th>
            <th v-for="d in DAY_HEADS" :key="d" scope="col" class="px-2 py-1 font-semibold">
              {{ d }}
            </th>
            <th scope="col" class="py-1 pl-2 font-semibold">Semaine</th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="g in coverage.gestures"
            :key="g.movement"
            :data-movement="g.movement"
            class="border-t border-border"
          >
            <th scope="row" class="py-1.5 pr-2 text-left font-normal">
              {{ MOVEMENT_LABELS[g.movement] }}
            </th>
            <td v-for="d in DAYS" :key="d" class="px-2 py-1.5 text-center">
              {{ g.sets[d] ?? "" }}
            </td>
            <td class="py-1.5 pl-2 text-center font-semibold">{{ g.total }}</td>
          </tr>
        </tbody>
      </table>
    </div>
    <p v-for="gap in gestureGaps(coverage)" :key="gap" data-testid="coverage-gap" class="text-sm">
      {{ gap }}
    </p>
    <p class="text-sm text-muted-foreground">
      Séries de renfo prévues sur une semaine, séances facultatives comprises. L'échauffement, les
      étapes en pause et les activités ne comptent pas.
    </p>
    <template v-if="idle.length < MUSCLES.length">
      <h3 class="mt-4 font-semibold">Muscles de la semaine</h3>
      <BodyMap :roles="roles" wide class="max-w-2xl" />
      <p class="flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
        <span class="flex items-center gap-1.5">
          <i aria-hidden="true" class="size-3 rounded-sm bg-accent" />principal
        </span>
        <span class="flex items-center gap-1.5">
          <i aria-hidden="true" class="size-3 rounded-sm border border-accent bg-accent/35" />en
          aide
        </span>
        <span class="flex items-center gap-1.5">
          <i aria-hidden="true" class="size-3 rounded-sm border border-dashed border-accent" />
          souplesse ou mobilité seulement
        </span>
      </p>
      <p v-if="idle.length" data-testid="idle-muscles" class="text-sm">
        Rien cette semaine : {{ idle.join(", ") }}.
      </p>
    </template>
  </section>
</template>
