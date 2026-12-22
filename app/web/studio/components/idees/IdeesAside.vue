<script setup lang="ts">
import { computed, ref, toRaw, watch } from "vue";
import { useRoute } from "vue-router";
import { useDesk } from "../../desk";
import { useIdeas } from "../../idea-actions";
import { useStudioStore } from "../../store";
import ExerciseShelf from "../desk/ExerciseShelf.vue";
import ProgrammeShelf from "../programme/ProgrammeShelf.vue";
import IdeaWhy from "./IdeaWhy.vue";

/** Colonne de droite des idées : « Pourquoi », et de quoi retoucher ce que le coach propose. */
const store = useStudioStore();
const ideas = useIdeas();
const desk = useDesk();
const route = useRoute();
const slug = computed(() => String(route.params.slug ?? ""));
const note = computed(() =>
  store.state ? (toRaw(store.state).propositions.find((n) => n.slug === slug.value) ?? null) : null,
);
const kind = computed(() => ideas.kindOf(slug.value));
const more = computed(() =>
  kind.value === "seance" ? "Exercices" : kind.value === "programme" ? "Séances" : null,
);
const tab = ref<"why" | "more">("why");
watch(slug, () => (tab.value = "why"));
// « Remplacer » montre les exercices, puis les raisons reviennent.
watch(
  () => desk.replacing !== null,
  (on, before) => {
    if (on) tab.value = "more";
    else if (before) tab.value = "why";
  },
  { immediate: true },
);
</script>

<template>
  <div class="flex min-h-0 flex-1 flex-col">
    <div class="flex h-12 shrink-0 items-center pr-11 pl-3.5">
      <div v-if="more" role="group" aria-label="Colonne de droite" class="flex gap-1">
        <button
          v-for="t in [
            { id: 'why' as const, label: 'Pourquoi' },
            { id: 'more' as const, label: more },
          ]"
          :key="t.id"
          type="button"
          class="min-h-9 rounded-lg px-3 text-sm font-semibold"
          :class="
            tab === t.id
              ? 'bg-select text-select-foreground'
              : 'text-muted-foreground hover:bg-surface-2'
          "
          :aria-pressed="tab === t.id"
          :data-tab="t.id"
          @click="tab = t.id"
        >
          {{ t.label }}
        </button>
      </div>
    </div>
    <div v-if="tab === 'more' && more" class="flex min-h-0 flex-1 flex-col">
      <ExerciseShelf v-if="kind === 'seance'" />
      <ProgrammeShelf v-else />
    </div>
    <div
      v-else
      class="min-h-0 flex-1 overflow-y-auto px-3 pt-4 pb-8 [scrollbar-gutter:stable]"
      data-testid="idea-aside"
    >
      <IdeaWhy v-if="note && more" :key="slug" :note="note" />
      <p v-else-if="kind" class="px-1 text-sm text-muted-foreground">
        Réponds ligne par ligne, au centre.
      </p>
      <div id="studio-aside" class="-mx-3" />
    </div>
  </div>
</template>
