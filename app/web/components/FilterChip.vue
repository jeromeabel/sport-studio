<script setup lang="ts">
/** Puce de filtre : cible de 48 px, puce de 36 ; choisie, elle s'inverse. */
defineProps<{ pressed: boolean }>();
</script>

<template>
  <button
    type="button"
    :aria-pressed="pressed"
    class="group/chip flex min-h-12 shrink-0 items-center border-0 bg-transparent p-0"
  >
    <span
      class="flex h-9 items-center gap-2 rounded-full border border-border-strong px-3.5 group-aria-pressed/chip:border-foreground group-aria-pressed/chip:bg-foreground group-aria-pressed/chip:font-semibold group-aria-pressed/chip:text-background"
    >
      <slot />
    </span>
  </button>
</template>
