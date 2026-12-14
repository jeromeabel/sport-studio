<script setup lang="ts">
import { computed } from "vue";
import { heldExtraText, heldWeekText, type HeldWeek } from "../../domain/held";

/**
 * Cap de la semaine (lot 14e) : un fait, sans relance ni félicitation ; à 4 sur 4 rien ne change.
 * Le compte prévu vient du programme ; sans prévu, le titre dit les jours tenus seuls. La barre répète le texte, elle est muette pour la synthèse.
 */
const props = defineProps<{ week: HeldWeek; monthText: string }>();

const title = computed(() => heldWeekText(props.week));
const extra = computed(() => heldExtraText(props.week));
</script>

<template>
  <section data-testid="week-cap" aria-label="Cette semaine" class="flex flex-col gap-2">
    <p class="flex flex-wrap items-baseline justify-between gap-x-4">
      <span data-testid="cap-title" class="font-semibold">{{ title }}</span>
      <span data-testid="cap-month" class="text-sm text-muted-foreground">{{ monthText }}</span>
    </p>
    <div v-if="week.planned !== null" class="flex gap-1.5" aria-hidden="true">
      <span
        v-for="i in week.planned"
        :key="i"
        data-testid="cap-segment"
        :data-held="i <= week.held || undefined"
        class="h-1.5 flex-1 rounded-full border"
        :class="i <= week.held ? 'border-foreground bg-foreground' : 'border-muted-foreground'"
      />
    </div>
    <p v-if="extra" data-testid="cap-extra" class="text-sm text-muted-foreground">{{ extra }}</p>
  </section>
</template>
