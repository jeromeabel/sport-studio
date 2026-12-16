<script setup lang="ts">
import { Minus, Plus } from "@lucide/vue";
import { Button } from "@/components/ui/button";

const model = defineModel<number>({ required: true });
const props = withDefaults(
  defineProps<{ label: string; step?: number; min?: number; unit?: string }>(),
  {
    step: 1,
    min: 1,
    unit: "",
  },
);

const set = (v: number) => (model.value = Math.max(props.min, v));
</script>

<template>
  <div class="flex items-center justify-between gap-3">
    <span class="text-lg">{{ label }}</span>
    <div class="flex items-center gap-2" data-testid="stepper-controls">
      <Button
        type="button"
        variant="outline"
        class="size-12 shrink-0"
        :disabled="model <= min"
        :aria-label="`Diminuer : ${label}`"
        @click="set(model - step)"
      >
        <Minus class="size-5" aria-hidden="true" />
      </Button>
      <output
        class="inline-flex h-12 w-24 shrink-0 items-center justify-center text-center text-xl leading-none font-semibold whitespace-nowrap tabular-nums"
        :aria-label="`${label} : ${model}${unit ? ` ${unit}` : ''}`"
        >{{ unit ? `${model} ${unit}` : model }}</output
      >
      <Button
        type="button"
        variant="outline"
        class="size-12 shrink-0"
        :aria-label="`Augmenter : ${label}`"
        @click="set(model + step)"
      >
        <Plus class="size-5" aria-hidden="true" />
      </Button>
    </div>
  </div>
</template>
