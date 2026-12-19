<script setup lang="ts">
import { Check } from "@lucide/vue";

/** Case à cocher d'une rangée : on coche, on décoche ; cible de 48 px, case de 32. */
withDefaults(
  defineProps<{
    done: boolean;
    label?: string;
    name: string;
    /** Sur une carte inversée (fond `foreground`) : couleurs de la case retournées. */
    inverted?: boolean;
  }>(),
  { label: "Fait" },
);
const emit = defineEmits<{ toggle: [] }>();
</script>

<template>
  <button
    type="button"
    :aria-pressed="done"
    :aria-label="`${label} : ${name}`"
    class="flex size-12 shrink-0 items-center justify-center border-0 bg-transparent p-0"
    @click="emit('toggle')"
  >
    <span
      class="flex size-8 items-center justify-center rounded-lg border-2 transition-colors duration-(--duration-state)"
      :class="
        !done
          ? 'border-border-strong'
          : inverted
            ? 'border-background bg-background text-foreground'
            : 'border-foreground bg-foreground text-background'
      "
      aria-hidden="true"
    >
      <Check v-if="done" class="size-5" />
    </span>
    <span class="sr-only">{{ label }}</span>
  </button>
</template>
