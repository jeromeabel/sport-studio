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
    ≥ 48 px par jour à 360 px : l'accueil a p-4 (328 px utiles) ; la bande déborde de 10 px de
    chaque côté (348 px) et l'écart tombe à 2 px : (348 − 6 × 2) / 7 = 48 px.
  -->
  <ul data-testid="week-strip" class="-mx-2.5 grid grid-cols-7 gap-0.5">
    <li v-for="d in days" :key="d.date">
      <button
        type="button"
        :data-testid="`day-${d.key}`"
        :aria-current="d.date === selected ? 'page' : d.isToday ? 'date' : undefined"
        class="hover-tint cursor-pointer flex min-h-16 w-full transition-colors duration-250 flex-col items-center justify-center gap-0.5 rounded-lg border px-0 py-1 text-sm text-foreground"
        :class="[
          d.date === selected
            ? 'border-2 border-foreground'
            : d.isToday
              ? 'border border-border-strong'
              : 'border-border',
          d.isToday && 'font-semibold',
        ]"
        @click="emit('select', d.date)"
      >
        <span class="text-xs uppercase">{{ d.letter }}</span>
        <span class="text-base">{{ d.num }}</span>
        <DayDot :mark="d.mark" :icon="d.icon" />
        <span class="sr-only">{{ textOf(d) }}</span>
      </button>
    </li>
  </ul>
</template>
