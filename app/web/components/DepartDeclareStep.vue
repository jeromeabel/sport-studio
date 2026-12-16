<script setup lang="ts">
import { computed, ref } from "vue";
import { ChevronLeft } from "@lucide/vue";
import { isValidValue, repereQuestion, type ReleveMode, type Repere } from "../../domain/reperes";
import { Button } from "@/components/ui/button";
import RepereInput from "./RepereInput.vue";
import Stepper from "./Stepper.vue";
import VersionLadder from "./VersionLadder.vue";

/**
 * Un repère du bilan de départ, déclaré (lot 18) : « ce que tu fais d'habitude », sans rien essayer.
 * Une version (et combien) ou une valeur ; « Passer » (jamais essayé) et « Je ne sais pas » en texte.
 * Une instance par repère (clé posée par la vue) ; `value` / `amount` : réponse déjà donnée.
 */
const props = defineProps<{
  repere: Repere;
  value: number | null;
  amount?: number | null;
  canGoBack: boolean;
}>();
const emit = defineEmits<{
  answer: [value: number, amount: number | undefined, mode: ReleveMode];
  previous: [];
}>();

const ladder = computed(() => (props.repere.kind === "palier" ? props.repere : null));
const countKind = computed(() => ladder.value?.amount);
const initial = props.value && props.value > 0 ? props.value : null;
const choice = ref<number | null>(initial ?? ladder.value?.debut ?? null);
const amount = ref(props.amount ?? 0);
const counts = computed(() => countKind.value !== undefined && (choice.value ?? 0) > 0);
const ready = computed(() => {
  const v = choice.value;
  if (v === null || !isValidValue(props.repere, v)) return false;
  return !counts.value || amount.value > 0;
});

function validate(): void {
  if (choice.value === null || !ready.value) return;
  emit("answer", choice.value, counts.value ? amount.value : undefined, "declare");
}
</script>

<template>
  <main class="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-4 pt-3" data-testid="stage">
    <div class="shrink-0" data-stable="info">
      <h1
        class="text-2xl leading-tight font-bold text-balance"
        data-stable="nom"
        data-testid="name"
      >
        {{ repereQuestion(repere) }}
      </h1>
      <p class="mt-1 text-base text-muted-foreground" data-testid="declare-hint">
        Ce que tu fais d'habitude, sans essayer maintenant
      </p>
    </div>

    <VersionLadder v-if="ladder" v-model="choice" :repere="ladder" :current="null" />
    <RepereInput v-else v-model="choice" :repere="repere" data-testid="choices" />
  </main>

  <footer
    class="flex shrink-0 flex-col gap-2 px-4 pt-3 pb-[max(0.5rem,env(safe-area-inset-bottom))]"
  >
    <!-- Au pied, avec « Valider » qu'il débloque : visible même quand l'échelle défile. -->
    <Stepper
      v-if="counts"
      v-model="amount"
      label="Combien ?"
      :min="0"
      :step="countKind === 'secondes' ? 5 : 1"
      :unit="countKind === 'secondes' ? 's' : 'fois'"
      data-stable="chiffre"
      data-chiffre="combien"
      data-testid="amount"
    />
    <Button
      size="primary-action"
      class="min-h-14"
      :disabled="!ready"
      data-stable="bouton"
      data-testid="primary"
      @click="validate"
    >
      Valider
    </Button>
    <div class="flex items-center justify-between" data-stable="actions" data-testid="actions">
      <Button
        variant="ghost"
        size="xl"
        class="min-w-12 px-2 text-base"
        aria-label="Précédent : revenir au repère d'avant"
        :disabled="!canGoBack"
        data-testid="action-back"
        @click="emit('previous')"
      >
        <ChevronLeft class="size-5" aria-hidden="true" /><span class="max-[399px]:sr-only"
          >Précédent</span
        >
      </Button>
      <Button
        variant="ghost"
        size="xl"
        class="px-2 text-base"
        data-testid="never"
        @click="emit('answer', 0, undefined, 'declare')"
      >
        Passer
      </Button>
      <Button
        variant="ghost"
        size="xl"
        class="px-2 text-base"
        data-testid="unknown"
        @click="emit('answer', 0, undefined, 'inconnu')"
      >
        Je ne sais pas
      </Button>
    </div>
  </footer>
</template>
