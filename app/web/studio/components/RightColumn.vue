<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { useClaude } from "../claude";
import { useColumns, type RightTab } from "../columns";
import { useDesk } from "../desk";
import ClaudePanel from "./claude/ClaudePanel.vue";
import ReferencesPanel from "./refs/ReferencesPanel.vue";

/**
 * Colonne de droite : de quoi avancer sur l'écran ouvert, les références, Claude. Le premier onglet
 * reste monté (recherche, défilement, aperçu) ; les deux autres naissent quand on les ouvre.
 */
const props = defineProps<{ work: string }>();
const cols = useColumns();
const desk = useDesk();
const claude = useClaude();

const tabs = computed<{ id: RightTab; label: string }[]>(() => [
  { id: "work", label: props.work },
  { id: "refs", label: "Références" },
  { id: "claude", label: "Claude" },
]);
const seen = ref(new Set<RightTab>([cols.tab]));
watch(
  () => cols.tab,
  (t) => seen.value.add(t),
);
// La fiche d'un exercice s'ouvre dans le premier onglet.
watch(
  () => desk.sheet,
  (s) => {
    if (s) cols.openTab("work");
  },
);

const strip = ref<HTMLElement | null>(null);
function move(e: KeyboardEvent): void {
  const ids = tabs.value.map((t) => t.id);
  const at = ids.indexOf(cols.tab);
  const to =
    e.key === "ArrowRight"
      ? (at + 1) % ids.length
      : e.key === "ArrowLeft"
        ? (at + ids.length - 1) % ids.length
        : e.key === "Home"
          ? 0
          : e.key === "End"
            ? ids.length - 1
            : -1;
  if (to < 0) return;
  e.preventDefault();
  cols.tab = ids[to]!;
  strip.value?.querySelector<HTMLElement>(`#right-tab-${ids[to]}`)?.focus();
}
</script>

<template>
  <div class="flex min-h-0 flex-1 flex-col">
    <div
      ref="strip"
      role="tablist"
      aria-label="Colonne de droite"
      class="flex h-12 shrink-0 items-center gap-0.5 border-b border-border pr-11 pl-2"
      @keydown="move"
    >
      <button
        v-for="t in tabs"
        :id="`right-tab-${t.id}`"
        :key="t.id"
        type="button"
        role="tab"
        :aria-selected="cols.tab === t.id"
        :aria-controls="`right-panel-${t.id}`"
        :tabindex="cols.tab === t.id ? 0 : -1"
        :data-right-tab="t.id"
        class="inline-flex min-h-9 items-center gap-1.5 rounded-lg px-2 text-sm font-semibold whitespace-nowrap"
        :class="
          cols.tab === t.id
            ? 'bg-select text-select-foreground'
            : 'text-muted-foreground hover:bg-surface-2'
        "
        @click="cols.tab = t.id"
      >
        {{ t.label }}
        <span v-if="t.id === 'claude' && claude.busy && cols.tab !== 'claude'" class="sr-only"
          >(répond)</span
        >
      </button>
    </div>
    <div
      v-show="cols.tab === 'work'"
      id="right-panel-work"
      role="tabpanel"
      aria-labelledby="right-tab-work"
      class="flex min-h-0 flex-1 flex-col"
    >
      <slot />
    </div>
    <div
      v-if="seen.has('refs')"
      v-show="cols.tab === 'refs'"
      id="right-panel-refs"
      role="tabpanel"
      aria-labelledby="right-tab-refs"
      class="flex min-h-0 flex-1 flex-col"
    >
      <ReferencesPanel />
    </div>
    <div
      v-if="seen.has('claude')"
      v-show="cols.tab === 'claude'"
      id="right-panel-claude"
      role="tabpanel"
      aria-labelledby="right-tab-claude"
      class="flex min-h-0 flex-1 flex-col"
    >
      <ClaudePanel />
    </div>
  </div>
</template>
