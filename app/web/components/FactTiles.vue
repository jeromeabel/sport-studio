<script setup lang="ts">
import type { SeanceFact } from "../../domain/seance-facts";

/** Tuiles de faits d'une séance (durée, exercices, matériel) : valeur en gras, libellé dessous. */
defineProps<{ facts: SeanceFact[] }>();
</script>

<template>
  <!-- Deux ou quatre faits : deux colonnes, jamais de colonne vide. -->
  <dl
    v-if="facts.length > 0"
    data-testid="facts"
    class="grid gap-2"
    :class="facts.length === 2 || facts.length === 4 ? 'grid-cols-2' : 'grid-cols-3'"
  >
    <div
      v-for="f in facts"
      :key="f.id"
      :data-testid="`fact-${f.id}`"
      class="flex min-w-0 flex-col-reverse gap-0.5 rounded-xl bg-surface p-3"
    >
      <dt class="section-label">
        {{ f.label }}
      </dt>
      <dd class="truncate text-base font-bold">{{ f.value }}</dd>
    </div>
  </dl>
</template>
