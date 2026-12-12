<script setup lang="ts">
import type { SeanceFact } from "../../domain/seance-facts";

/** Tuiles de faits d'une séance (durée, exercices, matériel) : valeur en gras, libellé dessous. */
defineProps<{ facts: SeanceFact[] }>();
</script>

<template>
  <dl v-if="facts.length > 0" data-testid="facts" class="grid grid-cols-3 gap-2">
    <div
      v-for="f in facts"
      :key="f.id"
      :data-testid="`fact-${f.id}`"
      class="flex min-w-0 flex-col-reverse gap-0.5 rounded-xl bg-surface p-3"
    >
      <dt class="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
        {{ f.label }}
      </dt>
      <dd class="truncate text-base font-bold">{{ f.value }}</dd>
    </div>
  </dl>
</template>
