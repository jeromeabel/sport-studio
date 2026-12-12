<script setup lang="ts">
import { computed } from "vue";
import type { WeekCap } from "../../domain/calendar";
import { capText } from "../../domain/held";

/**
 * Cap de la semaine (lot 14e) : un fait, sans relance ni félicitation ; à 4 sur 4 rien ne change.
 * Le compte prévu vient du programme. La barre répète le texte, elle est muette pour la synthèse.
 */
const props = defineProps<{ cap: WeekCap; monthText: string }>();

const title = computed(() => `${capText(props.cap)} prévu${props.cap.planned > 1 ? "s" : ""}`);
</script>

<template>
  <section data-testid="week-cap" aria-label="Cette semaine" class="flex flex-col gap-2">
    <p class="flex flex-wrap items-baseline justify-between gap-x-4">
      <span data-testid="cap-title" class="font-semibold">{{ title }}</span>
      <span data-testid="cap-month" class="text-sm text-muted-foreground">{{ monthText }}</span>
    </p>
    <div class="flex gap-1.5" aria-hidden="true">
      <span
        v-for="i in cap.planned"
        :key="i"
        data-testid="cap-segment"
        :data-held="i <= cap.held || undefined"
        class="h-1.5 flex-1 rounded-full border"
        :class="i <= cap.held ? 'border-foreground bg-foreground' : 'border-muted-foreground'"
      />
    </div>
    <p v-if="cap.extra" data-testid="cap-extra" class="text-sm text-muted-foreground">
      Et {{ cap.extra }} jour{{ cap.extra > 1 ? "s" : "" }} en plus
    </p>
  </section>
</template>
