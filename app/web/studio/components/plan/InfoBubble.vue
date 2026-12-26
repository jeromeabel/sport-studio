<script setup lang="ts">
import { ref } from "vue";
import { useEventListener } from "@vueuse/core";

/** Une explication à la demande, à côté de ce qu'elle explique. Échap ne ferme qu'elle. */
defineProps<{ label: string }>();
const shown = ref(false);
useEventListener(
  window,
  "keydown",
  (e: KeyboardEvent) => {
    if (e.key !== "Escape" || !shown.value) return;
    e.preventDefault();
    shown.value = false;
  },
  { capture: true },
);
</script>

<template>
  <span class="relative inline-block align-middle">
    <button
      type="button"
      class="grid size-11 place-items-center rounded-full"
      :aria-label="label"
      :aria-expanded="shown"
      data-testid="info"
      @click="shown = !shown"
    >
      <span
        class="grid size-6 place-items-center rounded-full border border-border-strong text-sm font-bold"
        aria-hidden="true"
        >i</span
      >
    </button>
    <span role="status">
      <span
        v-if="shown"
        class="absolute -top-1.5 left-[2.9rem] z-10 w-80 max-w-[60vw] rounded-2xl bg-foreground px-4.5 py-3.5 text-sm font-normal text-background"
        data-testid="info-text"
        ><slot
      /></span>
    </span>
  </span>
</template>
