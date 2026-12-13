<script setup lang="ts">
import { computed, ref, toRaw } from "vue";
import { celebrationOf } from "../../domain/celebrate";
import { withNote } from "../../domain/gestures";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import NoteSheet from "@/components/NoteSheet.vue";
import { activityCover, seanceCover } from "../lib/covers";
import { useAppStore } from "../stores/app";
import { useCelebrationStore } from "../stores/celebration";

/**
 * Fin de séance (lot 15) : la couverture de la séance sur papier, des éclats d'aquarelle autour, une
 * phrase et des faits. Posé par-dessus l'accueil : un tap et on y est déjà. Jamais de série, de
 * badge ni de comparaison.
 */
const store = useAppStore();
const celebration = useCelebrationStore();
const dabs = new URL("../assets/celebrate/touches.webp", import.meta.url).href;

/** La gerbe s'ouvre vers le haut : trois, tournées autour du centre, font le tour de l'image. */
const DABS = ["-rotate-90", "rotate-0", "rotate-90"];

const entry = computed(() => {
  const e = store.journal.find((x) => x.id === celebration.entryId);
  return e?.kind === "seance" || e?.kind === "activity" || e?.kind === "releve" ? e : null;
});
const view = computed(() =>
  entry.value
    ? celebrationOf({
        bundle: store.bundle,
        entries: store.journal,
        id: entry.value.id,
        today: store.today,
      })
    : null,
);
const cover = computed(() => {
  const e = entry.value;
  if (!e || e.kind === "releve") return null;
  if (e.kind === "activity") return activityCover(e.activity);
  const s = store.bundle?.seances.find((x) => x.slug === e.seance);
  return s ? seanceCover(s) : null;
});

const noteOpen = ref(false);
const open = computed({
  get: () => view.value !== null,
  set: (o) => {
    // La feuille de note s'ouvre par-dessus : elle ne ferme pas la fête.
    if (!o && !noteOpen.value) celebration.clear();
  },
});
async function saveNote(n: { note: string; pain?: number }): Promise<void> {
  const e = entry.value && toRaw(entry.value);
  if (!e) return;
  const now = new Date().toISOString();
  if (e.kind === "releve") {
    await store.addEntry({ ...e, note: n.note || undefined, updatedAt: now });
  } else if (e.kind === "activity") await store.addEntry(withNote(e, { note: n.note }, now));
  else
    await store.addEntry(
      withNote(e, { note: n.note, ...(n.pain !== undefined && { pain: n.pain }) }, now),
    );
}
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent
      v-if="view"
      data-testid="celebration"
      :show-close-button="false"
      class="plate top-0 left-0 flex h-dvh max-w-none translate-x-0 translate-y-0 flex-col items-center gap-0 overflow-hidden rounded-none border-0 p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] text-center sm:max-w-none"
    >
      <div
        class="relative flex min-h-0 w-full flex-1 items-center justify-center"
        aria-hidden="true"
      >
        <img
          v-for="place in DABS"
          :key="place"
          :src="dabs"
          alt=""
          :class="['celebrate-dabs absolute bottom-1/2 h-1/2 w-auto origin-bottom', place]"
        />
        <img
          v-if="cover"
          :src="cover"
          alt=""
          class="celebrate-cover relative max-h-[60%] w-auto max-w-[80%]"
        />
      </div>
      <div class="celebrate-text flex w-full shrink-0 flex-col items-center gap-1 pt-4">
        <DialogTitle :class="['leading-tight font-bold', view.author ? 'text-2xl' : 'text-3xl']">{{
          view.phrase
        }}</DialogTitle>
        <p v-if="view.author" data-testid="celebration-author" class="text-sm">
          {{ view.author }}
        </p>
        <DialogDescription class="text-lg text-foreground">{{ view.title }}</DialogDescription>
        <p v-for="f in view.facts" :key="f" data-testid="celebration-fact" class="text-base">
          {{ f }}
        </p>
      </div>
      <div class="mt-6 flex w-full max-w-sm shrink-0 flex-col gap-2">
        <Button size="primary-action" data-testid="celebration-close" @click="celebration.clear()">
          Fermer
        </Button>
        <Button variant="ghost" size="xl" data-testid="celebration-note" @click="noteOpen = true">
          {{ entry?.note ? "Modifier la note" : "Ajouter une note" }}
        </Button>
      </div>
    </DialogContent>
  </Dialog>
  <NoteSheet
    v-model:open="noteOpen"
    :note="entry?.note ?? ''"
    :pain="entry?.kind === 'seance' ? entry.pain : undefined"
    :hide-pain="entry?.kind !== 'seance'"
    @save="saveNote"
  />
</template>
