<script setup lang="ts">
import { computed, type Component } from "vue";
import { ArrowUpDown, Hourglass, Layers, Repeat2, Timer, X } from "@lucide/vue";
import type { ConseilLine } from "../../domain/conseil-lines";
import { doseParts, extraDetail, guideOf, type DosePart } from "../../domain/guide";
import type { Dose } from "../../domain/schema";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import ConseilList from "./ConseilList.vue";
import CueText from "./CueText.vue";
import GuideImage from "./GuideImage.vue";

/**
 * Fiche ⓘ du lecteur (lot 28), plein écran : comment faire le mouvement. Un encadré par moment
 * (Place-toi, Bouge, Vérifie), puis ce que cette séance demande, en contour.
 */
const open = defineModel<boolean>("open", { required: true });
const props = defineProps<{
  name: string;
  cues: string[];
  variants: string[];
  postures: { image: string; label?: string }[];
  conseils: ConseilLine[];
  dose?: Dose;
  detail?: string;
  adjusted?: boolean;
}>();

const guide = computed(() => guideOf(props.cues));
const first = computed(() => props.postures[0]);
/** Les images d'après la première montrent le mouvement. */
const rest = computed(() => props.postures.slice(1));

const steps = computed(() => {
  const { place, move, other } = guide.value;
  const start = [...place, ...other];
  const title = place.length ? "Place-toi" : "Comment faire";
  return [
    { title, lines: start, images: first.value ? [first.value] : [] },
    { title: "Bouge", lines: move, images: rest.value },
  ].filter((s) => s.lines.length || s.images.length);
});
/** Un numéro quand chaque moment a son image. */
const numbered = computed(
  () => steps.value.length > 1 && steps.value.every((s) => s.images.length > 0),
);

const ICONS: Record<DosePart["kind"], Component> = {
  sets: Layers,
  reps: ArrowUpDown,
  time: Timer,
  side: Repeat2,
  rest: Hourglass,
};
const doses = computed(() => doseParts(props.dose));
const extra = computed(() => extraDetail(props.detail, props.dose));
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent
      data-testid="hints"
      class="plate top-0 left-0 flex h-dvh max-w-none translate-x-0 translate-y-0 flex-col gap-0 overflow-y-auto rounded-none p-0 ring-0 sm:max-w-none"
    >
      <div
        class="mx-auto flex w-full max-w-xl flex-col gap-3 px-4 pt-[max(0.25rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))]"
      >
        <div class="plate sticky top-0 z-10 flex min-h-14 items-center gap-3">
          <DialogTitle class="min-w-0 flex-1 text-2xl leading-tight font-bold">{{
            name
          }}</DialogTitle>
          <Button
            variant="ghost"
            class="-mr-2 size-12 shrink-0 p-0 hover:bg-transparent"
            data-testid="hints-close"
            @click="open = false"
          >
            <X class="size-7" aria-hidden="true" />
            <span class="sr-only">Fermer</span>
          </Button>
        </div>
        <DialogDescription class="sr-only">Comment faire l'exercice.</DialogDescription>

        <section
          v-for="(s, i) in steps"
          :key="s.title"
          class="guide-box flex flex-col gap-3 rounded-2xl p-3.5"
          data-testid="guide-step"
        >
          <div
            class="grid items-start gap-3.5"
            :class="s.images.length === 1 ? 'grid-cols-[7rem_1fr]' : ''"
          >
            <div v-if="s.images.length === 1" class="h-38">
              <GuideImage :image="s.images[0]!.image" :label="s.images[0]!.label ?? ''" />
            </div>
            <div class="flex min-w-0 flex-col gap-1.5">
              <h2 class="flex items-center gap-2 text-lg leading-6 font-bold">
                <span
                  v-if="numbered"
                  class="flex size-6 items-center justify-center rounded-full bg-(--plate-foreground) text-sm text-plate"
                  aria-hidden="true"
                  >{{ i + 1 }}</span>{{ s.title }}
              </h2>
              <p v-for="l in s.lines" :key="l" class="text-base leading-5.5" data-testid="cue">
                <CueText :cue="l" />
              </p>
            </div>
          </div>
          <ul v-if="s.images.length > 1" class="grid grid-cols-3 gap-2">
            <li v-for="p in s.images" :key="p.image" class="flex min-w-0 flex-col gap-1">
              <div class="h-28"><GuideImage :image="p.image" label="" /></div>
              <p class="text-center text-sm leading-tight">{{ p.label }}</p>
            </li>
          </ul>
        </section>

        <section
          v-if="guide.check.length || variants.length"
          class="guide-box flex flex-col gap-2 rounded-2xl p-3.5"
          data-testid="guide-check"
        >
          <h2 class="text-lg leading-6 font-bold">
            {{ guide.check.length ? "Vérifie" : "Variantes" }}
          </h2>
          <dl
            v-if="guide.check.length"
            class="grid grid-cols-[4rem_1fr] gap-x-2 gap-y-1.5 text-base leading-5.5"
          >
            <template v-for="(c, i) in guide.check" :key="i">
              <dt class="font-bold">{{ c.word }}</dt>
              <dd>{{ c.text }}</dd>
            </template>
          </dl>
          <div v-if="variants.length" class="flex flex-col gap-1" data-testid="variants">
            <p v-for="(v, i) in variants" :key="i" class="text-base leading-5.5">
              <CueText :cue="v" />
            </p>
          </div>
        </section>

        <section
          v-if="doses.length || extra || conseils.length"
          class="flex flex-col gap-2 rounded-2xl border border-border-strong p-3.5"
          data-testid="guide-session"
        >
          <h2 class="text-sm font-bold">
            Pour cette séance<template v-if="adjusted"> · ajusté</template>
          </h2>
          <ul v-if="doses.length" class="flex flex-wrap gap-x-4 gap-y-1.5" data-testid="dose">
            <li v-for="d in doses" :key="d.kind" class="flex items-center gap-1.5 text-base">
              <component :is="ICONS[d.kind]" class="size-5 shrink-0" aria-hidden="true" />{{
                d.text
              }}
            </li>
          </ul>
          <p v-if="extra" class="text-base leading-5.5" data-testid="detail">{{ extra }}</p>
          <ConseilList :lines="conseils" />
        </section>
      </div>
    </DialogContent>
  </Dialog>
</template>
