<script setup lang="ts">
import { ChevronDown } from "@lucide/vue";

/** « En plus, si tu veux » : replié d'office, le compte dit ce qu'il contient (lot 24). */
defineProps<{ count: number }>();
</script>

<template>
  <details class="group rounded-2xl bg-surface" data-testid="extra-fold">
    <summary
      class="hover-tint flex min-h-12 cursor-pointer list-none items-center gap-3 rounded-2xl px-4 py-3 [&::-webkit-details-marker]:hidden"
    >
      <span class="flex-1 text-base font-semibold">En plus, si tu veux · {{ count }}</span>
      <ChevronDown
        class="size-5 shrink-0 transition-transform group-open:rotate-180"
        aria-hidden="true"
      />
    </summary>
    <div class="flex flex-col gap-2 px-3 pt-1 pb-3">
      <slot />
    </div>
  </details>
</template>
