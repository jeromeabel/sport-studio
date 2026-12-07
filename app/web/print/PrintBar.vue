<script setup lang="ts">
import { useBack } from "../composables/useBack";
withDefaults(
  defineProps<{
    label: string;
    options: { value: string; text: string }[];
    selected: string | null;
    /** Faux : rien à envoyer à l'imprimante, le bouton disparaît. */
    printable?: boolean;
  }>(),
  { printable: true },
);
defineEmits<{ select: [value: string] }>();
const print = () => window.print();
const { label: backLabel, to: backTo, go } = useBack({ name: "settings-print" });
</script>

<template>
  <nav class="print:hidden flex flex-wrap items-center gap-3 border-b border-border p-3">
    <RouterLink
      :to="backTo"
      data-testid="back"
      class="inline-flex min-h-12 items-center px-3 underline"
      @click.prevent="go"
    >
      {{ backLabel }}
    </RouterLink>
    <label v-if="options.length" class="flex items-center gap-2">
      {{ label }}
      <select
        class="min-h-12 rounded-md border border-border bg-surface px-2"
        :value="selected ?? ''"
        data-testid="print-select"
        @change="$emit('select', ($event.target as HTMLSelectElement).value)"
      >
        <option v-for="o in options" :key="o.value" :value="o.value">{{ o.text }}</option>
      </select>
    </label>
    <slot />
    <button
      v-if="printable"
      type="button"
      class="min-h-12 rounded-md bg-primary px-4 font-semibold text-primary-foreground"
      data-testid="print-button"
      @click="print"
    >
      Imprimer
    </button>
  </nav>
</template>
