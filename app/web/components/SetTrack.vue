<script setup lang="ts">
import { Check } from "@lucide/vue";
import type { SetState } from "../../domain/player-view";

/**
 * Les passages d'un exercice (séries, côtés, tours) : coché = fait, contour = en cours, éteint = à
 * faire, coché et entouré = déjà fait et refait. Hauteur fixe ; plus étroit au-delà de cinq.
 * Le lecteur d'écran a l'annonce du segment ; ici, un résumé en texte.
 */
defineProps<{
  states: SetState[];
  /** Deux passages par série (gauche, droite) : un peu d'air entre deux séries. */
  paired?: boolean;
}>();
</script>

<template>
  <span
    class="flex h-5.5 items-center justify-center"
    :class="states.length > 5 ? 'gap-1' : 'gap-1.5'"
    role="img"
    :aria-label="`${states.filter((s) => s === 'done' || s === 'redo').length} faits sur ${states.length}`"
    data-testid="set-track"
  >
    <span
      v-for="(s, i) in states"
      :key="i"
      :data-state="s"
      class="flex h-5.5 items-center justify-center rounded-full"
      :class="[
        states.length > 5 ? 'w-6' : 'w-8',
        paired && i > 0 && i % 2 === 0 ? 'ml-1.5' : '',
        {
          'bg-timer-ring text-player-panel': s === 'done' || s === 'redo',
          'outline-2 outline-offset-2 outline-player-panel-foreground': s === 'redo',
          'border-2 border-timer-ring': s === 'now',
          'bg-timer-ring-track': s === 'todo',
        },
      ]"
    >
      <Check v-if="s === 'done' || s === 'redo'" class="size-3.5" :stroke-width="4" />
    </span>
  </span>
</template>
