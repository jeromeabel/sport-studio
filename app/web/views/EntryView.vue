<script setup lang="ts">
import { computed, ref, toRaw } from "vue";
import { RouterLink, useRoute } from "vue-router";
import { ChevronLeft } from "@lucide/vue";
import { withNote } from "../../domain/gestures";
import { stepCounts, stepDetail, stepText } from "../../domain/journal-view";
import { Button } from "@/components/ui/button";
import NoteSheet from "@/components/NoteSheet.vue";
import { useAppStore } from "../stores/app";

/** Détail d'une séance faite : durée, douleur, comptes, note, puis les exercices. */
const store = useAppStore();
const route = useRoute();

const date = computed(() => String(route.params.date));
const entry = computed(() => {
  const e = store.journal.find((x) => x.id === String(route.params.id));
  return e?.kind === "seance" ? e : undefined;
});
const title = computed(
  () =>
    store.bundle?.seances.find((s) => s.slug === entry.value?.seance)?.title ?? entry.value?.seance,
);
const minutes = (sec: number) => `${Math.max(1, Math.round(sec / 60))} min`;
/** « 40 min · douleur 2/10 · 2 faites » ; sans étape, pas de « 0 faite ». */
const summary = computed(() => {
  const e = entry.value;
  if (!e) return "";
  return [
    minutes(e.durationSec),
    e.pain !== undefined ? `douleur ${e.pain}/10` : null,
    e.steps.length > 0 ? stepCounts(e.steps) : null,
  ]
    .filter((x) => x !== null)
    .join(" · ");
});

const noteOpen = ref(false);
let busy = false;
async function saveNote(n: { note: string; pain?: number }): Promise<void> {
  const e = entry.value && toRaw(entry.value); // IndexedDB ne clone pas un proxy
  if (!e || busy) return;
  busy = true;
  try {
    await store.addEntry(
      withNote(
        e,
        { note: n.note, ...(n.pain !== undefined && { pain: n.pain }) },
        new Date().toISOString(),
      ),
    );
  } finally {
    busy = false;
  }
}
</script>

<template>
  <section class="mx-auto flex min-h-dvh max-w-xl flex-col gap-4 p-4 pb-8">
    <RouterLink
      :to="`/jour/${date}`"
      class="flex min-h-12 items-center gap-1 self-start underline underline-offset-4"
    >
      <ChevronLeft class="size-5" aria-hidden="true" />
      Retour
    </RouterLink>
    <template v-if="entry">
      <h1 class="text-xl font-semibold">{{ title }}</h1>
      <p data-testid="summary" class="text-base">{{ summary }}</p>
      <p v-if="entry.note" class="text-base">{{ entry.note }}</p>
      <Button type="button" variant="outline" size="xl" @click="noteOpen = true">
        {{ entry.note ? "Modifier la note" : "Ajouter une note" }}
      </Button>
      <ul class="flex flex-col gap-2 text-base">
        <li v-for="s in entry.steps" :key="s.id" data-testid="step" class="min-h-12 py-1">
          {{ s.label }}<template v-if="stepText(s)"> : {{ stepText(s) }}</template>
          <p v-if="stepDetail(s)" data-testid="step-detail" class="text-sm text-muted-foreground">
            {{ stepDetail(s) }}
          </p>
        </li>
      </ul>
      <NoteSheet
        v-model:open="noteOpen"
        :note="entry.note ?? ''"
        :pain="entry.pain"
        @save="saveNote"
      />
    </template>
    <template v-else>
      <p>Entrée introuvable.</p>
      <RouterLink
        :to="{ name: 'calendar' }"
        class="flex min-h-12 items-center underline underline-offset-4"
        >Calendrier</RouterLink
      >
    </template>
  </section>
</template>
