<script setup lang="ts">
import { ChevronDown } from "@lucide/vue";

/** Partie repliée du bureau : son titre, et sur la même ligne ce qu'elle contient. */
defineProps<{ title: string; summary: string }>();
</script>

<template>
  <details class="group border-t border-border">
    <summary class="flex min-h-12 cursor-pointer items-center gap-3 px-1 marker:content-none">
      <span class="shrink-0 text-base font-bold">{{ title }}</span>
      <span class="min-w-0 flex-1 truncate text-sm text-muted-foreground" data-testid="fold-line">{{
        summary
      }}</span>
      <ChevronDown class="size-5 shrink-0 group-open:rotate-180" aria-hidden="true" />
    </summary>
    <div class="px-1 pt-1 pb-6"><slot /></div>
  </details>
</template>
