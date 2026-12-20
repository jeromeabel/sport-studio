<script setup lang="ts">
import { computed, ref, toRaw } from "vue";
import { Info, Pause, Play, SkipForward, TriangleAlert } from "@lucide/vue";
import CueText from "@/components/CueText.vue";
import StepCard from "@/components/StepCard.vue";
import { Button } from "@/components/ui/button";
import { formatClock } from "../../../domain/player-view";
import { phoneHref, type PhoneTarget } from "../phone";
import type { PreviewExercise, PreviewSeance } from "../preview";
import { useStudioStore } from "../store";

/**
 * Aperçu du téléphone : composants de la PWA nourris par le formulaire en cours. Il ne joue rien :
 * minuteur figé, aucun son, aucune écriture au journal.
 */
const props = defineProps<{
  seance?: PreviewSeance;
  exercise?: PreviewExercise;
  conseil?: string;
  target: PhoneTarget;
}>();
const emit = defineEmits<{ step: [id: string] }>();

const store = useStudioStore();
const studio = computed(() => (store.state ? toRaw(store.state).studio : null));
const href = computed(() => phoneHref(studio.value, props.target));

const width = ref<360 | 412>(360);
const view = ref<"liste" | "etape">("liste");

/** Posture d'une étape, résolue par `previewSeance` (absente si l'image manque sur le disque). */
function postureOf(id: string | undefined): string | undefined {
  return props.seance?.phases.flatMap((p) => p.steps).find((s) => s.id === id)?.posture;
}
const pausedNote = computed(() => {
  const n = props.seance?.paused ?? 0;
  if (n === 0) return "";
  return n > 1
    ? `${n} étapes en pause, masquées au téléphone`
    : "1 étape en pause, masquée au téléphone";
});

const stepIndex = computed(() => Math.min(1, Math.max(0, (props.seance?.plan.length ?? 0) - 1)));
const current = computed(() => props.seance?.plan[stepIndex.value]);
const work = computed(() => current.value?.segments.find((s) => s.kind === "work"));
const clock = computed(() =>
  work.value && work.value.mode === "timer" ? formatClock(work.value.seconds) : "",
);
const footer = computed(() =>
  !props.seance
    ? "Thème du studio"
    : props.seance.week !== null
      ? `Thème du studio · données de la semaine ${props.seance.week}`
      : "Thème du studio · données de base",
);
const toggle =
  "inline-flex min-h-8 items-center rounded-md px-2.5 text-sm font-medium aria-pressed:bg-select aria-pressed:text-select-foreground";
// Bouton plein du téléphone, rendu en contour d'accent : un seul bouton plein par écran du studio.
const phoneButton = "!border-2 !border-accent pointer-events-none";
</script>

<template>
  <aside class="flex flex-col gap-3" aria-label="Aperçu téléphone">
    <div class="flex flex-wrap items-center gap-2">
      <h2 class="mr-auto text-base font-semibold">Aperçu téléphone</h2>
      <div v-if="seance" role="group" aria-label="Vue" class="flex gap-0.5">
        <button
          v-for="v in [
            { id: 'liste', label: 'Liste' },
            { id: 'etape', label: 'Étape' },
          ] as const"
          :key="v.id"
          type="button"
          :class="toggle"
          :aria-pressed="view === v.id"
          @click="view = v.id"
        >
          {{ v.label }}
        </button>
      </div>
      <div role="group" aria-label="Largeur" class="flex gap-0.5">
        <button
          v-for="w in [360, 412] as const"
          :key="w"
          type="button"
          :class="toggle"
          :aria-pressed="width === w"
          @click="width = w"
        >
          {{ w }}
        </button>
      </div>
    </div>

    <div
      class="mx-auto flex h-[640px] max-w-full flex-col overflow-hidden rounded-3xl border-2 border-border-strong bg-background"
      :style="{ width: `${width}px` }"
      :data-largeur="width"
      data-testid="phone-frame"
    >
      <!-- Séance, liste -->
      <template v-if="seance && view === 'liste'">
        <div class="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto p-4">
          <h3 class="text-xl font-semibold">{{ seance.title }}</h3>
          <p class="text-sm text-muted-foreground">{{ seance.subtitle }}</p>
          <section v-for="(phase, pi) in seance.phases" :key="pi" class="flex flex-col">
            <h4 class="section-label">{{ phase.title }}</h4>
            <ul class="flex flex-col divide-y divide-border">
              <li v-for="st in phase.steps" :key="st.id">
                <button
                  type="button"
                  class="flex w-full items-center gap-3 py-2 text-left"
                  data-testid="phone-step"
                  @click="emit('step', st.id)"
                >
                  <img
                    v-if="st.posture"
                    :src="st.posture"
                    alt=""
                    class="size-12 shrink-0 rounded-xl bg-plate object-contain"
                  />
                  <span class="flex min-w-0 flex-col">
                    <span class="font-medium">{{ st.label }}</span>
                    <span class="text-sm text-muted-foreground">{{ st.dose }}</span>
                    <span
                      v-if="st.caution"
                      class="flex items-center gap-1 text-sm font-medium text-state-caution"
                    >
                      <TriangleAlert class="size-4 shrink-0" aria-hidden="true" />Prudence
                    </span>
                  </span>
                </button>
              </li>
            </ul>
          </section>
          <p v-if="conseil" class="flex items-start gap-2 text-sm text-muted-foreground">
            <Info class="mt-0.5 size-4 shrink-0" aria-hidden="true" />{{ conseil }}
          </p>
        </div>
        <div class="p-4">
          <Button variant="outline" size="primary-action" :class="phoneButton" tabindex="-1">
            <Play aria-hidden="true" />Commencer
          </Button>
        </div>
      </template>

      <!-- Séance, étape (minuteur figé) -->
      <template v-else-if="seance">
        <div
          v-if="current"
          class="flex min-h-0 flex-1 flex-col items-center gap-3 overflow-y-auto p-4"
        >
          <p class="self-start text-lg font-semibold">
            {{ stepIndex + 1 }}/{{ seance.plan.length }} · {{ current.step.label }}
          </p>
          <ul class="self-start">
            <StepCard :item="current" :posture-url="postureOf(current.step.id) ?? ''" />
          </ul>
          <p v-if="work" class="text-sm font-semibold text-muted-foreground">
            Série {{ work.set }}/{{ work.sets }}
          </p>
          <!-- Comme le lecteur (lot 14c) : grands chiffres et fine barre, figés. -->
          <p class="text-[6rem] leading-none font-semibold tabular-nums" data-testid="phone-clock">
            {{ clock || "Fait" }}
          </p>
          <div v-if="clock" class="h-1 w-full rounded-full bg-muted" aria-hidden="true">
            <div class="h-1 w-3/5 rounded-full bg-foreground" />
          </div>
        </div>
        <p v-else class="flex-1 p-4 text-sm text-muted-foreground">Aucune étape.</p>
        <div class="flex gap-2 p-4">
          <Button
            variant="outline"
            size="primary-action"
            class="pointer-events-none shrink"
            tabindex="-1"
          >
            <SkipForward aria-hidden="true" />Passer
          </Button>
          <Button
            variant="outline"
            size="primary-action"
            :class="[phoneButton, 'shrink']"
            tabindex="-1"
          >
            <Pause aria-hidden="true" />Pause
          </Button>
        </div>
      </template>

      <!-- Exercice -->
      <div v-else-if="exercise" class="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-4">
        <img
          v-if="exercise.posture"
          :src="exercise.posture.url"
          :alt="exercise.posture.label"
          class="max-h-56 w-full rounded-md bg-surface object-contain"
        />
        <h3 class="text-xl font-semibold">{{ exercise.name || "Sans nom" }}</h3>
        <p v-if="exercise.dose" class="text-muted-foreground">{{ exercise.dose }}</p>
        <p v-if="exercise.kit" class="text-sm text-muted-foreground">{{ exercise.kit }}</p>
        <ul v-if="exercise.cues.length" class="list-disc pl-5 text-sm">
          <li v-for="(c, i) in exercise.cues" :key="i"><CueText :cue="c" /></li>
        </ul>
        <template v-if="exercise.variants.length">
          <h4 class="text-sm font-semibold">Variantes</h4>
          <ul class="list-disc pl-5 text-sm" data-testid="phone-variants">
            <li v-for="(v, i) in exercise.variants" :key="i"><CueText :cue="v" /></li>
          </ul>
        </template>
        <ul
          v-if="exercise.conseils.length"
          class="flex flex-col gap-1 text-sm text-muted-foreground"
        >
          <li v-for="(c, i) in exercise.conseils" :key="i" class="flex items-start gap-2">
            <Info class="mt-0.5 size-4 shrink-0" aria-hidden="true" />{{ c }}
          </li>
        </ul>
      </div>

      <!-- Conseil seul -->
      <p v-else-if="conseil" class="flex items-start gap-2 p-4 text-sm text-muted-foreground">
        <Info class="mt-0.5 size-4 shrink-0" aria-hidden="true" />{{ conseil }}
      </p>
    </div>

    <p
      v-if="seance && view === 'liste' && pausedNote"
      data-testid="paused-note"
      class="text-sm text-muted-foreground"
    >
      {{ pausedNote }}
    </p>
    <div class="flex flex-wrap items-center justify-between gap-2 text-sm">
      <span class="text-muted-foreground">{{ footer }}</span>
      <a :href="href" target="_blank" rel="noopener" class="font-semibold underline">
        Ouvrir dans l'appli
      </a>
    </div>
  </aside>
</template>
