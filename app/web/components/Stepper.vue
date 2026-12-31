<script setup lang="ts">
import { ref, watch } from "vue";
import { Minus, Plus } from "@lucide/vue";
import { Button } from "@/components/ui/button";

const model = defineModel<number>({ required: true });
const props = withDefaults(
  defineProps<{
    label: string;
    step?: number;
    min?: number;
    unit?: string;
    /** La valeur se tape aussi, à l'unité près (− et + gardent leur pas). */
    editable?: boolean;
  }>(),
  {
    step: 1,
    min: 1,
    unit: "",
  },
);

const set = (v: number) => (model.value = Math.max(props.min, v));

const typed = ref(String(model.value));
const reset = () => (typed.value = String(model.value));
watch(model, reset);
/** Un texte vide ou trop petit ne change rien ; la dernière valeur valable revient en sortant. */
function onType(e: Event): void {
  typed.value = (e.target as HTMLInputElement).value;
  const text = typed.value.trim();
  if (/^\d{1,3}$/.test(text) && Number(text) >= props.min) model.value = Number(text);
}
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
      <label
        v-if="editable"
        class="flex h-12 w-28 shrink-0 items-center justify-center gap-1 rounded-xl border border-border-strong bg-background text-xl leading-none font-semibold has-[input:focus-visible]:outline-3 has-[input:focus-visible]:outline-offset-2 has-[input:focus-visible]:outline-ring"
      >
        <input
          :value="typed"
          inputmode="numeric"
          autocomplete="off"
          maxlength="3"
          class="min-w-0 bg-transparent text-center tabular-nums outline-none!"
          :style="{ width: `calc(${Math.max(1, typed.length)}ch + 2px)` }"
          :aria-label="unit ? `${label} (${unit})` : label"
          @focus="($event.target as HTMLInputElement).select()"
          @input="onType"
          @blur="reset"
          @keydown.enter="($event.target as HTMLInputElement).blur()"
        />
        <span v-if="unit" aria-hidden="true">{{ unit }}</span>
      </label>
      <output
        v-else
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
