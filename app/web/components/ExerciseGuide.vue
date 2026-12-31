<script setup lang="ts">
import { computed, nextTick, ref, watch, type Component } from "vue";
import { ArrowUpDown, ChevronRight, Hourglass, Layers, Repeat2, Timer, X } from "@lucide/vue";
import type { BundleExercise } from "../../domain/bundle";
import type { ConseilLine } from "../../domain/conseil-lines";
import { formatDose } from "../../domain/dose-view";
import { doseParts, extraDetail, gesturesOf, guideOf, type DosePart } from "../../domain/guide";
import type { Dose } from "../../domain/schema";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import ConseilList from "./ConseilList.vue";
import CueText from "./CueText.vue";
import ExerciseMore from "./ExerciseMore.vue";
import GuideImage from "./GuideImage.vue";
import PrevButton from "./PrevButton.vue";

/**
 * Fiche d'un exercice, plein écran : comment faire le mouvement. Un encadré par moment (Place-toi,
 * Bouge, Vérifie), puis la dose, en contour, et le reste replié. La même partout : par ⓘ dans le
 * lecteur, depuis la page de la séance (`position` ajoute « Préc. » et « Suiv. »), et depuis la liste
 * des exercices (`alone` : la dose de départ de l'exercice à la place de celle de la séance).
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
  position?: { index: number; total: number };
  exo?: BundleExercise;
  alone?: boolean;
}>();
defineEmits<{ previous: []; next: [] }>();

const guide = computed(() => guideOf(props.cues));
/** Plusieurs gestes : chaque image va avec le sien, plus aucune dans « Place-toi » ni « Bouge ». */
const split = computed(() => gesturesOf(props.variants, props.postures));
const gestures = computed(() => split.value.gestures);
const free = computed(() => {
  const used = new Set(gestures.value.flatMap((g) => g.images));
  return props.postures.filter((p) => !used.has(p.image));
});
const first = computed(() => free.value[0]);
/** Les images d'après la première montrent le mouvement. */
const rest = computed(() => free.value.slice(1));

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

const start = computed(() => {
  const e = props.alone ? props.exo : undefined;
  return e?.doseNote ?? (e?.dose ? formatDose(e.dose) : "");
});

/** Un autre exercice se lit depuis le haut. */
const body = ref<HTMLElement | null>(null);
watch(
  () => props.position?.index,
  () => void nextTick(() => body.value?.parentElement?.scrollTo?.(0, 0)),
);
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent
      data-testid="hints"
      class="plate top-0 left-0 flex h-dvh max-w-none translate-x-0 translate-y-0 flex-col gap-0 overflow-y-auto rounded-none p-0 ring-0 sm:max-w-none"
    >
      <div
        ref="body"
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
          v-for="(g, i) in gestures"
          :key="g.label"
          class="guide-box flex flex-col gap-2 rounded-2xl p-3.5"
          data-testid="guide-gesture"
        >
          <h2 class="text-lg leading-6 font-bold">{{ i + 1 }}. {{ g.label }}</h2>
          <div class="grid grid-cols-2 gap-2">
            <div v-for="image in g.images" :key="image" class="h-38">
              <GuideImage :image="image" label="" />
            </div>
            <p v-if="g.images.length === 1" class="text-base leading-5.5">{{ g.text }}</p>
          </div>
          <p v-if="g.images.length > 1" class="text-base leading-5.5">{{ g.text }}</p>
        </section>

        <section
          v-if="guide.check.length || split.variants.length"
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
          <div v-if="split.variants.length" class="flex flex-col gap-1" data-testid="variants">
            <p v-for="(v, i) in split.variants" :key="i" class="text-base leading-5.5">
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
        <section
          v-if="start"
          class="flex flex-col gap-2 rounded-2xl border border-border-strong p-3.5"
          data-testid="exo-dose"
        >
          <h2 class="text-sm font-bold">Pour commencer</h2>
          <p class="text-base first-letter:uppercase">{{ start }}</p>
        </section>

        <ExerciseMore v-if="exo" :key="exo.slug" :exo="exo" />
      </div>
      <nav
        v-if="position"
        aria-label="Exercices de la séance"
        class="plate sticky bottom-0 z-10 mt-auto w-full border-t border-border pb-[env(safe-area-inset-bottom)]"
        data-testid="guide-nav"
      >
        <div class="mx-auto grid h-16 max-w-xl grid-cols-[1fr_auto_1fr] items-center px-2">
          <PrevButton
            short
            class="justify-self-start"
            label="Exercice précédent"
            :disabled="position.index === 0"
            @click="$emit('previous')"
          />
          <span class="text-base tabular-nums" data-testid="guide-position"
            >{{ position.index + 1 }} / {{ position.total }}</span
          >
          <Button
            variant="ghost"
            size="xl"
            class="justify-self-end px-2 text-base"
            aria-label="Exercice suivant"
            :disabled="position.index === position.total - 1"
            data-testid="guide-next"
            @click="$emit('next')"
          >
            Suiv.<ChevronRight class="size-5" aria-hidden="true" />
          </Button>
        </div>
      </nav>
    </DialogContent>
  </Dialog>
</template>
