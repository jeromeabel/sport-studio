<script setup lang="ts">
import { computed, reactive, useId, watch } from "vue";
import { deepEqualDose } from "../../../domain/dose-view";
import { formatRangeInput, parseRangeInput } from "../../../domain/studio-edit";
import type { Dose } from "../../../domain/schema";

/**
 * Formulaire de dose partagé (exercice, étape, change) : texte `12` ou `8-12`, vide = absent.
 * `inline` : six champs courts sur une ligne, sans libellé visible (les en-têtes de colonnes
 * viennent de la phase) ; chaque champ garde son nom pour le lecteur d'écran.
 */
const props = defineProps<{ modelValue: Dose | undefined; resetKey?: number; inline?: boolean }>();
const emit = defineEmits<{ "update:modelValue": [Dose | undefined]; valid: [boolean] }>();

const RANGES = ["sets", "reps", "hold", "duration"] as const;
type TextField = (typeof RANGES)[number] | "rest";
const FIELDS: { key: TextField; label: string }[] = [
  { key: "sets", label: "Séries" },
  { key: "reps", label: "Répétitions" },
  { key: "hold", label: "Tenue (s)" },
  { key: "rest", label: "Repos (s)" },
  { key: "duration", label: "Durée (s)" },
];

const id = useId();
const text = reactive<Record<TextField, string>>({
  sets: "",
  reps: "",
  hold: "",
  rest: "",
  duration: "",
});
const side = reactive({ value: false });

function fill(d: Dose | undefined): void {
  for (const k of RANGES) text[k] = formatRangeInput(d?.[k]);
  text.rest = d?.rest === undefined ? "" : String(d.rest);
  side.value = d?.side === true;
}
fill(props.modelValue);

type Parsed = { errors: Partial<Record<TextField, string>>; dose: Dose | undefined };

const parsed = computed<Parsed>(() => {
  const errors: Partial<Record<TextField, string>> = {};
  const dose: Dose = {};
  for (const k of RANGES) {
    const r = parseRangeInput(text[k]);
    if (!r.ok) errors[k] = r.error;
    else if (r.value !== undefined) dose[k] = r.value;
  }
  const rest = parseRangeInput(text.rest);
  if (!rest.ok) errors.rest = rest.error;
  else if (Array.isArray(rest.value)) errors.rest = "Saisir un seul entier (secondes).";
  else if (rest.value !== undefined) dose.rest = rest.value;
  if (side.value) dose.side = true;
  return { errors, dose: Object.keys(dose).length > 0 ? dose : undefined };
});

// Égalité profonde : une même dose dont les clés sont dans un autre ordre n'est pas un changement.
const same = (a: Dose | undefined, b: Dose | undefined) => deepEqualDose(a, b);

// Une dose changée de l'extérieur (rechargement) remplace la saisie.
watch(
  () => props.modelValue,
  (d, previous) => {
    // Une copie identique du parent (édition ailleurs dans la séance) ne doit pas effacer une saisie invalide.
    if (!same(d, previous) && !same(d, parsed.value.dose)) fill(d);
  },
);

// Rechargement explicite (même dose, autre objet) : la saisie, même invalide, est abandonnée.
// Une valeur identique ne se distingue pas d'une copie du parent, d'où une clé dédiée.
watch(
  () => props.resetKey,
  () => fill(props.modelValue),
);

const valid = computed(() => Object.keys(parsed.value.errors).length === 0);

// Remplissage depuis l'extérieur (rechargement) : la validité est réémise, sinon le parent
// resterait sur une saisie invalide effacée.
watch(valid, (v) => emit("valid", v));

function changed(): void {
  emit("valid", valid.value);
  if (valid.value && !same(parsed.value.dose, props.modelValue)) {
    emit("update:modelValue", parsed.value.dose);
  }
}
</script>

<template>
  <fieldset v-if="inline" class="flex flex-col gap-1">
    <legend class="sr-only">Dose</legend>
    <div class="grid grid-cols-[repeat(6,3.75rem)] items-center gap-1">
      <input
        v-for="f in FIELDS"
        :key="f.key"
        v-model="text[f.key]"
        :data-field="f.key"
        :aria-label="f.label"
        :aria-invalid="parsed.errors[f.key] ? 'true' : undefined"
        inputmode="numeric"
        placeholder="–"
        class="h-9 w-full rounded-md border border-border bg-background px-1 text-center tabular-nums aria-invalid:border-destructive"
        @input="changed"
      />
      <input
        v-model="side.value"
        type="checkbox"
        data-field="side"
        aria-label="Un côté puis l'autre"
        class="size-5 justify-self-center"
        @change="changed"
      />
    </div>
    <p
      v-for="f in FIELDS.filter((x) => parsed.errors[x.key])"
      :key="f.key"
      :data-error="f.key"
      class="text-sm text-destructive"
    >
      {{ f.label }} : {{ parsed.errors[f.key] }}
    </p>
  </fieldset>
  <fieldset v-else class="flex flex-wrap items-start gap-3">
    <legend class="sr-only">Dose</legend>
    <div v-for="f in FIELDS" :key="f.key" class="flex w-28 flex-col gap-1">
      <label :for="`${id}-${f.key}`" class="text-sm text-muted-foreground">{{ f.label }}</label>
      <input
        :id="`${id}-${f.key}`"
        v-model="text[f.key]"
        :data-field="f.key"
        :aria-invalid="parsed.errors[f.key] ? 'true' : undefined"
        inputmode="numeric"
        class="rounded-md border border-border bg-background px-2 py-1"
        @input="changed"
      />
      <p v-if="parsed.errors[f.key]" :data-error="f.key" class="text-sm text-destructive">
        {{ parsed.errors[f.key] }}
      </p>
    </div>
    <label class="flex items-center gap-2 self-center pt-5 text-sm">
      <input v-model="side.value" type="checkbox" data-field="side" @change="changed" />
      Un côté puis l'autre
    </label>
  </fieldset>
</template>
