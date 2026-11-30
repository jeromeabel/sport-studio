<script setup lang="ts">
import type { Component } from "vue";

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

const MARK_TEXT: Record<StripDay["mark"], string> = {
  done: "fait",
  planned: "prévu",
  dropped: "pas ce jour-là",
  none: "libre",
};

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
        :aria-pressed="d.date === selected"
        :aria-current="d.isToday ? 'date' : undefined"
        class="flex min-h-16 w-full transition-colors duration-250 flex-col items-center justify-center gap-0.5 rounded-lg border px-0 py-1 text-sm text-foreground aria-pressed:bg-secondary aria-pressed:font-semibold"
        :class="d.isToday ? 'border-2 border-foreground' : 'border-border'"
        @click="emit('select', d.date)"
      >
        <span class="text-xs uppercase">{{ d.letter }}</span>
        <span class="text-base">{{ d.num }}</span>
        <component :is="d.icon" v-if="d.icon" class="size-4" aria-hidden="true" />
        <span
          :data-mark="d.mark"
          class="size-3 rounded-full"
          :class="{
            'bg-foreground': d.mark === 'done',
            'border-2 border-foreground': d.mark === 'planned',
            'border-2 border-dashed border-muted-foreground': d.mark === 'dropped',
          }"
          aria-hidden="true"
        />
        <span class="sr-only">{{ textOf(d) }}</span>
      </button>
    </li>
  </ul>
</template>
