<script setup lang="ts">
import { RouterLink, type RouteLocationRaw } from "vue-router";
import { ChevronRight } from "@lucide/vue";

/**
 * Tuile de Progrès (lot 20) : un titre, un fait en grand, une ligne, une barre en tirets. Toute la
 * tuile mène à la page. Sur papier (`plate`), l'encre ne change pas avec le thème.
 */
defineProps<{
  to: RouteLocationRaw;
  title: string;
  main: string;
  sub?: string;
  steps?: { on: number; total: number };
  plate?: boolean;
}>();
</script>

<template>
  <RouterLink
    :to="to"
    class="flex min-h-40 min-w-0 flex-col rounded-3xl p-4"
    :class="plate ? 'plate' : 'hover-tint bg-surface'"
  >
    <span class="flex items-center justify-between gap-1 text-base">
      {{ title }}
      <ChevronRight class="size-5 shrink-0" aria-hidden="true" />
    </span>
    <span
      data-testid="tile-main"
      class="mt-auto line-clamp-3 pt-3 text-xl font-bold hyphens-auto"
      >{{ main }}</span
    >
    <span v-if="sub" data-testid="tile-sub" class="text-sm text-muted-foreground">{{ sub }}</span>
    <span v-if="steps" class="mt-3 flex gap-1" aria-hidden="true">
      <i
        v-for="n in steps.total"
        :key="n"
        data-testid="tile-step"
        :data-on="n <= steps.on"
        class="h-1.5 flex-1 rounded-full"
        :class="n <= steps.on ? 'bg-foreground' : 'bg-foreground/20'"
      />
    </span>
  </RouterLink>
</template>
