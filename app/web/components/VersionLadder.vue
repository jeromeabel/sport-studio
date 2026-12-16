<script setup lang="ts">
import { computed, ref } from "vue";
import { visibleSteps } from "../../domain/ladder";
import { valueText, type Repere } from "../../domain/reperes";
import { Info } from "@lucide/vue";
import PalierPlate from "./PalierPlate.vue";

/**
 * Échelle des versions d'un exercice (lot 18) : la grande image du choix, dessous les versions du
 * plus dur au plus simple. `current` : version de la dernière fois (rang à partir de 1) ; elle est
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
      index: row.to - k,
    }));
  });
});
const entry = (index: number) => ({
  value: index + 1,
  text: valueText(props.repere, index + 1),
  image: props.repere.images?.[index] ?? null,
});
const info = ref<Set<number>>(new Set());
function toggleInfo(index: number): void {
  const next = new Set(info.value);
  if (!next.delete(index)) next.add(index);
  info.value = next;
}
</script>

<template>
  <!-- Grille de 2 : l'image de chaque version, grande, et son nom. La sélection est un contour
       épais déjà présent (transparent) : rien ne bouge au choix. ⓘ déplie le texte complet. -->
  <ul
    class="grid grid-cols-2 content-start gap-2"
    aria-label="Versions"
    data-stable="image"
    data-testid="ladder"
  >
    <li
      v-for="row in rows"
      :key="row.kind === 'step' ? row.index : `fold-${row.from}`"
      :class="row.kind === 'fold' ? 'col-span-2' : ''"
    >
      <button
        v-if="row.kind === 'fold'"
        type="button"
        class="flex min-h-12 w-full items-center justify-center rounded-xl border-2 border-dashed border-border px-3 text-base text-muted-foreground"
        data-testid="ladder-fold"
        @click="open = new Set(open).add(row.from)"
      >
        {{ row.to - row.from + 1 }} versions
      </button>
      <div
        v-else
        class="relative flex h-full flex-col rounded-2xl border-4"
        :class="model === row.index + 1 ? 'border-accent' : 'border-transparent'"
      >
        <button
          type="button"
          class="flex min-h-12 w-full flex-1 flex-col gap-1 rounded-xl p-1 text-left"
          :aria-pressed="model === row.index + 1"
          data-testid="ladder-row"
          @click="model = row.index + 1"
        >
          <PalierPlate :image="entry(row.index).image" :text="entry(row.index).text" />
          <span
            class="block px-1 pr-11 text-base leading-tight"
            :class="info.has(row.index) ? '' : 'line-clamp-2'"
          >
            {{ entry(row.index).text }}
          </span>
          <span
            v-if="current === row.index + 1 || row.index === 0 || row.index === n - 1"
            class="block px-1 text-sm text-muted-foreground"
          >
            <template v-if="current === row.index + 1">La dernière fois</template>
            <template v-if="current === row.index + 1 && (row.index === 0 || row.index === n - 1)">
              ·
            </template>
            <template v-if="row.index === n - 1 && n > 1">le plus dur</template>
            <template v-else-if="row.index === 0 && n > 1">le plus simple</template>
          </span>
        </button>
        <button
          type="button"
          class="absolute right-0 bottom-0 flex size-12 items-center justify-center rounded-full text-muted-foreground"
          :aria-label="`Voir tout le texte : ${entry(row.index).text}`"
          :aria-expanded="info.has(row.index)"
          data-testid="ladder-info"
          @click="toggleInfo(row.index)"
        >
          <Info class="size-5" />
        </button>
      </div>
    </li>
  </ul>
</template>
