<script setup lang="ts">
import { computed, ref } from "vue";
import { visibleSteps } from "../../domain/ladder";
import { valueText, type Repere } from "../../domain/reperes";
import ExoThumb from "./ExoThumb.vue";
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
const chosen = computed(() => (model.value ? entry(model.value - 1) : null));
</script>

<template>
  <!-- Jamais sous ses rangées : à l'étroit, l'image cède la première (jusqu'à 6rem, hauteur posée
       pour que la taille de l'image ne compte pas), puis l'écran défile. -->
  <div class="flex flex-1 flex-col gap-2" data-stable="image" data-testid="ladder">
    <div class="flex h-24 grow basis-24 flex-col">
      <PalierPlate v-if="chosen" :image="chosen.image" :text="chosen.text" fill />
      <div v-else class="min-h-0 flex-1 rounded-xl bg-surface-2" data-testid="ladder-empty" />
    </div>
    <ul class="flex shrink-0 flex-col gap-1" aria-label="Versions">
      <li v-for="row in rows" :key="row.kind === 'step' ? row.index : `fold-${row.from}`">
        <button
          v-if="row.kind === 'fold'"
          type="button"
          class="flex min-h-12 w-full items-center rounded-xl border-2 border-dashed border-border px-3 text-base text-muted-foreground"
          data-testid="ladder-fold"
          @click="open = new Set(open).add(row.from)"
        >
          {{ row.to - row.from + 1 }} versions
        </button>
        <button
          v-else
          type="button"
          class="flex min-h-12 w-full items-center gap-3 rounded-xl border-2 px-1 text-left"
          :class="model === row.index + 1 ? 'border-accent' : 'border-transparent'"
          :aria-pressed="model === row.index + 1"
          data-testid="ladder-row"
          @click="model = row.index + 1"
        >
          <ExoThumb :image="entry(row.index).image ?? undefined" small />
          <span class="min-w-0 flex-1 text-base leading-tight">
            {{ entry(row.index).text }}
            <span
              v-if="current === row.index + 1 || row.index === 0 || row.index === n - 1"
              class="block text-sm text-muted-foreground"
            >
              <template v-if="current === row.index + 1">La dernière fois</template>
              <template
                v-if="current === row.index + 1 && (row.index === 0 || row.index === n - 1)"
              >
                ·
              </template>
              <template v-if="row.index === n - 1 && n > 1">le plus dur</template>
              <template v-else-if="row.index === 0 && n > 1">le plus simple</template>
            </span>
          </span>
        </button>
      </li>
    </ul>
  </div>
</template>
