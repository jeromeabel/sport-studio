<script setup lang="ts">
import { computed, reactive, ref, useId, watch } from "vue";
import { Button } from "@/components/ui/button";
import type { Change, Dose } from "../../../domain/schema";
import type { ChangeTarget } from "../programme";
import { doseLine } from "../usage";
import DoseFields from "./DoseFields.vue";

/**
 * Changes d'un bloc (sauf le premier), un par ligne : « Séance › Étape dose · avant : dose du
 * bloc précédent ». « Modifier » déplie la dose ; un nouveau change arrive déplié, sa dose
 * pré-remplie par `prefill` (dose en vigueur au bloc précédent).
 */
const props = defineProps<{
  changes: Change[];
  targets: ChangeTarget[];
  prefill: (seance: string, step: string) => Dose | undefined;
}>();
const emit = defineEmits<{ "update:changes": [Change[]]; valid: [boolean] }>();

const id = useId();
const seance = ref("");
const step = ref("");
/** Par `seance/step` : saisie illisible ou dose vidée (un change porte toujours une dose). */
const bad = reactive(new Set<string>());
/** Changes dépliés (`seance/step`) ; une saisie en défaut reste dépliée. */
const editing = reactive(new Set<string>());

const key = (c: { seance: string; step: string }) => `${c.seance}/${c.step}`;
const taken = computed(() => new Set(props.changes.map(key)));
const steps = computed(() => props.targets.find((t) => t.slug === seance.value)?.steps ?? []);
const stepLabel = (c: Change) =>
  props.targets.find((t) => t.slug === c.seance)?.steps.find((s) => s.id === c.step)?.label ??
  c.step;
const seanceTitle = (slug: string) => props.targets.find((t) => t.slug === slug)?.title ?? slug;
const before = (c: Change): string => {
  const d = props.prefill(c.seance, c.step);
  return d ? doseLine(d) : "";
};
const open = (c: Change) =>
  editing.has(key(c)) || bad.has(`${key(c)}#vide`) || bad.has(`${key(c)}#saisie`);
function toggle(c: Change): void {
  if (editing.has(key(c))) editing.delete(key(c));
  else editing.add(key(c));
}

watch(seance, () => (step.value = ""));
watch(
  () => bad.size,
  (n) => emit("valid", n === 0),
);

function add(): void {
  if (!seance.value || !step.value || taken.value.has(`${seance.value}/${step.value}`)) return;
  const dose = props.prefill(seance.value, step.value) ?? {};
  editing.add(`${seance.value}/${step.value}`);
  emit("update:changes", [...props.changes, { seance: seance.value, step: step.value, dose }]);
  seance.value = "";
}

function remove(i: number): void {
  const k = key(props.changes[i]!);
  bad.delete(`${k}#vide`);
  bad.delete(`${k}#saisie`);
  editing.delete(k);
  emit(
    "update:changes",
    props.changes.filter((_, j) => j !== i),
  );
}

function setDose(i: number, dose: Dose | undefined): void {
  const k = key(props.changes[i]!);
  if (!dose) {
    bad.add(`${k}#vide`);
    return;
  }
  bad.delete(`${k}#vide`);
  emit(
    "update:changes",
    props.changes.map((c, j) => (j === i ? { ...c, dose } : c)),
  );
}

function setValid(i: number, valid: boolean): void {
  const k = `${key(props.changes[i]!)}#saisie`;
  if (valid) bad.delete(k);
  else bad.add(k);
}
</script>

<template>
  <fieldset class="flex flex-col gap-3">
    <legend class="mb-1 font-semibold">Changements de ce bloc</legend>
    <p v-if="changes.length === 0" class="text-sm text-muted-foreground">Aucun changement.</p>
    <div
      v-for="(c, i) in changes"
      :key="key(c)"
      :data-change="key(c)"
      class="flex flex-col gap-2 border-l-2 border-border pl-3"
    >
      <div class="flex flex-wrap items-center gap-2">
        <p class="flex-1 text-sm">
          <span class="font-semibold">{{ seanceTitle(c.seance) }} › {{ stepLabel(c) }}</span>
          {{ doseLine(c.dose) }}
          <span v-if="before(c)" class="text-muted-foreground">· avant : {{ before(c) }}</span>
        </p>
        <Button
          type="button"
          variant="ghost"
          :aria-expanded="open(c)"
          data-action="edit-change"
          @click="toggle(c)"
        >
          Modifier
        </Button>
        <Button type="button" variant="outline" data-action="remove-change" @click="remove(i)">
          Retirer
        </Button>
      </div>
      <DoseFields
        v-if="open(c)"
        :model-value="c.dose"
        @update:model-value="setDose(i, $event)"
        @valid="setValid(i, $event)"
      />
      <p v-if="bad.has(`${key(c)}#vide`)" class="text-sm text-destructive">
        Un changement porte une dose : remplir au moins un champ ou retirer le changement.
      </p>
    </div>

    <div class="flex flex-wrap items-end gap-2">
      <div class="flex flex-col gap-1">
        <label :for="`${id}-seance`" class="text-sm text-muted-foreground">Séance</label>
        <select
          :id="`${id}-seance`"
          v-model="seance"
          data-field="change-seance"
          class="rounded-md border border-border bg-background px-2 py-1"
        >
          <option value="">—</option>
          <option v-for="t in targets" :key="t.slug" :value="t.slug">{{ t.title }}</option>
        </select>
      </div>
      <div class="flex flex-col gap-1">
        <label :for="`${id}-step`" class="text-sm text-muted-foreground">Étape</label>
        <select
          :id="`${id}-step`"
          v-model="step"
          :disabled="!seance"
          data-field="change-step"
          class="rounded-md border border-border bg-background px-2 py-1"
        >
          <option value="">—</option>
          <option
            v-for="s in steps"
            :key="s.id"
            :value="s.id"
            :disabled="taken.has(`${seance}/${s.id}`)"
          >
            {{ s.label }}
          </option>
        </select>
      </div>
      <Button
        type="button"
        variant="outline"
        :disabled="!seance || !step"
        data-action="add-change"
        @click="add"
      >
        Ajouter un changement
      </Button>
    </div>
  </fieldset>
</template>
