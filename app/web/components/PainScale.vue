<script setup lang="ts">
import { Button } from "@/components/ui/button";
import { intensityText } from "../../domain/pain";

const model = defineModel<number | null>({ default: null });
withDefaults(
  defineProps<{
    label?: string;
    /** Dit à la place du chiffre quand il n'y en a pas. */
    word?: string;
  }>(),
  { label: "Douleur, de 0 à 10", word: undefined },
);

const rows = [
  [0, 1, 2, 3, 4, 5],
  [6, 7, 8, 9, 10],
];
</script>

<template>
  <div class="flex flex-col gap-2">
    <div role="radiogroup" :aria-label="label" class="flex flex-col gap-2">
      <div v-for="(row, i) in rows" :key="i" class="grid grid-cols-6 gap-1">
        <Button
          v-for="n in row"
          :key="n"
          type="button"
          role="radio"
          size="xl"
          variant="outline"
          class="min-w-12 px-0 tabular-nums"
          :class="
            model === n
              ? 'border-foreground bg-foreground text-background hover:bg-foreground hover:text-background'
              : ''
          "
          :aria-checked="model === n"
          :aria-label="`Douleur ${n} sur 10`"
          :data-testid="`pain-${n}`"
          @click="model = model === n ? null : n"
        >
          {{ n }}
        </Button>
      </div>
    </div>
    <p class="flex justify-between gap-2 text-sm text-muted-foreground" data-testid="pain-word">
      <span v-if="model !== null || word" class="font-semibold text-foreground">{{
        model !== null ? intensityText(model) : word
      }}</span>
      <template v-else>
        <span>0 = aucune douleur</span>
        <span>10 = insupportable</span>
      </template>
    </p>
  </div>
</template>
