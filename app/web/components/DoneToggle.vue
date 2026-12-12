<script setup lang="ts">
withDefaults(defineProps<{ done: boolean; label?: string; name: string }>(), { label: "Fait" });
const emit = defineEmits<{ toggle: [] }>();
</script>

<template>
  <button
    type="button"
    :aria-pressed="done"
    :aria-label="`${label} : ${name}`"
    class="min-h-12 min-w-16 shrink-0 rounded-lg border border-border-strong px-3 text-base transition-colors duration-(--duration-state)"
    :class="done ? 'bg-foreground text-background font-semibold' : 'bg-transparent text-foreground'"
    @click="emit('toggle')"
  >
    {{ label }}
  </button>
</template>
