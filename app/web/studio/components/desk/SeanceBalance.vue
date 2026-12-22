<script setup lang="ts">
import { ChevronDown } from "@lucide/vue";
import { computed } from "vue";
import BodyMap from "@/components/BodyMap.vue";
import { MOVEMENT_LABELS, MUSCLE_LABELS } from "../../../../domain/body";
import { loadText, seanceInWeek, seanceLoad } from "../../../../domain/coverage";
import { resolveSchedule } from "../../../../domain/programme";
import {
  MUSCLES,
  type Exercise,
  type Movement,
  type Programme,
  type Seance,
} from "../../../../domain/schema";
import { currentWeek } from "../../programme";
import { useFold } from "../../useFold";

/**
 * Ce que la séance travaille, ce qu'elle répète, et sa place dans la semaine en cours. Un relevé
 * qui suit chaque changement : jamais une note ni un reproche.
 */
const props = defineProps<{
  slug: string;
  phases: Seance["phases"];
  programme: Programme | null;
  seances: Seance[];
  exercises: Exercise[];
  today: string;
}>();
const { open, onToggle } = useFold("studio-equilibre");

const load = computed(() => seanceLoad({ phases: props.phases }, props.exercises));
/** Sans série de renfo (boxe, mobilité) : les parties du corps qui travaillent le plus. */
const muscles = computed(() =>
  MUSCLES.filter((m) => load.value.roles[m] === "principal")
    .map((m) => MUSCLE_LABELS[m])
    .join(", "),
);
const summary = computed(() => loadText(load.value) || muscles.value || "rien de reconnu");
const together = computed(() => load.value.gestures.filter((g) => g.exercises.length > 1));

/** Semaine en cours du programme, à défaut la première. */
const week = computed(() => {
  if (!props.programme) return null;
  const { weeks } = resolveSchedule(props.programme, props.seances);
  const n = currentWeek(props.programme, props.today);
  return weeks.find((w) => w.week === n) ?? weeks[0] ?? null;
});
const planned = computed(
  () =>
    new Set(
      Object.values(week.value?.days ?? {}).flatMap((d) =>
        (d?.items ?? []).flatMap((i) => ("seance" in i ? [i.seance] : [])),
      ),
    ),
);
const others = computed(() =>
  props.seances.filter((s) => s.slug !== props.slug && planned.value.has(s.slug)),
);
const beside = computed(() => seanceInWeek(load.value, others.value, props.exercises));

const word = (m: Movement) => MOVEMENT_LABELS[m].toLowerCase();
const words = (list: readonly Movement[]) => list.map(word).join(", ");
</script>

<template>
  <details
    :open
    class="group @container mx-2.5 mt-3 rounded-xl border border-border"
    data-testid="balance"
    @toggle="onToggle"
  >
    <summary
      class="hover-tint flex h-11 cursor-pointer items-center gap-2 rounded-xl px-4 marker:content-none"
    >
      <span class="min-w-0 flex-1 truncate" :title="summary" data-testid="balance-summary"
        ><b class="font-semibold">Cette séance travaille</b>
        <span class="text-muted-foreground"> · {{ summary }}</span></span
      >
      <ChevronDown class="size-5 shrink-0 group-open:rotate-180" aria-hidden="true" />
    </summary>
    <div class="grid gap-x-8 gap-y-5 px-4 pt-2 pb-5 @2xl:grid-cols-[minmax(0,20rem)_minmax(0,1fr)]">
      <BodyMap :roles="load.roles" wide class="w-full max-w-sm" />
      <div class="flex max-w-[65ch] flex-col gap-5 text-sm">
        <section>
          <h3 class="mb-1 text-base font-semibold">Exercices du même geste</h3>
          <p v-if="!together.length && !load.twice.length" class="text-muted-foreground">
            Aucun : chaque geste n'a qu'un exercice.
          </p>
          <dl v-if="together.length" data-testid="together">
            <div v-for="g in together" :key="g.movement" class="flex gap-3 py-0.5">
              <dt class="w-36 shrink-0 font-semibold">{{ MOVEMENT_LABELS[g.movement] }}</dt>
              <dd>{{ g.exercises.join(", ") }}</dd>
            </div>
          </dl>
          <p v-if="load.twice.length" class="mt-1" data-testid="twice">
            Présent deux fois : {{ load.twice.join(", ") }}.
          </p>
          <p v-if="load.unsorted.length" class="mt-1 text-muted-foreground">
            Sans geste connu, non comptés : {{ load.unsorted.join(", ") }}.
          </p>
        </section>
        <section v-if="week" data-testid="beside">
          <h3 class="mb-1 text-base font-semibold">
            {{ planned.has(slug) ? "Dans ta semaine" : "À côté de ta semaine" }}
          </h3>
          <dl>
            <div v-if="beside.alone.length" class="flex gap-3 py-0.5">
              <dt class="w-36 shrink-0 font-semibold">Elle seule fait</dt>
              <dd>{{ words(beside.alone) }}</dd>
            </div>
            <div v-for="s in beside.shared" :key="s.movement" class="flex gap-3 py-0.5">
              <dt class="w-36 shrink-0 font-semibold">{{ MOVEMENT_LABELS[s.movement] }}</dt>
              <dd>aussi dans {{ s.seances.join(", ") }}</dd>
            </div>
            <div v-if="beside.missing.length" class="flex gap-3 py-0.5">
              <dt class="w-36 shrink-0 font-semibold">Dans aucune séance</dt>
              <dd>{{ words(beside.missing) }}</dd>
            </div>
          </dl>
        </section>
        <p v-else class="text-muted-foreground">
          Aucun programme en cours : rien à comparer sur la semaine.
        </p>
      </div>
    </div>
  </details>
</template>
