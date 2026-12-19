<script setup lang="ts">
import type { Component } from "vue";
import { RouterLink, type RouteLocationRaw } from "vue-router";
import { ChevronRight, Circle } from "@lucide/vue";
import { Button } from "@/components/ui/button";

/**
 * Pause (séance `quick`) : rangée à contour comme `DayRow`, titre-lien, ligne de détail
 * (« 5 min · 2 aujourd'hui »). `play` (lot 14b) : la rangée finit par une flèche et ouvre la fiche
 * (« Commencer » ou « Fait »). Pause sans étape : « Fait » en un tap si `interactive`.
 */
defineProps<{
  title: string;
  icon: Component;
  label: string;
  interactive: boolean;
  to: RouteLocationRaw;
  play?: boolean;
}>();
const emit = defineEmits<{ done: [] }>();
</script>

<template>
  <div
    class="flex min-h-16 flex-wrap items-center gap-x-3 gap-y-1 rounded-2xl border border-border px-3 py-1.5"
  >
    <component :is="icon" class="size-8 shrink-0" aria-hidden="true" />
    <RouterLink :to="to" class="flex min-h-12 min-w-[12ch] flex-1 items-center gap-2">
      <div class="min-w-0 flex-1">
        <span class="line-clamp-2 text-lg leading-tight font-semibold">{{ title }}</span>
        <span data-testid="row-sub" class="block text-sm text-muted-foreground">{{ label }}</span>
      </div>
      <ChevronRight
        v-if="play"
        data-testid="row-open"
        class="mx-2 size-6 shrink-0"
        aria-hidden="true"
      />
    </RouterLink>
    <Button
      v-if="interactive && !play"
      type="button"
      variant="outline"
      size="xl"
      class="min-w-16"
      @click="emit('done')"
    >
      <Circle class="size-5" aria-hidden="true" />
      Fait
    </Button>
  </div>
</template>
