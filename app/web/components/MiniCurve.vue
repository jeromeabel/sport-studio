<script setup lang="ts">
import { computed } from "vue";
import type { Curve } from "../../domain/releve-curve";

/**
 * Mini-courbe d'une tuile de test clé (lot 21) : les derniers résultats, sans légende ni chiffre
 * (la valeur et la ligne sont dites en texte à côté). Trait au premier plan, dernier point en
 * accent, lignes de repère en tirets neutres ; `steps` : niveaux en marches.
 */
const props = defineProps<{ curve: Curve; steps?: boolean }>();

/** Marge haute et basse de 4 unités sur 40 : le trait n'est jamais rogné. */
const W = 100;
const TOP = 4;
const SPAN = 32;
const yOf = (height: number): number => Math.round((TOP + (1 - height) * SPAN) * 10) / 10;
const xOf = (x: number): number => Math.round(x * W * 10) / 10;

const d = computed(() => {
  const pts = props.curve.points.map((p) => ({ x: xOf(p.x), y: yOf(p.height) }));
  const [first, ...rest] = pts;
  if (!first) return "";
  const head = `M${first.x} ${first.y}`;
  if (props.steps) return [head, ...rest.map((p) => `H${p.x} V${p.y}`)].join(" ");
  return [head, ...rest.map((p) => `L${p.x} ${p.y}`)].join(" ");
});

const last = computed(() => {
  const p = props.curve.points.at(-1);
  return p ? { x: xOf(p.x), y: yOf(p.height) } : null;
});
const lines = computed(() =>
  props.curve.lines.map((l, i) => ({ y: yOf(l.height), key: `${l.height}-${i}` })),
);
</script>

<template>
  <svg
    data-testid="mini-curve"
    :data-steps="steps ? 'true' : undefined"
    viewBox="0 0 100 40"
    preserveAspectRatio="none"
    aria-hidden="true"
    class="block h-10 w-full overflow-visible"
  >
    <line
      v-for="l in lines"
      :key="l.key"
      data-testid="mini-line"
      x1="0"
      :y1="l.y"
      x2="100"
      :y2="l.y"
      stroke-dasharray="3 3"
      stroke-width="1"
      vector-effect="non-scaling-stroke"
      style="stroke: var(--border-strong)"
    />
    <path
      data-testid="mini-path"
      :d="d"
      fill="none"
      stroke-width="2"
      stroke-linejoin="round"
      stroke-linecap="round"
      vector-effect="non-scaling-stroke"
      style="stroke: var(--foreground)"
    />
    <line
      v-if="last"
      data-testid="mini-last"
      :x1="last.x"
      :y1="last.y"
      :x2="last.x"
      :y2="last.y"
      stroke-width="8"
      stroke-linecap="round"
      vector-effect="non-scaling-stroke"
      style="stroke: var(--accent)"
    />
  </svg>
</template>
