<script setup lang="ts">
import { MessageSquare } from "@lucide/vue";

/** Le signe du coach (lot 20), le même partout : une bulle sur un disque d'accent. */
defineProps<{ small?: boolean }>();
</script>

<template>
  <span
    data-testid="coach-badge"
    class="flex shrink-0 items-center justify-center rounded-full bg-accent text-accent-foreground"
    :class="small ? 'size-7' : 'size-8'"
  >
    <MessageSquare :class="small ? 'size-4' : 'size-[18px]'" aria-hidden="true" />
  </span>
</template>
