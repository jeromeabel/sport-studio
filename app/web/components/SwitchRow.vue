<script setup lang="ts">
/**
 * Rangée de réglage à bascule : toute la rangée est la cible (≥ 48 px), l'état se lit à droite
 * (« Oui » / « Non » et l'interrupteur). Allumé = inversion, jamais de vert.
 */
defineProps<{
  label: string;
  /** Sous-titre sous le libellé. */
  hint?: string;
  modelValue: boolean;
  disabled?: boolean;
  indent?: boolean;
}>();
const emit = defineEmits<{ "update:modelValue": [on: boolean] }>();
</script>

<template>
  <button
    type="button"
    role="switch"
    :aria-checked="modelValue"
    :disabled="disabled"
    class="hover-tint flex min-h-14 w-full items-center gap-3 px-4 py-2 text-left disabled:opacity-50"
    :class="{ 'pl-8': indent }"
    @click="emit('update:modelValue', !modelValue)"
  >
    <span class="min-w-0 flex-1">
      {{ label }}
      <span v-if="hint" class="block text-sm text-muted-foreground">{{ hint }}</span>
    </span>
    <span class="text-sm text-muted-foreground" aria-hidden="true">{{
      modelValue ? "Oui" : "Non"
    }}</span>
    <span
      class="flex h-7 w-12 shrink-0 items-center rounded-full border p-0.5 transition-colors duration-(--duration-state)"
      :class="
        modelValue ? 'border-foreground bg-foreground' : 'border-border-strong bg-transparent'
      "
      aria-hidden="true"
    >
      <span
        class="size-5 rounded-full transition-transform duration-(--duration-state)"
        :class="modelValue ? 'translate-x-5 bg-background' : 'bg-muted-foreground'"
      />
    </span>
  </button>
</template>
