<script setup lang="ts">
import PalierPlate from "./PalierPlate.vue";

/**
 * Contenu d'une ligne de niveau (lot 20) : rang, vignette, texte entier, ligne d'aide. Les niveaux
 * se lisent de haut en bas, du plus simple au plus dur. Le contour et le geste sont à l'appelant.
 */
defineProps<{ rank?: number; image: string | null; text: string; sub?: string }>();
</script>

<template>
  <span
    v-if="rank !== undefined"
    data-testid="level-rank"
    class="w-5 shrink-0 text-center text-base font-semibold text-muted-foreground tabular-nums"
    >{{ rank }}</span
  >
  <PalierPlate v-if="image" :image="image" :text="text" class="w-20 shrink-0" />
  <span class="min-w-0 flex-1 text-left">
    <span class="block text-base leading-tight font-semibold">{{ text }}</span>
    <span v-if="sub" class="block text-sm text-muted-foreground">{{ sub }}</span>
  </span>
</template>
