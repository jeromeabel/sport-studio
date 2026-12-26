<script setup lang="ts">
import { ref, watch } from "vue";
import { num } from "../../profil-text";

/** Un champ de volet : le texte part à la frappe, une date ou un nombre une fois fini. */
type Value = string | number | string[] | undefined;
const props = defineProps<{
  label: string;
  kind?: "text" | "long" | "list" | "number" | "date" | "month";
  value: Value;
  required?: boolean;
}>();
const emit = defineEmits<{ change: [value: never] }>();

const show = (v: Value): string =>
  Array.isArray(v) ? v.join("\n") : typeof v === "number" ? num(v) : (v ?? "");
const lines = (t: string): string[] =>
  t
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);
const same = (t: string, v: Value): boolean =>
  Array.isArray(v) ? lines(t).join("\n") === v.join("\n") : t === show(v);

const text = ref(show(props.value));
// Annuler, ou une autre fiche : le champ suit. La frappe en cours n'est jamais réécrite.
watch(
  () => props.value,
  (v) => {
    if (!same(text.value, v)) text.value = show(v);
  },
);
const send = (v: Value) => emit("change", v as never);
function typed(): void {
  if (props.kind === "list") send(lines(text.value));
  else if (!props.kind || props.kind === "text" || props.kind === "long") send(text.value);
}
function done(): void {
  if (props.kind === "date" || props.kind === "month") send(text.value || undefined);
  if (props.kind !== "number") return;
  const n = Number(text.value.trim().replace(",", "."));
  if (!text.value.trim()) send(undefined);
  else if (n > 0) send(n);
  else text.value = show(props.value);
}
</script>

<template>
  <label class="field">
    <span class="field-name"
      >{{ label }}<b v-if="required && !text.trim()" class="need">Nécessaire</b></span
    >
    <textarea
      v-if="kind === 'long' || kind === 'list'"
      v-model="text"
      :rows="kind === 'list' ? 3 : 4"
      @input="typed"
    ></textarea>
    <input
      v-else
      v-model="text"
      :type="kind === 'date' || kind === 'month' ? kind : 'text'"
      :inputmode="kind === 'number' ? 'decimal' : undefined"
      autocomplete="off"
      @input="typed"
      @change="done"
    />
  </label>
</template>
