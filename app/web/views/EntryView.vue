<script setup lang="ts">
import { computed, ref, toRaw } from "vue";
import { useRoute } from "vue-router";
import { withNote } from "../../domain/gestures";
import { entryFacts, entryPhases, stepDetail, stepText } from "../../domain/journal-view";
import { NotebookPen } from "@lucide/vue";
import ExoThumb from "@/components/ExoThumb.vue";
import FactTiles from "@/components/FactTiles.vue";
import ViewHeader from "@/components/ViewHeader.vue";
import ListLink from "@/components/ListLink.vue";
import NoteSheet from "@/components/NoteSheet.vue";
import { type NoteSaved, useSpots } from "../composables/useSpots";
import { useAppStore } from "../stores/app";

/** Détail d'une séance faite : récapitulatif en tuiles, note, puis les exercices
 * au même format que la fiche de la séance. */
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
const facts = computed(() => (entry.value ? entryFacts(entry.value) : []));
const phases = computed(() => (entry.value ? entryPhases(entry.value, store.bundle) : []));

const { spots, spotEntries } = useSpots(() => date.value);
const noteOpen = ref(false);
let busy = false;
async function saveNote(n: NoteSaved & { pain?: number }): Promise<void> {
  const e = entry.value && toRaw(entry.value); // IndexedDB ne clone pas un proxy
  if (!e || busy) return;
  busy = true;
  try {
    await store.saveEntries([
      withNote(
        e,
        { note: n.note, ...(n.pain !== undefined && { pain: n.pain }) },
        new Date().toISOString(),
      ),
      ...spotEntries(n.spots),
    ]);
  } finally {
    busy = false;
  }
}
</script>

<template>
  <section class="mx-auto flex min-h-dvh max-w-xl flex-col gap-4 p-4 pb-8">
    <ViewHeader
      :title="(entry ? title : undefined) ?? 'Entrée introuvable.'"
      :fallback="`/jour/${date}`"
    >
      <template v-if="entry" #actions>
        <button
          type="button"
          data-testid="entry-note-button"
          class="hover-tint flex size-12 shrink-0 items-center justify-center rounded-full border border-border-strong"
          @click="noteOpen = true"
        >
          <NotebookPen class="size-5" aria-hidden="true" />
          <span class="sr-only">{{ entry.note ? "Modifier la note" : "Ajouter une note" }}</span>
        </button>
      </template>
    </ViewHeader>
    <template v-if="entry">
      <FactTiles :facts="facts" />
      <button
        v-if="entry.note"
        type="button"
        data-testid="entry-note"
        class="hover-tint rounded-2xl bg-surface p-4 text-left text-base whitespace-pre-line"
        @click="noteOpen = true"
      >
        {{ entry.note }}
      </button>
      <section v-for="(phase, i) in phases" :key="`${i}-${phase.title}`" class="flex flex-col">
        <h2 class="section-label">{{ phase.title }}</h2>
        <ul class="flex flex-col divide-y divide-border">
          <li
            v-for="r in phase.rows"
            :key="r.log.id"
            data-testid="step"
            class="flex min-h-16 items-center gap-3 py-3"
          >
            <ExoThumb :image="r.image" :type="r.type" />
            <div class="flex min-w-0 flex-1 flex-col gap-0.5">
              <p class="text-lg font-medium">{{ r.log.label }}</p>
              <p v-if="stepText(r.log)" class="text-muted-foreground first-letter:uppercase">
                {{ stepText(r.log) }}
              </p>
              <p
                v-if="stepDetail(r.log)"
                data-testid="step-detail"
                class="text-sm text-muted-foreground first-letter:uppercase"
              >
                {{ stepDetail(r.log) }}
              </p>
            </div>
          </li>
        </ul>
      </section>
      <NoteSheet
        v-model:open="noteOpen"
        :note="entry.note ?? ''"
        :pain="entry.pain"
        :spots="spots"
        @save="saveNote"
      />
    </template>
    <template v-else>
      <ListLink :to="{ name: 'suivi' }" title="Progrès" />
    </template>
  </section>
</template>
