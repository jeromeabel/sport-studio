<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { Check } from "@lucide/vue";
import { hasGap, toggleGap } from "../../domain/gaps";
import { HEALTH_LINE } from "../../domain/imprevu";
import PainScale from "./PainScale.vue";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import SheetActions from "./SheetActions.vue";
import SheetHandle from "./SheetHandle.vue";

const open = defineModel<boolean>("open", { required: true });
const props = defineProps<{
  note: string;
  pain?: number;
  /** Note de l'exercice en cours : au-delà de 3, proposer de le passer. */
  offerSkip?: boolean;
  /** Séance pas faite : pas de douleur à noter. */
  hidePain?: boolean;
  /** Note du jour, en texte, quand la feuille écrit une autre note. */
  dayNote?: string;
  /** Écarts de forme de l'exercice : un tap les écrit dans la note. */
  gaps?: string[];
}>();
const emit = defineEmits<{ save: [{ note: string; pain?: number }]; skip: [] }>();

const text = ref(props.note);
const pain = ref<number | null>(props.pain ?? null);
watch(open, (o) => {
  if (!o) return;
  text.value = props.note;
  pain.value = props.pain ?? null;
  painOpen.value = props.pain !== undefined;
});

/** L'échelle prend de la place pour un geste rare : repliée tant qu'aucune douleur n'est notée. */
const painOpen = ref(props.pain !== undefined);
function clearPain(): void {
  pain.value = null;
  painOpen.value = false;
}

function save(): void {
  emit("save", { note: text.value.trim(), ...(pain.value !== null && { pain: pain.value }) });
  open.value = false;
}

const stopHere = computed(() => !!props.offerSkip && pain.value !== null && pain.value > 3);

/** Enregistre la note, puis passe l'exercice. */
function saveAndSkip(): void {
  save();
  emit("skip");
}
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent
      data-testid="note-sheet"
      class="top-auto bottom-0 left-0 max-h-[90dvh] max-w-none translate-x-0 translate-y-0 gap-4 overflow-y-auto rounded-b-none pb-[max(1rem,env(safe-area-inset-bottom))] sm:max-w-none"
    >
      <SheetHandle />
      <DialogTitle>{{ note ? "Modifier la note" : "Ajouter une note" }}</DialogTitle>
      <DialogDescription class="sr-only">Un mot et, si besoin, la douleur.</DialogDescription>
      <div v-if="gaps?.length" role="group" aria-labelledby="note-gaps" class="flex flex-col gap-2">
        <p id="note-gaps" class="text-base">Pas tout à fait la posture ?</p>
        <div class="flex flex-wrap gap-2">
          <Button
            v-for="g in gaps"
            :key="g"
            type="button"
            :variant="hasGap(text, g) ? 'secondary' : 'outline'"
            size="xl"
            :aria-pressed="hasGap(text, g)"
            data-testid="note-gap"
            @click="text = toggleGap(text, g)"
          >
            <Check v-if="hasGap(text, g)" aria-hidden="true" />{{ g }}
          </Button>
        </div>
      </div>
      <div v-if="dayNote" data-testid="note-day" class="flex flex-col gap-1">
        <p class="section-label">Note du jour</p>
        <p class="text-base whitespace-pre-line">{{ dayNote }}</p>
      </div>
      <label class="flex flex-col gap-1">
        <span class="text-base">Un mot (facultatif)</span>
        <textarea
          v-model="text"
          rows="2"
          class="rounded-lg border border-border bg-background p-2 text-base"
        />
      </label>
      <template v-if="!hidePain">
        <button
          v-if="!painOpen"
          type="button"
          data-testid="pain-open"
          class="min-h-12 self-start border-0 bg-transparent p-0 text-base underline underline-offset-4"
          @click="painOpen = true"
        >
          Signaler une douleur
        </button>
        <div v-else class="flex flex-col gap-2">
          <PainScale v-model="pain" />
          <Button type="button" variant="outline" size="xl" @click="clearPain"
            >Effacer la douleur</Button
          >
        </div>
      </template>
      <p v-if="stopHere" class="text-lg font-medium">
        Au-delà de 3, on arrête l'exercice, pas la séance.
      </p>
      <p v-if="pain !== null && pain > 3" class="text-muted-foreground">{{ HEALTH_LINE }}</p>
      <div v-if="stopHere" class="flex items-center gap-2">
        <Button type="button" variant="outline" size="xl" class="shrink-0" @click="save"
          >Enregistrer</Button
        >
        <Button
          type="button"
          variant="default"
          size="primary-action"
          class="w-auto min-w-0 flex-1 px-2"
          @click="saveAndSkip"
          >Passer cet exercice</Button
        >
      </div>
      <SheetActions v-else @cancel="open = false">
        <Button
          type="button"
          variant="default"
          size="primary-action"
          class="w-auto min-w-0 flex-1"
          @click="save"
          >Enregistrer</Button
        >
      </SheetActions>
    </DialogContent>
  </Dialog>
</template>
