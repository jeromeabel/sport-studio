<script lang="ts">
import type { Mark } from "../../domain/calendar";

/** Textes des marques, pour les lecteurs d'écran (bande de la semaine, calendrier). */
export const MARK_TEXT: Record<Mark, string> = {
  done: "fait",
  planned: "prévu",
  dropped: "pas ce jour-là",
  none: "libre",
};
</script>

<script setup lang="ts">
import type { Component } from "vue";

/**
 * Pastille d'un jour : icône de type dans un rond. Fait = plein (inversion), prévu = contour,
 * pas ce jour-là = contour tireté, libre = rien de visible. Décorative : le texte est ailleurs.
 */
defineProps<{ mark: Mark; icon: Component | null; small?: boolean }>();
</script>

<template>
  <span
    :data-mark="mark"
    class="flex shrink-0 items-center justify-center rounded-full"
    :class="{
      'size-6': !small,
      'size-3.5': small,
      'bg-foreground text-background': mark === 'done',
      'border-2 border-foreground text-foreground': mark === 'planned',
      'border-2 border-dashed border-muted-foreground text-muted-foreground': mark === 'dropped',
    }"
    aria-hidden="true"
  >
    <component :is="icon" v-if="icon && mark !== 'none'" class="size-3.5" />
  </span>
</template>
