<script setup lang="ts">
import { useEventListener, useSwipe } from "@vueuse/core";
import { ChevronLeft, ChevronRight } from "@lucide/vue";
import { computed, ref, useTemplateRef, watch, type Component } from "vue";
import { Button } from "@/components/ui/button";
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
  /** « 14 – 20 déc. » : la semaine montrée, toujours affichée. */
  range: string;
  /** « Cette semaine », « Semaine prochaine »… */
  relation: string;
}>();
const emit = defineEmits<{ select: [date: string]; shift: [by: -1 | 1] }>();

const strip = useTemplateRef<HTMLElement>("strip");
const touching = ref(false);
/** Décalage du doigt au moment du lâcher : le glissement part de là. */
let released = 0;

const { lengthX, lengthY } = useSwipe(strip, {
  onSwipeStart: () => void (touching.value = true),
  onSwipeEnd(_e, direction) {
    released = drag.value;
    // Lâché avant de changer de semaine : la nouvelle bande ne naît pas sous le doigt.
    touching.value = false;
    if (direction === "left") emit("shift", 1);
    else if (direction === "right") emit("shift", -1);
  },
});
/** La bande suit le doigt ; un défilement vertical ne la bouge pas. */
const drag = computed(() =>
  touching.value && Math.abs(lengthX.value) > Math.abs(lengthY.value) ? -lengthX.value : 0,
);
// Geste trop court : `onSwipeEnd` n'est pas appelé. Posé après `useSwipe`, qui lit encore `drag`.
useEventListener(strip, ["touchend", "touchcancel"], () => void (touching.value = false));

/**
 * Sens et départ du glissement, quelle que soit la cause (doigt, flèche, onglet Accueil). Écrits dans
 * le DOM avant le rendu : Vue mesure la bande qui part avant de mettre à jour le style du parent.
 */
watch(
  () => props.days[0]?.date ?? "",
  (now, before) => {
    strip.value?.style.setProperty("--by", now > before ? "1" : "-1");
    strip.value?.style.setProperty("--from", `${released}px`);
    released = 0;
  },
);

const textOf = (d: StripDay): string =>
  d.isToday ? `${MARK_TEXT[d.mark]}, aujourd'hui` : MARK_TEXT[d.mark];
</script>

<template>
  <!--
    Tuiles (lot 14a) : numéro, jour en trois lettres, marque d'état. Jour choisi = tuile inversée ;
    aujourd'hui = jour en gras et point orange posé dans l'arrondi en haut à droite,
    la couleur du texte de la tuile, inversée ou non ; les
    textes gardent leur encre.
    Même largeur que la carte du jour (retour du 2026-12-14) : à 360 px une tuile fait 45 px de large
    sur 80 px de haut ((328 − 6 × 2) / 7), 48 px dès 380 px d'écran.
  -->
  <div class="flex flex-col gap-1">
    <!-- Toujours là, toujours de la même hauteur : feuilleter ne déplace rien. -->
    <div data-testid="week-nav" class="flex h-12 items-center">
      <Button
        type="button"
        variant="ghost"
        size="icon"
        class="size-12 shrink-0"
        data-testid="week-prev"
        @click="emit('shift', -1)"
      >
        <ChevronLeft class="size-6" aria-hidden="true" />
        <span class="sr-only">Semaine précédente</span>
      </Button>
      <div class="min-w-0 flex-1 text-center whitespace-nowrap" aria-live="polite">
        <p class="text-base leading-6 font-semibold">{{ range }}</p>
        <p class="text-sm leading-5 text-muted-foreground">{{ relation }}</p>
      </div>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        class="size-12 shrink-0"
        data-testid="week-next"
        @click="emit('shift', 1)"
      >
        <ChevronRight class="size-6" aria-hidden="true" />
        <span class="sr-only">Semaine suivante</span>
      </Button>
    </div>
    <!-- L'ancienne et la nouvelle semaine glissent ensemble, dans la même case. -->
    <div
      ref="strip"
      class="grid touch-pan-y overflow-hidden rounded-2xl"
      :style="{ '--drag': `${drag}px` }"
    >
      <Transition name="week">
        <ul
          :key="days[0]?.date"
          data-testid="week-strip"
          class="week col-start-1 row-start-1 grid grid-cols-7 gap-0.5"
          :class="{ held: drag !== 0 }"
        >
          <li v-for="d in days" :key="d.date">
            <button
              type="button"
              :data-testid="`day-${d.key}`"
              :aria-current="d.date === selected ? 'page' : d.isToday ? 'date' : undefined"
              class="relative flex min-h-20 w-full cursor-pointer flex-col items-center justify-center rounded-2xl px-0 py-1.5 transition-colors duration-(--duration-state)"
              :class="[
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
                class="absolute top-1 right-2.5 size-1.5 rounded-full bg-current"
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
              <DayDot class="mt-1" :mark="d.mark" :icon="d.icon" :inverted="d.date === selected" />
              <span class="sr-only">{{ textOf(d) }}</span>
            </button>
          </li>
        </ul>
      </Transition>
    </div>
  </div>
</template>

<style scoped>
.week {
  transform: translateX(var(--drag));
  transition: transform 280ms var(--ease-state);
}
/* Sous le doigt : sans retard. La bande qui part garde `held` (Vue ne la met plus à jour) : elle glisse. */
.week.held:not(.week-leave-active) {
  transition: none;
}
.week-leave-active {
  pointer-events: none;
}
.week-enter-from {
  transform: translateX(calc(var(--by) * 100% + var(--from)));
}
.week-leave-from {
  transform: translateX(var(--from));
}
.week-leave-to {
  transform: translateX(calc(var(--by) * -100%));
}
</style>
