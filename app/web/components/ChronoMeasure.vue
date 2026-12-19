<script setup lang="ts">
import { computed, nextTick, ref, useTemplateRef, watch } from "vue";
import {
  Check,
  ChevronRight,
  Minus,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Square,
  Timer,
  TriangleAlert,
} from "@lucide/vue";
import { formatElapsed } from "../../domain/chrono";
import PrevButton from "@/components/PrevButton.vue";
import { Button } from "@/components/ui/button";
import { useChrono } from "../composables/useChrono";
import { usePostureUrl } from "../composables/usePostureUrl";
import { useSignals } from "../composables/useSignals";
import { appDeps } from "../stores/app";

/**
 * Mesure d'un temps tenu (lot 20), au gabarit du lecteur : 5 s pour se mettre en place, le temps
 * monte, toucher n'importe où l'arrête, puis le résultat se corrige avant d'être validé.
 */
const props = defineProps<{
  question: string;
  cue?: string;
  /** Image de la version mesurée (nom de PNG) ; sans image, l'icône tient la place. */
  image: string | null;
  caution?: boolean;
  /** Secondes de la dernière fois, sur la même version. */
  last: number | null;
  /** Une feuille est ouverte par-dessus (menu, note) : le chrono ne court pas dessous. */
  held?: boolean;
}>();
const emit = defineEmits<{ validate: [seconds: number]; back: []; skip: [] }>();

const signals = useSignals();
const { view, start, stop } = useChrono(signals);
const url = usePostureUrl(appDeps.db, () => props.image ?? undefined);

/** Résultat corrigible, en secondes ; posé à l'arrêt du chrono. */
const seconds = ref(0);
const stopButton = useTemplateRef<HTMLButtonElement>("stopButton");
watch(
  () => view.value?.phase,
  (phase) => {
    if (view.value?.phase === "done") seconds.value = view.value.seconds;
    if (phase === "run") void nextTick(() => stopButton.value?.focus());
  },
  { flush: "sync" },
);
watch(
  () => props.held,
  (h) => h && stop(),
);

const phase = computed(() => view.value?.phase ?? "idle");
const digits = computed(() => {
  const v = view.value;
  if (!v) return "0";
  if (v.phase === "prep") return String(v.remaining);
  return v.phase === "run" ? formatElapsed(v.elapsed) : `${seconds.value} s`;
});
const hint = computed(() => {
  const v = view.value;
  if (!v) return "Toucher, puis se mettre en place";
  if (v.phase === "prep") return `Départ dans ${v.remaining} s`;
  if (v.phase === "run") return "Toucher n'importe où pour arrêter";
  return props.last === null ? "" : `Dernière fois : ${props.last} s`;
});

function go(): void {
  signals.unlock();
  start();
}
const round = computed(() => {
  if (phase.value === "prep") return { text: "Annuler le départ", icon: Pause, run: stop };
  if (phase.value === "done")
    return { text: "Valider", icon: Check, run: () => emit("validate", seconds.value) };
  return { text: "Lancer le chrono", icon: Play, run: go };
});
</script>

<template>
  <main
    class="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-4 pt-3 pb-3"
    data-testid="stage"
  >
    <!-- Question longue et bandeau de prudence : l'image cède la place, jamais le texte. -->
    <div
      class="player-plate-box min-h-16 shrink! flex items-center justify-center"
      data-stable="image"
    >
      <img v-if="url" :src="url" alt="" class="size-full object-contain" />
      <Timer v-else class="size-16 text-muted-foreground" aria-hidden="true" />
    </div>
    <div class="flex shrink-0 flex-col items-center gap-1 text-center" data-stable="info">
      <h1
        class="text-2xl leading-tight font-bold text-balance"
        data-stable="nom"
        data-testid="name"
      >
        {{ question }}
      </h1>
      <p v-if="cue" class="line-clamp-2 text-base text-muted-foreground">{{ cue }}</p>
    </div>
  </main>

  <footer
    class="player-panel flex w-full shrink-0 flex-col overflow-hidden rounded-t-3xl pb-[max(0.75rem,env(safe-area-inset-bottom))]"
    :data-phase="phase"
    data-testid="chrono"
  >
    <p
      v-if="caution"
      class="player-caution flex w-full shrink-0 items-center justify-center gap-2 px-6 py-2 text-base font-semibold"
      data-testid="caution"
    >
      <TriangleAlert class="size-5 shrink-0 text-state-caution" aria-hidden="true" />
      <span>Passer à la moindre douleur</span>
    </p>
    <div class="flex flex-col px-4 pt-4">
      <p class="h-6 text-center text-base text-player-panel-muted-foreground">
        {{ phase === "prep" ? "En place" : "" }}
      </p>
      <div class="flex items-center justify-between gap-2" data-stable="chiffre-zone">
        <Button
          v-if="phase === 'done'"
          variant="outline"
          class="size-12 shrink-0 rounded-full bg-transparent p-0 hover:bg-player-panel-foreground/15 hover:text-player-panel-foreground"
          aria-label="Une seconde de moins"
          data-testid="chrono-less"
          :disabled="seconds <= 1"
          @click="seconds -= 1"
        >
          <Minus class="size-5" aria-hidden="true" />
        </Button>
        <span v-else class="size-12 shrink-0" aria-hidden="true" />
        <p
          role="timer"
          class="player-timer min-w-0 flex-1 text-center"
          :class="{ 'text-accent': phase === 'prep' }"
          data-stable="chiffre"
          :data-chiffre="`chrono ${phase}`"
          data-testid="chrono-clock"
        >
          {{ digits }}
        </p>
        <Button
          v-if="phase === 'done'"
          variant="outline"
          class="size-12 shrink-0 rounded-full bg-transparent p-0 hover:bg-player-panel-foreground/15 hover:text-player-panel-foreground"
          aria-label="Une seconde de plus"
          data-testid="chrono-more"
          @click="seconds += 1"
        >
          <Plus class="size-5" aria-hidden="true" />
        </Button>
        <span v-else class="size-12 shrink-0" aria-hidden="true" />
      </div>
      <div class="my-3 flex h-12 items-center justify-center gap-3">
        <p
          class="text-center text-base text-player-panel-muted-foreground"
          data-testid="chrono-hint"
        >
          {{ hint }}
        </p>
        <Button
          v-if="phase === 'done'"
          variant="ghost"
          size="xl"
          class="px-2 text-base hover:bg-player-panel-foreground/15 hover:text-player-panel-foreground"
          data-testid="chrono-redo"
          @click="go"
        >
          <RotateCcw class="size-5" aria-hidden="true" />Refaire
        </Button>
      </div>
      <!-- Pendant la tenue, tout l'écran arrête : ces commandes ne se prennent plus au clavier. -->
      <div
        class="grid grid-cols-[1fr_auto_1fr] items-center"
        :inert="phase === 'run'"
        data-stable="actions"
        data-testid="actions"
      >
        <PrevButton
          short
          class="justify-self-start hover:bg-player-panel-foreground/15 hover:text-player-panel-foreground"
          label="Précédent : revenir au choix"
          @click="emit('back')"
        />
        <span
          v-if="phase === 'run'"
          class="flex size-[72px] items-center justify-center rounded-full bg-primary text-primary-foreground"
          aria-hidden="true"
        >
          <Square class="size-7 fill-current" />
        </span>
        <Button
          v-else
          size="primary-action"
          class="size-[72px] min-h-0 w-[72px] rounded-full p-0"
          :disabled="phase === 'done' && seconds < 1"
          data-stable="bouton"
          data-testid="primary"
          @click="round.run()"
        >
          <component :is="round.icon" class="size-8" aria-hidden="true" />
          <span class="sr-only">{{ round.text }}</span>
        </Button>
        <Button
          variant="ghost"
          size="xl"
          class="justify-self-end px-2 text-base hover:bg-player-panel-foreground/15 hover:text-player-panel-foreground"
          aria-label="Suivant : passer ce test"
          data-testid="action-skip"
          @click="emit('skip')"
        >
          Suiv.<ChevronRight class="size-5" aria-hidden="true" />
        </Button>
      </div>
    </div>
  </footer>

  <button
    v-if="phase === 'run'"
    ref="stopButton"
    type="button"
    class="fixed inset-0 z-20 cursor-pointer outline-none"
    aria-label="Arrêter le chrono"
    data-testid="chrono-stop"
    @click="stop"
  />
</template>
