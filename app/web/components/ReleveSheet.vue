<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { Minus, Plus } from "@lucide/vue";
import { parseValue, valueText, type Repere, type RepereView } from "../../domain/reperes";
import SheetActions from "@/components/SheetActions.vue";
import SheetHandle from "@/components/SheetHandle.vue";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";

/** Noter un repère (lot 15) : comment faire, la valeur, un mot. La dernière valeur est proposée. */
const open = defineModel<boolean>("open", { required: true });
const props = defineProps<{
  view: RepereView;
  /** Relevé du jour déjà écrit : on le corrige. */ editing?: boolean;
}>();
const emit = defineEmits<{ save: [{ value: number; note?: string }] }>();

const STEP: Record<Repere["kind"], number> = {
  nombre: 1,
  temps: 5,
  distance: 0.5,
  poids: 0.1,
  palier: 1,
};
const UNIT: Record<Repere["kind"], string> = {
  nombre: "fois",
  temps: "secondes",
  distance: "km",
  poids: "kg",
  palier: "",
};

const repere = computed(() => props.view.repere);
/** Marches en toutes lettres, « Pas encore » d'abord. */
const choices = computed(() =>
  [0, ...repere.value.paliers.map((_, i) => i + 1)].map((value) => ({
    value,
    text: valueText(repere.value, value),
  })),
);

const text = ref("");
const choice = ref<number | null>(null);
const note = ref("");
watch(
  open,
  (o) => {
    if (!o) return;
    const last = props.view.last?.value;
    text.value = last === undefined ? "" : String(last).replace(".", ",");
    choice.value = last ?? null;
    note.value = (props.editing && props.view.last?.note) || "";
  },
  { immediate: true },
);

const value = computed(() =>
  repere.value.kind === "palier" ? choice.value : parseValue(text.value),
);
/** Un poids à zéro serait une faute de frappe. */
const valid = computed(
  () => value.value !== null && !(repere.value.kind === "poids" && value.value === 0),
);
function shift(by: number): void {
  const v = Math.max(0, (parseValue(text.value) ?? 0) + by * STEP[repere.value.kind]);
  text.value = String(Math.round(v * 10) / 10).replace(".", ",");
}
function save(): void {
  if (!valid.value || value.value === null) return;
  const n = note.value.trim();
  emit("save", { value: value.value, ...(n && { note: n }) });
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
      <DialogTitle>{{ repere.label }}</DialogTitle>
      <DialogDescription class="sr-only">Comment faire, puis le résultat.</DialogDescription>
      <ul v-if="repere.how.length" class="flex list-disc flex-col gap-1 pl-5 text-base">
        <li v-for="h in repere.how" :key="h">{{ h }}</li>
      </ul>

      <fieldset v-if="repere.kind === 'palier'" class="flex flex-col gap-2">
        <legend class="mb-1 text-base">Aujourd'hui</legend>
        <label
          v-for="c in choices"
          :key="c.value"
          class="hover-tint flex min-h-12 cursor-pointer items-center gap-3 rounded-2xl border border-border px-3 py-2 text-base has-checked:border-2 has-checked:border-foreground has-checked:font-semibold"
        >
          <input
            v-model="choice"
            type="radio"
            name="palier"
            :value="c.value"
            class="size-5 accent-foreground"
          />
          {{ c.text }}
        </label>
      </fieldset>
      <div v-else class="flex items-center justify-center gap-3">
        <Button
          type="button"
          variant="outline"
          class="size-12"
          aria-label="Diminuer"
          @click="shift(-1)"
        >
          <Minus class="size-5" aria-hidden="true" />
        </Button>
        <label class="flex flex-col items-center gap-2">
          <input
            v-model="text"
            data-testid="releve-value"
            inputmode="decimal"
            autocomplete="off"
            :aria-label="`${repere.label}, en ${UNIT[repere.kind]}`"
            class="w-32 rounded-lg border border-border bg-background p-2 text-center text-3xl font-bold tabular-nums"
            @keydown.enter="save"
          />
          <span class="text-sm text-muted-foreground">{{ UNIT[repere.kind] }}</span>
        </label>
        <Button
          type="button"
          variant="outline"
          class="size-12"
          aria-label="Augmenter"
          @click="shift(1)"
        >
          <Plus class="size-5" aria-hidden="true" />
        </Button>
      </div>

      <label class="flex flex-col gap-1">
        <span class="text-base">Un mot (facultatif)</span>
        <textarea
          v-model="note"
          rows="2"
          class="rounded-lg border border-border bg-background p-2 text-base"
        />
      </label>
      <SheetActions @cancel="open = false">
        <Button
          type="button"
          size="primary-action"
          class="w-auto min-w-0 flex-1"
          :disabled="!valid"
          @click="save"
          >Noter</Button
        >
      </SheetActions>
    </DialogContent>
  </Dialog>
</template>
