<script setup lang="ts">
import { computed, ref } from "vue";
import { visibleSteps } from "../../domain/ladder";
import { valueText, type Repere } from "../../domain/reperes";
import LevelRow from "./LevelRow.vue";

/**
 * Échelle des versions d'un exercice (lots 18, 20) : une ligne par version, numérotée, du plus
 * simple au plus dur. `current` : version de la dernière fois (rang à partir de 1) ; elle est
 * choisie à l'ouverture. Au-delà de six versions, celles loin de la courante se replient.
 */
const props = defineProps<{ repere: Repere & { kind: "palier" }; current: number | null }>();
const model = defineModel<number | null>({ required: true });
if (model.value === null && props.current !== null) model.value = props.current;

const n = computed(() => props.repere.paliers.length);
const open = ref<Set<number>>(new Set());
const rows = computed(() => {
  const list = visibleSteps(n.value, props.current === null ? null : props.current - 1);
  return list.flatMap((row) => {
    if (row.kind === "step" || !open.value.has(row.from)) return [row];
    return Array.from({ length: row.to - row.from + 1 }, (_, k) => ({
      kind: "step" as const,
      index: row.from + k,
    }));
  });
});
const textOf = (index: number) => valueText(props.repere, index + 1);
const imageOf = (index: number) => props.repere.images?.[index] ?? null;
function subOf(index: number): string {
  const parts = [];
  if (props.current === index + 1) parts.push("La dernière fois");
  if (n.value > 1 && index === 0) parts.push("le plus simple");
  if (n.value > 1 && index === n.value - 1) parts.push("le plus dur");
  return parts.join(" · ");
}
</script>

<template>
  <!-- Même contour partout : la sélection change sa couleur, jamais la taille. -->
  <ul
    class="flex flex-col gap-2"
    aria-label="Versions, du plus simple au plus dur"
    data-stable="image"
    data-testid="ladder"
  >
    <li v-for="row in rows" :key="row.kind === 'step' ? row.index : `fold-${row.from}`">
      <button
        v-if="row.kind === 'fold'"
        type="button"
        class="flex min-h-12 w-full items-center justify-center rounded-2xl border-2 border-dashed border-border px-3 text-base text-muted-foreground"
        data-testid="ladder-fold"
        @click="open = new Set(open).add(row.from)"
      >
        {{ row.to - row.from + 1 }} versions
      </button>
      <button
        v-else
        type="button"
        class="flex min-h-16 w-full items-center gap-3 rounded-2xl border-2 p-2"
        :class="model === row.index + 1 ? 'border-foreground bg-surface-2' : 'border-border'"
        :aria-pressed="model === row.index + 1"
        data-testid="ladder-row"
        @click="model = row.index + 1"
      >
        <LevelRow
          :rank="row.index + 1"
          :image="imageOf(row.index)"
          :text="textOf(row.index)"
          :sub="subOf(row.index)"
        />
      </button>
    </li>
  </ul>
</template>
