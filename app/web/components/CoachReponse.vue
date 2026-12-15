<script setup lang="ts">
import { shortDate } from "../../domain/home";

/** Réponse du coach sous une note ; `stale` = la note a changé depuis. */
defineProps<{ date: string; text: string; stale: boolean }>();
</script>

<template>
  <div data-testid="coach-reponse" class="flex flex-col gap-1 border-l-4 border-accent pl-3">
    <p class="section-label">
      Coach · {{ shortDate(date) }}<template v-if="stale"> · Avant ta modification</template>
    </p>
    <p class="text-base whitespace-pre-line">{{ text }}</p>
  </div>
</template>
