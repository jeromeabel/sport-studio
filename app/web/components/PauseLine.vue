<script setup lang="ts">
import type { Component } from "vue";
import { RouterLink, type RouteLocationRaw } from "vue-router";
import { ChevronRight } from "@lucide/vue";
import { Button } from "@/components/ui/button";

/**
 * Pause (séance `quick`) : rangée à contour comme `DayRow` (lot 14a), titre-lien, ligne de détail
 * (« 5 min · 2 aujourd'hui »), « Fait » si `interactive`.
 */
defineProps<{
  title: string;
  icon: Component;
  label: string;
  interactive: boolean;
  to: RouteLocationRaw;
}>();
const emit = defineEmits<{ done: [] }>();
</script>

<template>
  <div
    class="flex min-h-16 flex-wrap items-center gap-x-3 gap-y-1 rounded-2xl border border-border px-3 py-1.5"
  >
    <component :is="icon" class="size-8 shrink-0" aria-hidden="true" />
    <RouterLink :to="to" class="flex min-h-12 min-w-[12ch] flex-1 items-center gap-1">
      <div class="min-w-0">
        <span class="line-clamp-2 text-lg leading-tight font-semibold">{{ title }}</span>
        <span data-testid="row-sub" class="block text-sm text-muted-foreground">{{ label }}</span>
      </div>
      <ChevronRight class="size-5 shrink-0" aria-hidden="true" />
    </RouterLink>
    <Button
      v-if="interactive"
      type="button"
      variant="outline"
      size="xl"
      class="min-w-16 px-3 text-base"
      @click="emit('done')"
      >Fait</Button
    >
  </div>
</template>
