<script setup lang="ts">
import { useSwipe } from "@vueuse/core";
import { computed, useTemplateRef, type Component } from "vue";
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

const props = defineProps<{
  days: StripDay[];
  selected: string;
  /** « Semaine du … » quand la bande montre une autre semaine que celle de la page. */
  label?: string | null;
}>();
/** Semaine sans rien de prévu ni de fait : tuiles basses, sans la ligne des marques. */
const bare = computed(() => props.days.every((d) => d.mark === "none"));
const emit = defineEmits<{ select: [date: string]; shift: [by: -1 | 1]; reset: [] }>();

const strip = useTemplateRef<HTMLElement>("strip");
useSwipe(strip, {
  onSwipeEnd(_e, direction) {
    if (direction === "left") emit("shift", 1);
    else if (direction === "right") emit("shift", -1);
  },
});
const STEPS = [
  { by: -1, text: "Semaine précédente", side: "focus:left-0" },
  { by: 1, text: "Semaine suivante", side: "focus:right-0" },
] as const;

const textOf = (d: StripDay): string =>
  d.isToday ? `${MARK_TEXT[d.mark]}, aujourd'hui` : MARK_TEXT[d.mark];
</script>

<template>
  <!--
    Tuiles (lot 14a) : numéro, jour en trois lettres, marque d'état. Jour choisi = tuile inversée ;
    aujourd'hui = jour en gras et point orange posé dans l'arrondi en haut à droite,
    le même orange que la tuile soit inversée ou non (`--plate-action`, ≥ 3:1 sur les deux) ; les
    textes gardent leur encre.
    Même largeur que la carte du jour (retour du 2026-12-14) : à 360 px une tuile fait 45 px de large
    sur 80 px de haut ((328 − 6 × 2) / 7), 48 px dès 380 px d'écran.
  -->
  <div class="relative flex flex-col gap-1">
    <div v-if="label" data-testid="week-label" class="flex min-h-12 items-center gap-2">
      <p class="flex-1 text-base font-semibold" aria-live="polite">{{ label }}</p>
      <button
        type="button"
        class="min-h-12 px-2 text-base underline underline-offset-4"
        @click="emit('reset')"
      >
        Revenir
      </button>
    </div>
    <ul ref="strip" data-testid="week-strip" class="grid touch-pan-y grid-cols-7 gap-0.5">
      <li v-for="d in days" :key="d.date">
        <button
          type="button"
          :data-testid="`day-${d.key}`"
          :aria-current="d.date === selected ? 'page' : d.isToday ? 'date' : undefined"
          class="relative flex w-full cursor-pointer flex-col items-center justify-center rounded-2xl px-0 py-1.5 transition-colors duration-(--duration-state)"
          :class="[
            bare ? 'min-h-14' : 'min-h-20',
            d.date === selected
              ? 'bg-select text-select-foreground'
              : 'hover-tint bg-surface text-foreground',
            d.isToday && 'font-semibold',
          ]"
          @click="emit('select', d.date)"
        >
          <span
            v-if="d.isToday"
            data-testid="today-dot"
            class="absolute top-1 right-2.5 size-1.5 rounded-full bg-(--plate-action)"
            aria-hidden="true"
          />
          <span class="text-base leading-6 font-semibold">{{
            String(d.num).padStart(2, "0")
          }}</span>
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
            v-if="!bare"
            class="mt-1"
            :mark="d.mark"
            :icon="d.icon"
            :inverted="d.date === selected"
          />
          <span class="sr-only">{{ textOf(d) }}</span>
        </button>
      </li>
    </ul>
    <!-- Le glissement a son équivalent au clavier et au lecteur d'écran. -->
    <button
      v-for="s in STEPS"
      :key="s.by"
      type="button"
      class="sr-only focus:not-sr-only focus:absolute focus:bottom-0 focus:z-10 focus:min-h-12 focus:rounded-lg focus:bg-background focus:px-3"
      :class="s.side"
      @click="emit('shift', s.by)"
    >
      {{ s.text }}
    </button>
  </div>
</template>
