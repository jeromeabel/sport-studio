<script setup lang="ts">
import { onMounted, ref, watch } from "vue";

/** Texte lu tel quel, corrigé sur place : on le touche, on écrit, Entrée ou un clic ailleurs finit. */
const props = defineProps<{ value: string; label: string; field: string }>();
const emit = defineEmits<{ edit: [text: string] }>();

const el = ref<HTMLElement | null>(null);
/** Texte à l'arrivée dans le champ : un champ vidé y revient. */
let start = props.value;
let focused = false;

const clean = (s: string | null | undefined): string => (s ?? "").replace(/\s+/g, " ").trim();
const head = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);
const write = (): void => {
  if (el.value && el.value.textContent !== props.value) el.value.textContent = props.value;
};
onMounted(write);
watch(
  () => props.value,
  (value) => {
    const shown = clean(el.value?.textContent);
    // Pendant la frappe, le curseur ne bouge pas : seul un vrai changement (« Annuler ») réécrit.
    if (focused && (!shown || head(shown) === head(value))) return;
    write();
  },
  { flush: "post" },
);

function focus(): void {
  focused = true;
  start = props.value;
}
function input(): void {
  emit("edit", clean(el.value?.textContent) || start);
}
function blur(): void {
  focused = false;
  write();
}
</script>

<template>
  <span
    ref="el"
    class="editable"
    contenteditable="plaintext-only"
    role="textbox"
    spellcheck="false"
    :aria-label="label"
    :data-edit="field"
    @focus="focus"
    @input="input"
    @blur="blur"
    @keydown.enter.prevent="el?.blur()"
  />
</template>

<style scoped>
.editable {
  border-radius: 0.25rem;
  cursor: text;
}
.editable:hover {
  background: var(--surface-2);
}
.editable:focus {
  outline: 2px solid var(--primary);
  outline-offset: 4px;
}
</style>
