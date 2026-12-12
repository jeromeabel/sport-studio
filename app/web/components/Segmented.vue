<script setup lang="ts">
defineProps<{ options: { id: string; label: string }[]; modelValue: string }>();
const emit = defineEmits<{ "update:modelValue": [id: string] }>();
</script>

<template>
  <div class="flex self-start rounded-lg border border-border-strong p-0.5" role="group">
    <button
      v-for="o in options"
      :key="o.id"
      type="button"
      :data-testid="`seg-${o.id}`"
      :aria-pressed="modelValue === o.id"
      class="min-h-12 min-w-20 rounded-md px-3 text-base transition-colors duration-(--duration-state)"
      :class="
        modelValue === o.id ? 'bg-foreground text-background font-semibold' : 'text-foreground'
      "
      @click="emit('update:modelValue', o.id)"
    >
      {{ o.label }}
    </button>
  </div>
</template>
