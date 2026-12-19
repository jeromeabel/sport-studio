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
/** `inverted` : posée sur une tuile inversée (jour choisi de la bande), les encres s'échangent. */
defineProps<{
  mark: Mark;
  icon: Component | null;
  small?: boolean;
  large?: boolean;
  inverted?: boolean;
}>();
</script>

<template>
  <span
    :data-mark="mark"
    class="flex shrink-0 items-center justify-center rounded-full"
    :class="{
      'size-6': !small && !large,
      'size-8': large,
      'size-3.5': small,
      'bg-foreground text-background': mark === 'done' && !inverted,
      'border-2 border-foreground text-foreground': mark === 'planned' && !inverted,
      'border-2 border-dashed border-muted-foreground text-muted-foreground':
        mark === 'dropped' && !inverted,
      'bg-select-foreground text-select': mark === 'done' && inverted,
      'border-2 border-select-foreground text-select-foreground': mark === 'planned' && inverted,
      'border-2 border-dashed border-select-foreground text-select-foreground':
        mark === 'dropped' && inverted,
    }"
    aria-hidden="true"
  >
    <component :is="icon" v-if="icon && mark !== 'none'" :class="large ? 'size-4' : 'size-3.5'" />
  </span>
</template>
