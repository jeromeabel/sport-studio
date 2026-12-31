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
    aujourd'hui = jour en gras, tuile pleine à l'accent s'il est choisi, sinon contour à l'accent
    (jamais l'accent contre la tuile inversée : trop peu de contraste). Une puce dit toujours « il y a
    quelque chose ici ».
    Même largeur que la carte du jour (retour du 2026-12-14) : à 360 px une tuile fait 45 px de large
    sur 80 px de haut ((328 − 6 × 2) / 7), 48 px dès 380 px d'écran.
  -->
  <ul data-testid="week-strip" class="grid grid-cols-7 gap-0.5">
    <li v-for="d in days" :key="d.date">
      <button
        type="button"
        :data-testid="`day-${d.key}`"
        :aria-current="d.date === selected ? 'page' : d.isToday ? 'date' : undefined"
        class="relative flex min-h-20 w-full cursor-pointer flex-col items-center justify-center rounded-2xl border-2 px-0 py-1 transition-colors duration-(--duration-state)"
        :class="[
          d.date !== selected
            ? 'hover-tint bg-surface text-foreground'
            : d.isToday
              ? 'bg-accent text-accent-foreground'
              : 'bg-select text-select-foreground',
          d.isToday ? 'border-accent font-semibold' : 'border-transparent',
        ]"
        @click="emit('select', d.date)"
      >
        <span class="text-base leading-6 font-semibold">{{ String(d.num).padStart(2, "0") }}</span>
        <span
          data-testid="day-key"
          class="text-xs uppercase"
          :class="[
            d.isToday ? 'font-bold' : '',
            d.date === selected || d.isToday ? '' : 'text-muted-foreground',
          ]"
          >{{ d.key }}</span
        >
        <DayDot
          class="mt-1"
          :mark="d.mark"
          :icon="d.icon"
          :on="d.date !== selected ? undefined : d.isToday ? 'accent' : 'select'"
        />
        <span class="sr-only">{{ textOf(d) }}</span>
      </button>
    </li>
  </ul>
</template>
