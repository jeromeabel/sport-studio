<script setup lang="ts">
import CoachBadge from "./CoachBadge.vue";

/** Réponse du coach sous une note, dans une bulle ; `stale` = la note a changé depuis. */
defineProps<{ text: string; stale: boolean }>();
</script>

<template>
  <div data-testid="coach-reponse" class="flex items-start gap-2.5">
    <CoachBadge />
    <div class="min-w-0 flex-1 rounded-2xl rounded-tl-[4px] bg-surface-2 px-3.5 py-2.5">
      <span class="sr-only">Réponse du coach</span>
      <p v-if="stale" class="text-sm text-muted-foreground">Avant ta modification</p>
      <p class="text-base whitespace-pre-line">{{ text }}</p>
    </div>
  </div>
</template>
