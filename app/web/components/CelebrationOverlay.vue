<script setup lang="ts">
import { useElementSize } from "@vueuse/core";
import { computed, ref, toRaw, useTemplateRef, watch } from "vue";
import { celebrationOf } from "../../domain/celebrate";
import { confettiDrift, confettiFlight } from "../../domain/confetti-motion";
import { confettiMode, scatterConfetti, type Stain } from "../../domain/confetti";
import { withNote } from "../../domain/gestures";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import NoteSheet from "@/components/NoteSheet.vue";
import atlas from "../assets/celebrate/taches.json";
import { activityCover, seanceCover } from "../lib/covers";
import { useAppStore } from "../stores/app";
import { useCelebrationStore } from "../stores/celebration";

/**
 * Fin de séance (lot 15) : la couverture de la séance sur papier, des taches d'aquarelle en confettis
 * autour, une phrase et des faits. Posé par-dessus l'accueil : un tap et on y est déjà. Jamais de série, de
 * badge ni de comparaison.
 */
const store = useAppStore();
const celebration = useCelebrationStore();
const atlasUrl = new URL("../assets/celebrate/taches.webp", import.meta.url).href;
const stains = atlas.stains as unknown as Stain[];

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

// Confettis : semés une fois la zone et la couverture mesurées, pour ne jamais toucher la figure.
const zoneSize = useElementSize(useTemplateRef<HTMLElement>("zone"));
const figureSize = useElementSize(useTemplateRef<HTMLElement>("figure"));
const mode = computed(() => confettiMode(store.journal.length));
const pieces = computed(() => {
  const id = entry.value?.id;
  if (!id || (cover.value && figureSize.height.value === 0)) return [];
  return scatterConfetti({
    mode: mode.value,
    seed: id,
    stains,
    zone: { width: zoneSize.width.value, height: zoneSize.height.value },
    hole: cover.value ? { width: figureSize.width.value, height: figureSize.height.value } : null,
  });
});
const confetti = computed(() =>
  pieces.value.map((p) => {
    const [x, y, w, h] = stains[p.stain]!;
    const k = p.scale;
    return {
      left: `${p.x - (w * k) / 2}px`,
      top: `${p.y - (h * k) / 2}px`,
      width: `${w * k}px`,
      height: `${h * k}px`,
      backgroundImage: `url("${atlasUrl}")`,
      backgroundSize: `${atlas.width * k}px ${atlas.height * k}px`,
      backgroundPosition: `${-x * k}px ${-y * k}px`,
      rotate: `${p.rotate}deg`,
    };
  }),
);

// Le vol joue une fois par fête, puis les grandes taches flottent quatre fois et se posent.
// Mouvement réduit : elles sont à leur place d'emblée.
const spans = useTemplateRef<HTMLElement[]>("spans");
let flown: string | null = null;
watch(
  pieces,
  (all) => {
    const id = entry.value?.id ?? null;
    if (all.length === 0 || flown === id) {
      if (id === null) flown = null;
      return;
    }
    flown = id;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const reach = Math.hypot(zoneSize.width.value, zoneSize.height.value);
    spans.value?.forEach((el) => {
      const p = all[Number(el.dataset.piece)];
      if (!p) return;
      const { frames, delay, duration } = confettiFlight(p, mode.value, reach);
      el.animate(frames, { delay, duration, fill: "backwards" });
      const drift = confettiDrift(p);
      if (drift)
        el.animate(
          { transform: drift.transform },
          {
            delay: delay + duration,
            duration: drift.duration,
            iterations: 4,
            direction: "alternate",
            easing: "ease-in-out",
          },
        );
    });
  },
  { flush: "post" },
);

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
        <!-- Jusqu'aux bords de l'écran : la zone reprend la marge de la feuille. -->
        <div ref="zone" class="absolute -inset-x-6 -top-6 bottom-0">
          <span
            v-for="(style, i) in confetti"
            :key="i"
            ref="spans"
            :data-piece="i"
            data-testid="confetti"
            class="absolute"
            :style="style"
          />
        </div>
        <img
          v-if="cover"
          ref="figure"
          :src="cover"
          alt=""
          class="celebrate-cover relative -top-3 max-h-[60%] w-auto max-w-[80%]"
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
      <!-- Dans la fête : montée après elle, la feuille passe au-dessus (dehors, elle restait dessous). -->
      <NoteSheet
        v-model:open="noteOpen"
        :note="entry?.note ?? ''"
        :pain="entry?.kind === 'seance' ? entry.pain : undefined"
        :hide-pain="entry?.kind !== 'seance'"
        @save="saveNote"
      />
    </DialogContent>
  </Dialog>
</template>
