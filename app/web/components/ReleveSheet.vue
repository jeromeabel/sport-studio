<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { dayMonth } from "../../domain/home";
import type { ReleveEntry } from "../../domain/journal";
import { isOldMeasure, isValidValue, repereQuestion, type RepereView } from "../../domain/reperes";
import RepereInput from "./RepereInput.vue";
import SheetActions from "@/components/SheetActions.vue";
import SheetHandle from "@/components/SheetHandle.vue";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";

/**
 * Noter un test (lot 17) : la question, le résultat, « Fait le » (jamais dans le futur), un mot.
 * `editing` : le résultat qu'on corrige ou efface. La première valeur proposée est la dernière.
 */
const open = defineModel<boolean>("open", { required: true });
const props = defineProps<{ view: RepereView; today: string; editing?: ReleveEntry }>();
const emit = defineEmits<{
  save: [{ value: number; date: string; note?: string }];
  remove: [];
}>();

const repere = computed(() => props.view.repere);
const value = ref<number | null>(null);
const date = ref(props.today);
const note = ref("");
const noteOpen = ref(false);
watch(
  open,
  (o) => {
    if (!o) return;
    const from = props.editing ?? props.view.last;
    // Une ancienne mesure (autre unité) n'est pas une valeur de ce test.
    value.value =
      from && !isOldMeasure(repere.value, from) && isValidValue(repere.value, from.value)
        ? from.value
        : null;
    date.value = props.editing?.date ?? props.today;
    note.value = props.editing?.note ?? "";
    noteOpen.value = !!note.value;
  },
  { immediate: true },
);

const illustrated = computed(
  () => repere.value.kind === "palier" && !!repere.value.images?.some((i) => i),
);
const dateOk = computed(() => /^\d{4}-\d{2}-\d{2}$/.test(date.value) && date.value <= props.today);
/** Un poids à zéro serait une faute de frappe. */
const valid = computed(
  () => dateOk.value && value.value !== null && isValidValue(repere.value, value.value),
);
/** Un autre résultat déjà à cette date : il sera remplacé. */
const replaced = computed(() =>
  dateOk.value
    ? props.view.releves.find((e) => e.date === date.value && e.id !== props.editing?.id)
    : undefined,
);

function save(): void {
  if (!valid.value || value.value === null) return;
  const n = note.value.trim();
  emit("save", { value: value.value, date: date.value, ...(n && { note: n }) });
  open.value = false;
}
function remove(): void {
  emit("remove");
  open.value = false;
}
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent
      data-testid="releve-sheet"
      class="top-auto bottom-0 left-0 max-h-dvh max-w-none translate-x-0 translate-y-0 gap-4 overflow-y-auto rounded-b-none pb-[max(1rem,env(safe-area-inset-bottom))] sm:max-w-none"
    >
      <SheetHandle />
      <DialogTitle>{{ repereQuestion(repere) }}</DialogTitle>
      <DialogDescription class="sr-only">Note ce que tu as fait, sans forcer.</DialogDescription>
      <details v-if="repere.how.length" data-testid="releve-how" class="-mt-2 text-base">
        <summary class="min-h-12 cursor-pointer py-3 underline">Comment faire</summary>
        <ul class="flex flex-col gap-1 pb-2 text-muted-foreground">
          <li v-for="(line, i) in repere.how" :key="i">{{ line }}</li>
        </ul>
      </details>

      <!-- Grille illustrée : sa dernière rangée passe au-dessus de la barre collée (hauteur de la barre). -->
      <div :class="illustrated && 'pb-[4.5rem]'" @keydown.enter="save">
        <RepereInput v-model="value" :repere="repere" />
      </div>

      <div class="flex items-center justify-between gap-3">
        <label for="releve-date" class="text-base">Fait le</label>
        <input
          id="releve-date"
          v-model="date"
          type="date"
          :max="today"
          data-testid="releve-date"
          class="min-h-12 rounded-xl border border-border bg-background px-3 text-base"
        />
      </div>
      <p v-if="replaced" data-testid="releve-replaces" class="-mt-2 text-sm text-muted-foreground">
        Remplace le résultat du {{ dayMonth(replaced.date) }}.
      </p>

      <label v-if="noteOpen" class="flex flex-col gap-1">
        <span class="text-base">Un mot (facultatif)</span>
        <textarea
          v-model="note"
          rows="2"
          class="rounded-lg border border-border bg-background p-2 text-base"
        />
      </label>
      <button
        v-else
        type="button"
        class="min-h-12 self-start text-base underline"
        @click="noteOpen = true"
      >
        Ajouter une note
      </button>

      <Button
        v-if="editing"
        type="button"
        variant="ghost"
        size="xl"
        class="self-start"
        data-testid="releve-remove"
        @click="remove"
        >Effacer</Button
      >
      <div class="sticky bottom-0 -mx-4 -mb-4 bg-surface px-4 pt-2 pb-4">
        <SheetActions @cancel="open = false">
          <Button
            type="button"
            size="primary-action"
            class="w-auto min-w-0 flex-1"
            :disabled="!valid"
            data-stable="bouton"
            @click="save"
            >Enregistrer</Button
          >
        </SheetActions>
      </div>
    </DialogContent>
  </Dialog>
</template>
