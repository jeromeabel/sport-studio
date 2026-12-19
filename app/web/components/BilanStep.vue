<script setup lang="ts">
import { computed, ref } from "vue";
import { ClipboardList, Info, SkipForward, Timer, TriangleAlert, X } from "@lucide/vue";
import { canValidate, choiceMode } from "../../domain/bilan";
import { formatClock } from "../../domain/player-view";
import type { PlanStep } from "../../domain/player";
import { repereQuestion, valueText, type Repere } from "../../domain/reperes";
import PrevButton from "@/components/PrevButton.vue";
import { Button } from "@/components/ui/button";
import PalierPlate from "./PalierPlate.vue";
import RepereInput from "./RepereInput.vue";
import Stepper from "./Stepper.vue";
import TimerBar from "./TimerBar.vue";
import VersionLadder from "./VersionLadder.vue";
import { useChrono } from "../composables/useChrono";
import { useSignals } from "../composables/useSignals";

/**
 * Scène et pied d'une étape de test (lot 17b) : la question, des choix à la place du minuteur,
 * « Valider », « Précédent » et « Passer ». Rien n'est choisi d'avance, sauf `value`, le
 * résultat déjà validé dans ce bilan. Une étape = une instance (clé posée par le lecteur).
 */
const props = defineProps<{
  step: PlanStep & { repere: Repere };
  value: number | null;
  /** Combien déjà validé dans ce bilan (retour sur l'étape). */
  amount?: number | null;
  /** Version de la dernière fois (rang à partir de 1) ; absente : première fois. */
  current?: number | null;
  canGoBack: boolean;
}>();
const emit = defineEmits<{
  answer: [value: number | null, amount?: number];
  previous: [];
  note: [];
}>();

const repere = computed(() => props.step.repere);
const mode = computed(() => choiceMode(repere.value));
// Sans réponse dans ce bilan, l'échelle choisit la version de la dernière fois à son ouverture.
const choice = ref<number | null>(props.value);
const amount = ref(props.amount ?? 0);
/** « Combien ? » : après le choix d'une version, pour un repère qui compte des fois ou des secondes. */
const countKind = computed(() =>
  repere.value.kind === "palier" ? repere.value.amount : undefined,
);
const counts = computed(() => countKind.value !== undefined && (choice.value ?? 0) > 0);
const countStep = computed(() => (countKind.value === "secondes" ? 5 : 1));
const countUnit = computed(() => (countKind.value === "secondes" ? "s" : "fois"));
const ready = computed(() => canValidate(repere.value, choice.value));
const how = computed(() => repere.value.how);
const pairs = computed(() =>
  repere.value.paliers.map((_, i) => ({
    value: i + 1,
    text: valueText(repere.value, i + 1),
    image: repere.value.images?.[i] ?? null,
  })),
);

/** ⓘ : toutes les consignes et la note ; la scène n'en montre qu'une. */
const showHints = ref(false);

const signals = useSignals();
const chrono = useChrono(signals);
/** Tenu de l'étape, en secondes ; une fourchette part du bas. */
const hold = computed(() => {
  const h = props.step.dose?.hold;
  return typeof h === "number" ? h : h?.[0];
});
function startChrono(): void {
  if (!hold.value) return;
  signals.unlock();
  chrono.start(hold.value);
}
const chronoFraction = computed(() => {
  const v = chrono.view.value;
  return v?.phase === "hold" ? v.remaining / v.hold : null;
});

function answer(value: number | null): void {
  chrono.stop();
  if (value !== null && counts.value) emit("answer", value, amount.value);
  else emit("answer", value);
}
</script>

<template>
  <main class="flex min-h-0 flex-1 flex-col gap-3 px-4 pt-3" data-testid="stage">
    <!-- Plaque toujours réservée, à hauteur fixe (gabarit du lecteur) ; ⓘ dessus, les consignes
         prennent sa place. -->
    <div class="relative h-[18dvh] shrink-0" data-stable="couverture" data-testid="cover">
      <div
        v-if="showHints"
        id="bilan-hints"
        class="flex size-full flex-col gap-2 overflow-y-auto rounded-lg bg-surface/60 p-3 pr-16"
        data-testid="hints"
      >
        <ul v-if="how.length" class="flex list-disc flex-col gap-0.5 pl-5 text-lg">
          <li v-for="c in how" :key="c">{{ c }}</li>
        </ul>
        <p v-if="step.step.detail" class="text-lg">{{ step.step.detail }}</p>
        <Button
          variant="outline"
          size="xl"
          class="mt-auto shrink-0"
          data-testid="hint-note"
          @click="emit('note')"
        >
          Ajouter une note
        </Button>
      </div>
      <div
        v-else
        class="plate flex size-full items-center justify-center rounded-lg border border-border p-2"
      >
        <ClipboardList
          class="size-12 text-muted-foreground"
          aria-hidden="true"
          data-testid="plate-icon"
        />
      </div>
      <Button
        variant="ghost"
        class="absolute top-1 right-1 size-12 p-0 text-[var(--plate-foreground)] hover:bg-transparent hover:text-[var(--plate-foreground)]"
        data-testid="hints-toggle"
        aria-label="Consignes"
        :aria-expanded="showHints"
        :aria-controls="showHints ? 'bilan-hints' : undefined"
        @click="showHints = !showHints"
      >
        <component :is="showHints ? X : Info" class="size-7" aria-hidden="true" />
      </Button>
    </div>

    <div class="min-h-[5.5rem] shrink-0" data-stable="info">
      <h1
        class="text-2xl leading-tight font-bold text-balance"
        data-stable="nom"
        data-testid="name"
      >
        {{ repereQuestion(repere) }}
      </h1>
      <p v-if="how[0] && !showHints" class="mt-1 line-clamp-2 text-base" data-testid="cue">
        {{ how[0] }}
      </p>
    </div>

    <!-- Zone de réponse : hauteur fixe, défilement interne ; le chrono lancé y prend la place des
         choix, dans la zone chiffre du lecteur. -->
    <div
      class="-mx-1 flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-1 pt-1"
      data-testid="answer-zone"
    >
      <div
        v-if="chrono.view.value"
        class="flex flex-1 flex-col items-center justify-center gap-2"
        data-testid="chrono"
      >
        <p class="text-lg font-semibold tracking-widest">
          {{ chrono.view.value.phase === "prep" ? "PRÊT" : "TENIR" }}
        </p>
        <p
          role="timer"
          class="player-timer text-center"
          data-stable="chiffre"
          data-chiffre="chrono"
          data-testid="chrono-clock"
        >
          {{ formatClock(chrono.view.value.remaining) }}
        </p>
        <TimerBar v-if="chronoFraction !== null" :fraction="chronoFraction" :frozen="false" />
      </div>

      <template v-else>
        <!-- Deux paliers, deux images : deux grandes images, on touche la bonne. -->
        <fieldset
          v-if="mode === 'pair'"
          class="flex min-h-0 flex-1 flex-col gap-2"
          data-stable="image"
          data-testid="choices-pair"
        >
          <legend class="sr-only">Résultat</legend>
          <label
            v-for="c in pairs"
            :key="c.value"
            data-testid="palier-tile"
            class="flex min-h-0 flex-1 cursor-pointer flex-col gap-1 rounded-xl border-2 border-transparent p-0.5 has-checked:border-accent has-focus-visible:ring-2 has-focus-visible:ring-ring"
          >
            <input
              v-model="choice"
              type="radio"
              name="palier"
              :value="c.value"
              :aria-label="c.text"
              class="sr-only"
            />
            <PalierPlate :image="c.image" :text="c.text" fill />
            <span class="text-center text-sm">{{ c.text }}</span>
          </label>
        </fieldset>
        <VersionLadder
          v-else-if="mode === 'ladder' && repere.kind === 'palier'"
          v-model="choice"
          :repere="repere"
          :current="current ?? null"
        />
        <RepereInput
          v-else
          v-model="choice"
          :repere="repere"
          :allow-none="mode === 'list'"
          data-testid="choices"
        />

        <div v-if="mode === 'ladder' || hold" class="grid shrink-0 grid-cols-2 gap-2">
          <Button
            v-if="mode === 'ladder'"
            variant="outline"
            size="xl"
            :class="{ 'border-2 border-accent': choice === 0 }"
            :aria-pressed="choice === 0"
            data-testid="none"
            @click="choice = 0"
          >
            {{ valueText(repere, 0) }}
          </Button>
          <Button
            v-if="hold"
            variant="outline"
            size="xl"
            class="tabular-nums"
            :class="{ 'col-span-2': mode !== 'ladder' }"
            data-testid="chrono-start"
            @click="startChrono"
          >
            <Timer class="size-5" aria-hidden="true" />Chrono {{ hold }} s
          </Button>
        </div>
      </template>
    </div>
  </main>

  <footer
    class="flex shrink-0 flex-col gap-2 px-4 pt-3 pb-[max(0.5rem,env(safe-area-inset-bottom))]"
  >
    <p
      v-if="step.caution"
      class="flex w-full shrink-0 items-center justify-center gap-2 rounded-lg border-2 border-state-caution px-3 py-1 text-base font-semibold"
      data-testid="caution"
    >
      <TriangleAlert class="size-5 shrink-0 text-state-caution" aria-hidden="true" />
      <span>Passer à la moindre douleur</span>
    </p>
    <!-- Au pied, avec « Valider » qu'il débloque : il ne défile pas avec l'échelle. -->
    <Stepper
      v-if="counts && !chrono.view.value && !showHints"
      v-model="amount"
      label="Combien ?"
      :min="0"
      :step="countStep"
      :unit="countUnit"
      class="shrink-0"
      data-stable="chiffre"
      data-chiffre="combien"
      data-testid="amount"
    />
    <Button
      v-if="chrono.view.value"
      variant="outline"
      size="primary-action"
      class="min-h-14"
      data-testid="chrono-stop"
      @click="chrono.stop()"
    >
      Arrêter le chrono
    </Button>
    <Button
      v-else
      size="primary-action"
      class="min-h-14"
      :disabled="!ready"
      data-stable="bouton"
      data-testid="primary"
      @click="answer(choice)"
    >
      Valider
    </Button>
    <div class="flex justify-between" data-stable="actions" data-testid="actions">
      <PrevButton
        label="Précédent : revenir à l'étape d'avant"
        :disabled="!canGoBack"
        @click="emit('previous')"
      />
      <Button
        variant="ghost"
        size="xl"
        class="px-2 text-base"
        data-testid="action-skip"
        @click="answer(null)"
      >
        <SkipForward class="size-5" aria-hidden="true" />Passer
      </Button>
    </div>
  </footer>
</template>
