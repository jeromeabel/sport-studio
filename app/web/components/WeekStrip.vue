<script setup lang="ts">
import type { Component } from "vue";
import DayDot, { MARK_TEXT } from "./DayDot.vue";

export type StripDay = {
  key: string;
  date: string;
  letter: string;
  num: number;
  isToday: boolean;
  icon: Component | null;
  mark: "done" | "planned" | "dropped" | "none";
};

defineProps<{ days: StripDay[]; selected: string }>();
const emit = defineEmits<{ select: [date: string] }>();

const textOf = (d: StripDay): string =>
  d.isToday ? `${MARK_TEXT[d.mark]}, aujourd'hui` : MARK_TEXT[d.mark];
</script>

<template>
  <!--
    Tuiles (lot 14a) : numéro, jour en trois lettres, marque d'état. Jour choisi = tuile inversée ;
    aujourd'hui = point d'accent près du numéro.
    ≥ 48 px par jour à 360 px : l'accueil a p-4 (328 px utiles) ; la bande déborde de 10 px de
    chaque côté (348 px) et l'écart tombe à 2 px : (348 − 6 × 2) / 7 = 48 px.
  -->
  <ul data-testid="week-strip" class="-mx-2.5 grid grid-cols-7 gap-0.5">
    <li v-for="d in days" :key="d.date">
      <button
        type="button"
        :data-testid="`day-${d.key}`"
        :aria-current="d.date === selected ? 'page' : d.isToday ? 'date' : undefined"
        class="flex min-h-20 w-full cursor-pointer flex-col items-center justify-center rounded-2xl px-0 py-1.5 transition-colors duration-250"
        :class="[
          d.date === selected
            ? 'bg-select text-select-foreground'
            : 'hover-tint bg-surface text-foreground',
          d.isToday && 'font-semibold',
        ]"
        @click="emit('select', d.date)"
      >
        <span class="relative text-base leading-6 font-semibold">
          {{ String(d.num).padStart(2, "0") }}
          <span
            v-if="d.isToday"
            data-testid="today-dot"
            class="absolute -top-0.5 -right-1.5 size-1 rounded-full bg-accent"
            aria-hidden="true"
          />
        </span>
        <span
          class="text-xs uppercase"
          :class="d.date === selected ? '' : 'text-muted-foreground'"
          >{{ d.key }}</span
        >
        <DayDot class="mt-1" :mark="d.mark" :icon="d.icon" :inverted="d.date === selected" />
        <span class="sr-only">{{ textOf(d) }}</span>
      </button>
    </li>
  </ul>
</template>
