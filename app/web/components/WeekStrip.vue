<script setup lang="ts">
import { ArrowRight, Check, Circle, Minus, Moon } from "@lucide/vue";
import type { DayStatus } from "../../domain/week";

export type StripDay = {
  key: string;
  date: string;
  letter: string;
  num: number;
  status: DayStatus;
  isToday: boolean;
};

defineProps<{ days: StripDay[]; selected: string }>();
const emit = defineEmits<{ select: [date: string] }>();

const STATUS_TEXT: Record<DayStatus, string> = {
  done: "tenu",
  missed: "pas fait",
  today: "aujourd'hui",
  upcoming: "à venir",
  rest: "repos",
  changed: "changé",
};
const STATUS_ICON = {
  done: Check,
  missed: Minus,
  today: Circle,
  upcoming: Circle,
  rest: Moon,
  changed: ArrowRight,
};

const textOf = (d: StripDay): string =>
  d.isToday && d.status !== "today"
    ? `${STATUS_TEXT[d.status]}, aujourd'hui`
    : STATUS_TEXT[d.status];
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
        class="flex min-h-16 w-full transition-colors duration-250 flex-col items-center justify-center gap-0.5 rounded-lg border px-0 py-1 text-sm aria-pressed:bg-secondary aria-pressed:font-semibold"
        :class="[
          d.isToday ? 'border-2 border-foreground' : 'border-border',
          d.status === 'missed' ? 'text-muted-foreground' : 'text-foreground',
        ]"
        @click="emit('select', d.date)"
      >
        <span class="text-xs uppercase">{{ d.letter }}</span>
        <span class="text-base">{{ d.num }}</span>
        <component
          :is="STATUS_ICON[d.status]"
          class="size-4"
          :class="d.status === 'done' ? 'stroke-3' : ''"
          aria-hidden="true"
        />
        <span class="sr-only">{{ textOf(d) }}</span>
      </button>
    </li>
  </ul>
</template>
