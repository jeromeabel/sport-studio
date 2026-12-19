<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { ClipboardList, Info, SkipForward, Timer, TriangleAlert, X } from "@lucide/vue";
import { canValidate, choiceMode } from "../../domain/bilan";
import type { PlanStep } from "../../domain/player";
import type { Sides } from "../../domain/journal";
import { isSided, repereQuestion, sidesValue, valueText, type Repere } from "../../domain/reperes";
import PrevButton from "@/components/PrevButton.vue";
import { Button } from "@/components/ui/button";
import ChronoMeasure from "./ChronoMeasure.vue";
import RepereInput from "./RepereInput.vue";
import SidesInput from "./SidesInput.vue";
import Stepper from "./Stepper.vue";
import VersionLadder from "./VersionLadder.vue";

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
  /** Niveau de chaque côté déjà validé dans ce bilan. */
  sides?: Sides | null;
  /** Version de la dernière fois (rang à partir de 1) ; absente : première fois. */
  current?: number | null;
  /** Relevé de la dernière fois, pour « Dernière fois : 30 s » après une mesure. */
  last?: { value: number; amount?: number } | null;
  /** Une feuille est ouverte par-dessus : le chrono s'arrête. */
  held?: boolean;
  canGoBack: boolean;
}>();
const emit = defineEmits<{
  answer: [value: number | null, amount?: number, sides?: Sides];
  previous: [];
  note: [];
  /** Écran de mesure ouvert ou fermé : le lecteur change de fond. */
  measuring: [open: boolean];
}>();

const repere = computed(() => props.step.repere);
const mode = computed(() => choiceMode(repere.value));
// Sans réponse dans ce bilan, l'échelle choisit la version de la dernière fois à son ouverture.
const choice = ref<number | null>(props.value);
const amount = ref(props.amount ?? 0);
/** Test noté par côté : rien n'est retenu tant qu'il manque un côté. */
const sided = computed(() => isSided(repere.value));
const sides = ref<Sides | null>(props.sides ? { ...props.sides } : null);
watch(sides, (s) => {
  if (sided.value) choice.value = s && sidesValue(s);
});
/** « Combien ? » : après le choix d'une version, pour un repère qui compte des fois ou des secondes. */
const countKind = computed(() =>
  repere.value.kind === "palier" ? repere.value.amount : undefined,
);
const counts = computed(() => countKind.value !== undefined && (choice.value ?? 0) > 0);
const countStep = computed(() => (countKind.value === "secondes" ? 5 : 1));
const countUnit = computed(() => (countKind.value === "secondes" ? "s" : "fois"));
const ready = computed(() => canValidate(repere.value, choice.value));
const how = computed(() => repere.value.how);

/** ⓘ : toutes les consignes et la note ; la scène n'en montre qu'une. */
const showHints = ref(false);

/** Test chronométré : un temps, ou une version qui se tient en secondes. */
const timed = computed(
  () => repere.value.kind === "temps" || (countKind.value === "secondes" && counts.value),
);
/** Temps déjà saisi, à la main ou au chrono. */
const hasTime = computed(() =>
  repere.value.kind === "temps" ? (choice.value ?? 0) > 0 : amount.value > 0,
);
const measuring = ref(false);
watch(measuring, (open) => emit("measuring", open));
const measureImage = computed(() => {
  const images = repere.value.images;
  return (repere.value.kind === "palier" ? images?.[(choice.value ?? 0) - 1] : images?.[0]) ?? null;
});
/** Temps de la dernière fois : sur la même version seulement, sinon il ne dit rien. */
const lastSeconds = computed(() => {
  if (!props.last) return null;
  if (repere.value.kind === "temps") return props.last.value || null;
  return props.last.value === choice.value ? (props.last.amount ?? null) : null;
});
function onMeasured(seconds: number): void {
  if (repere.value.kind === "temps") choice.value = seconds;
  else amount.value = seconds;
  answer(choice.value);
}

function answer(value: number | null): void {
  const n = value !== null && counts.value ? amount.value : undefined;
  if (value !== null && sided.value && sides.value) emit("answer", value, n, sides.value);
  else if (n !== undefined) emit("answer", value, n);
  else emit("answer", value);
}
</script>

<template>
  <ChronoMeasure
    v-if="measuring"
    :question="repereQuestion(repere)"
    :cue="how[0]"
    :image="measureImage"
    :caution="step.caution"
    :last="lastSeconds"
    :held="held"
    @validate="onMeasured"
    @back="measuring = false"
    @skip="answer(null)"
  />
  <main v-else class="flex min-h-0 flex-1 flex-col gap-3 px-4 pt-3" data-testid="stage">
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

    <!-- Zone de réponse : hauteur fixe, défilement interne. -->
    <div
      class="-mx-1 flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-1 pt-1"
      data-testid="answer-zone"
    >
      <SidesInput v-if="sided" v-model="sides" :repere="repere" :allow-none="mode !== 'pair'" />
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
        :data-testid="mode === 'pair' ? 'choices-pair' : 'choices'"
      />

      <Button
        v-if="mode === 'ladder' && !sided"
        variant="outline"
        size="xl"
        class="shrink-0"
        :class="{ 'border-2 border-accent': choice === 0 }"
        :aria-pressed="choice === 0"
        data-testid="none"
        @click="choice = 0"
      >
        {{ valueText(repere, 0) }}
      </Button>
    </div>
  </main>

  <footer
    v-if="!measuring"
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
      v-if="counts && !showHints"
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
    <!-- Rien de mesuré : le chrono est le geste plein ; sinon « Valider », et refaire à côté. -->
    <Button
      v-if="timed && !hasTime"
      size="primary-action"
      class="min-h-14"
      data-stable="bouton"
      data-testid="chrono-start"
      @click="measuring = true"
    >
      <Timer class="size-5" aria-hidden="true" />Chronométrer
    </Button>
    <div v-else class="flex gap-2">
      <Button
        size="primary-action"
        class="min-h-14 min-w-0 flex-1"
        :disabled="!ready"
        data-stable="bouton"
        data-testid="primary"
        @click="answer(choice)"
      >
        Valider
      </Button>
      <Button
        v-if="timed"
        variant="outline"
        class="size-14 shrink-0 p-0"
        aria-label="Chronométrer"
        data-testid="chrono-start"
        @click="measuring = true"
      >
        <Timer class="size-6" aria-hidden="true" />
      </Button>
    </div>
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
