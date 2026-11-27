<script setup lang="ts">
import { DAYS, type Day } from "../../../domain/schema";

/** Jours de l'étape en puces L→D ; aucune puce = tous les jours (`undefined`). */
const props = defineProps<{ modelValue: Day[] | undefined }>();
const emit = defineEmits<{ "update:modelValue": [Day[] | undefined] }>();

const LETTERS: Record<Day, string> = {
  lun: "L",
  mar: "M",
  mer: "M",
  jeu: "J",
  ven: "V",
  sam: "S",
  dim: "D",
};

const on = (d: Day) => props.modelValue?.includes(d) === true;

function toggle(d: Day): void {
  const next = DAYS.filter((x) => (x === d ? !on(x) : on(x)));
  emit("update:modelValue", next.length > 0 ? next : undefined);
}
</script>

<template>
  <fieldset class="flex items-center gap-1">
    <legend class="sr-only">Jours</legend>
    <button
      v-for="d in DAYS"
      :key="d"
      type="button"
      :aria-pressed="on(d)"
      :aria-label="d"
      :data-day="d"
      class="size-8 rounded-md border border-border text-sm aria-pressed:bg-primary aria-pressed:text-primary-foreground"
      @click="toggle(d)"
    >
      {{ LETTERS[d] }}
    </button>
    <span class="ml-2 text-sm text-muted-foreground">
      {{ modelValue?.length ? "" : "tous les jours" }}
    </span>
  </fieldset>
</template>
