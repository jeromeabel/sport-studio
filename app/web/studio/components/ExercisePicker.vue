<script setup lang="ts">
import { computed, ref } from "vue";
import type { Exercise } from "../../../domain/schema";
import { stripAccents } from "../text";

/** Sélecteur d'exercice du catalogue, avec recherche (nom, slug, zone). */
const props = defineProps<{ exercises: Exercise[] }>();
const emit = defineEmits<{ pick: [Exercise]; close: [] }>();

const query = ref("");
const normalize = (s: string) => stripAccents(s).toLowerCase();

const shown = computed(() => {
  const q = normalize(query.value.trim());
  return [...props.exercises]
    .sort((a, b) => a.name.localeCompare(b.name, "fr"))
    .filter((e) => q === "" || normalize([e.name, e.slug, ...e.zones].join(" ")).includes(q));
});
</script>

<template>
  <div class="flex flex-col gap-2 border border-border p-3" data-testid="exercise-picker">
    <div class="flex gap-2">
      <input
        v-model="query"
        type="search"
        data-field="search"
        aria-label="Rechercher un exercice"
        placeholder="Rechercher (nom, slug, zone)"
        class="min-w-0 flex-1 rounded-md border border-border bg-background px-2 py-1"
      />
      <button type="button" class="text-sm underline underline-offset-4" @click="emit('close')">
        Fermer
      </button>
    </div>
    <p v-if="shown.length === 0" class="text-sm text-muted-foreground">Aucun exercice.</p>
    <ul class="flex max-h-64 flex-col overflow-y-auto">
      <li v-for="e in shown" :key="e.slug">
        <button
          type="button"
          :data-pick="e.slug"
          class="w-full rounded-md px-2 py-1 text-left hover:bg-surface"
          @click="emit('pick', e)"
        >
          {{ e.name }}
          <span class="text-sm text-muted-foreground">
            {{ e.slug }}<template v-if="e.zones.length"> · {{ e.zones.join(", ") }}</template>
          </span>
        </button>
      </li>
    </ul>
  </div>
</template>
