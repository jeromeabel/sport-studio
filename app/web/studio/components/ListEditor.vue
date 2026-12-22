<script setup lang="ts">
import { useId } from "vue";
import { ArrowDown, ArrowUp, X } from "@lucide/vue";
import { Button } from "@/components/ui/button";

/** Liste de textes d'une ligne : ajouter, retirer, monter, descendre. Rien n'est trié. */
const props = defineProps<{ modelValue: string[]; label: string; suggestions?: string[] }>();
const emit = defineEmits<{ "update:modelValue": [string[]] }>();

const id = useId();

const set = (i: number, value: string) =>
  emit(
    "update:modelValue",
    props.modelValue.map((v, j) => (j === i ? value : v)),
  );
const remove = (i: number) =>
  emit(
    "update:modelValue",
    props.modelValue.filter((_, j) => j !== i),
  );
function move(i: number, by: -1 | 1): void {
  const next = [...props.modelValue];
  [next[i], next[i + by]] = [next[i + by], next[i]];
  emit("update:modelValue", next);
}
const add = () => emit("update:modelValue", [...props.modelValue, ""]);
</script>

<template>
  <fieldset class="flex flex-col gap-2">
    <legend class="mb-1 text-sm text-muted-foreground">{{ label }}</legend>
    <datalist v-if="suggestions?.length" :id="`${id}-suggestions`">
      <option v-for="s in suggestions" :key="s" :value="s" />
    </datalist>
    <div v-for="(item, i) in modelValue" :key="i" class="flex items-center gap-1">
      <input
        :value="item"
        :aria-label="`${label} ${i + 1}`"
        :list="suggestions?.length ? `${id}-suggestions` : undefined"
        class="min-w-0 flex-1 rounded-md border border-border bg-background px-2 py-1 min-h-9"
        @input="set(i, ($event.target as HTMLInputElement).value)"
      />
      <Button
        type="button"
        variant="ghost"
        size="icon-lg"
        :disabled="i === 0"
        :aria-label="`Monter ${i + 1}`"
        @click="move(i, -1)"
      >
        <ArrowUp />
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="icon-lg"
        :disabled="i === modelValue.length - 1"
        :aria-label="`Descendre ${i + 1}`"
        @click="move(i, 1)"
      >
        <ArrowDown />
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="icon-lg"
        :aria-label="`Retirer ${i + 1}`"
        @click="remove(i)"
      >
        <X />
      </Button>
    </div>
    <Button type="button" variant="outline" size="lg" class="self-start" @click="add"
      >Ajouter</Button
    >
  </fieldset>
</template>
