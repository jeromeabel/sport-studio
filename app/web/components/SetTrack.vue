<script setup lang="ts">
import { Check } from "@lucide/vue";
import type { SetState } from "../../domain/player-view";

/**
 * Les passages d'un exercice (séries, côtés) : coché = fait, contour = en cours, éteint = à faire.
 * Courts et séparés, pour ne pas se lire comme la barre du temps. Décor : le texte au-dessus le dit.
 */
defineProps<{ states: SetState[] }>();
</script>

<template>
  <span class="flex items-center justify-center gap-1.5" aria-hidden="true" data-testid="set-track">
    <span
      v-for="(s, i) in states"
      :key="i"
      :data-state="s"
      class="flex h-4 w-7 items-center justify-center rounded-full"
      :class="{
        'bg-timer-ring text-player-panel': s === 'done',
        'border-2 border-timer-ring': s === 'now',
        'bg-timer-ring-track': s === 'todo',
      }"
    >
      <Check v-if="s === 'done'" class="size-3" :stroke-width="4" />
    </span>
  </span>
</template>
