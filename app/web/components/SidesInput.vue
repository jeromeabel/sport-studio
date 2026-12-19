<script setup lang="ts">
import { computed, ref, watch } from "vue";
import type { Sides } from "../../domain/journal";
import { valueText, type Repere } from "../../domain/reperes";
import LevelRow from "./LevelRow.vue";

/**
 * Résultat d'un test noté par côté (lot 20) : une ligne par niveau, un rond G et un rond D.
 * Le modèle reste `null` tant qu'un côté manque. `allowNone` : ligne « Pas encore » (niveau 0).
 */
const model = defineModel<Sides | null>({ required: true });
const props = defineProps<{ repere: Repere; allowNone?: boolean }>();

const SIDES = [
  { key: "left", name: "Gauche", letter: "G" },
  { key: "right", name: "Droite", letter: "D" },
] as const;

const picked = ref<{ left: number | null; right: number | null }>({ left: null, right: null });
watch(
  model,
  (m) => {
    if (m) picked.value = { ...m };
  },
  { immediate: true },
);

const rows = computed(() => {
  const r = props.repere;
  const levels = r.paliers.map((_, i) => ({
    value: i + 1,
    text: valueText(r, i + 1),
    image: r.images?.[i] ?? null,
  }));
  return props.allowNone ? [...levels, { value: 0, text: valueText(r, 0), image: null }] : levels;
});

function pick(side: "left" | "right", value: number): void {
  picked.value = { ...picked.value, [side]: value };
  const { left, right } = picked.value;
  if (left !== null && right !== null) model.value = { left, right };
}
</script>

<template>
  <div class="flex flex-col gap-2" data-testid="sides">
    <div class="flex justify-end gap-2 pr-2 text-sm text-muted-foreground" aria-hidden="true">
      <span v-for="s in SIDES" :key="s.key" class="w-12 text-center">{{ s.name }}</span>
    </div>
    <ul class="flex flex-col gap-2" data-stable="image">
      <li
        v-for="row in rows"
        :key="row.value"
        class="flex min-h-16 items-center gap-2 rounded-2xl bg-surface p-2"
        data-testid="side-row"
      >
        <LevelRow :image="row.image" :text="row.text" />
        <button
          v-for="s in SIDES"
          :key="s.key"
          type="button"
          class="size-12 shrink-0 rounded-full border text-base font-semibold"
          :class="
            picked[s.key] === row.value
              ? 'border-primary bg-primary text-primary-foreground'
              : 'border-muted-foreground'
          "
          :aria-pressed="picked[s.key] === row.value"
          :aria-label="`${s.name} : ${row.text}`"
          :data-testid="`side-${s.key}`"
          @click="pick(s.key, row.value)"
        >
          {{ s.letter }}
        </button>
      </li>
    </ul>
    <p class="text-sm text-muted-foreground">Le niveau retenu est celui du côté le moins facile.</p>
  </div>
</template>
