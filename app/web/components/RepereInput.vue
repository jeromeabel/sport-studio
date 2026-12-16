<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { Minus, Plus } from "@lucide/vue";
import { parseValue, valueText, type Repere } from "../../domain/reperes";
import PalierPlate from "./PalierPlate.vue";
import { Button } from "@/components/ui/button";

/**
 * Saisie du résultat d'un test (lot 17) : marches illustrées, marches en lettres ou nombre.
 * Partagée par la feuille « Noter » et l'écran du bilan. `allowNone` : « Pas encore » (valeur 0).
 * `fill` : les vignettes se partagent la hauteur donnée (écran du bilan, sans défiler).
 */
const model = defineModel<number | null>({ required: true });
const props = defineProps<{ repere: Repere; allowNone?: boolean; fill?: boolean }>();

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

/** Marches en toutes lettres (palier seulement) ; `image` : celle de la marche, sinon `null`. */
const choices = computed(() => {
  const r = props.repere;
  const steps = r.paliers.map((_, i) => ({
    value: i + 1,
    text: valueText(r, i + 1),
    image: r.images?.[i] ?? null,
  }));
  return props.allowNone ? [{ value: 0, text: valueText(r, 0), image: null }, ...steps] : steps;
});
const illustrated = computed(() => !!props.repere.images?.some((i) => i));
const columns = computed(() => (props.repere.paliers.length > 4 ? "grid-cols-3" : "grid-cols-2"));

const text = ref("");
const toText = (v: number | null) => (v === null ? "" : String(v).replace(".", ","));
watch(
  model,
  (v) => {
    if (props.repere.kind !== "palier" && v !== parseValue(text.value)) text.value = toText(v);
  },
  { immediate: true },
);
watch(text, (t) => {
  if (props.repere.kind === "palier") return;
  const v = parseValue(t);
  if (v !== model.value) model.value = v;
});
function shift(by: number): void {
  const v = Math.max(0, (parseValue(text.value) ?? 0) + by * STEP[props.repere.kind]);
  text.value = String(Math.round(v * 10) / 10).replace(".", ",");
}
</script>

<template>
  <fieldset
    v-if="repere.kind === 'palier' && illustrated"
    class="grid gap-2"
    data-stable="image"
    :class="[columns, fill ? 'min-h-0 flex-1 auto-rows-[minmax(0,1fr)]' : '']"
  >
    <legend class="sr-only">Résultat</legend>
    <label
      v-for="c in choices"
      :key="c.value"
      data-testid="palier-tile"
      class="flex cursor-pointer flex-col gap-1 rounded-xl border-2 border-transparent p-0.5 has-checked:border-accent has-focus-visible:ring-2 has-focus-visible:ring-ring"
      :class="{ 'min-h-0': fill }"
    >
      <input
        v-model="model"
        type="radio"
        name="palier"
        :value="c.value"
        :aria-label="c.text"
        class="sr-only"
      />
      <PalierPlate :image="c.image" :text="c.text" :fill="fill" />
      <span v-if="c.image" class="text-center text-sm">{{ c.text }}</span>
    </label>
  </fieldset>
  <fieldset v-else-if="repere.kind === 'palier'" class="flex flex-col gap-2">
    <legend class="sr-only">Résultat</legend>
    <label
      v-for="c in choices"
      :key="c.value"
      class="hover-tint flex min-h-12 cursor-pointer items-center gap-3 rounded-2xl border border-border px-3 py-2 text-base has-checked:border-2 has-checked:border-foreground has-checked:font-semibold"
    >
      <input
        v-model="model"
        type="radio"
        name="palier"
        :value="c.value"
        class="size-5 accent-foreground"
      />
      {{ c.text }}
    </label>
  </fieldset>
  <!-- −, champ et + sur une même ligne, centrés sur le champ ; l'unité dessous, hors de l'alignement. -->
  <div v-else class="flex flex-col items-center gap-1">
    <div class="flex items-center justify-center gap-3">
      <Button
        type="button"
        variant="outline"
        class="size-12 shrink-0"
        aria-label="Diminuer"
        @click="shift(-1)"
      >
        <Minus class="size-5" aria-hidden="true" />
      </Button>
      <input
        v-model="text"
        data-stable="chiffre"
        data-chiffre="mesure"
        data-testid="releve-value"
        inputmode="decimal"
        autocomplete="off"
        :aria-label="`${repere.label}, en ${UNIT[repere.kind]}`"
        class="h-12 w-32 rounded-lg border border-border bg-background px-2 py-0 text-center text-3xl leading-none font-bold tabular-nums"
      />
      <Button
        type="button"
        variant="outline"
        class="size-12 shrink-0"
        aria-label="Augmenter"
        @click="shift(1)"
      >
        <Plus class="size-5" aria-hidden="true" />
      </Button>
    </div>
    <span class="text-sm text-muted-foreground" aria-hidden="true">{{ UNIT[repere.kind] }}</span>
  </div>
</template>
