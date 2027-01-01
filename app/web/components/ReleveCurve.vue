<script setup lang="ts">
import { computed } from "vue";
import { dayMonth } from "../../domain/home";
import type { Curve } from "../../domain/releve-curve";

/**
 * Derniers résultats d'un test en courbe : le dernier en clair, sans couleur de réussite ni d'échec.
 * Un dessin seulement : la liste dessous dit les mêmes résultats en texte et permet de les corriger.
 */
const props = defineProps<{ curve: Curve }>();

const WIDTH = 328;
const HEIGHT = 168;
const SIDE = 40;
const TOP = 34;
const BOTTOM = 128;

const points = computed(() =>
  props.curve.points.map((p, i, all) => ({
    ...p,
    cx: SIDE + p.x * (WIDTH - 2 * SIDE),
    cy: BOTTOM - p.height * (BOTTOM - TOP),
    last: i === all.length - 1,
  })),
);
/** Lignes de repère du test (`lignes`), de haut en bas ; leurs libellés sont écrits sous le dessin. */
const marks = computed(() =>
  [...props.curve.lines]
    .sort((a, b) => b.height - a.height)
    .map((l) => ({
      // La valeur est dite une fois : rien à ajouter si le libellé la porte déjà.
      label: l.label.includes(l.text) ? l.label : `${l.label} (${l.text})`,
      y: BOTTOM - l.height * (BOTTOM - TOP),
    })),
);
const marksText = computed(() => {
  const labels = marks.value.map((m) => m.label);
  if (!labels.length) return "";
  return `${labels.length > 1 ? "Pointillés, de haut en bas" : "Pointillé"} : ${labels.join(", ")}.`;
});
const line = computed(() => points.value.map((p) => `${p.cx},${p.cy}`).join(" "));
</script>

<template>
  <figure data-testid="history-curve" class="flex flex-col gap-1">
    <svg :viewBox="`0 0 ${WIDTH} ${HEIGHT}`" class="w-full" aria-hidden="true">
      <line
        v-for="(m, i) in marks"
        :key="i"
        data-testid="curve-line"
        x1="0"
        :x2="WIDTH"
        :y1="m.y"
        :y2="m.y"
        stroke-width="1"
        stroke-dasharray="4 4"
        class="stroke-border-strong"
      />
      <polyline
        :points="line"
        fill="none"
        stroke-width="3"
        stroke-linejoin="round"
        class="stroke-border-strong"
      />
      <g v-for="p in points" :key="p.id" data-testid="curve-point">
        <circle
          :cx="p.cx"
          :cy="p.cy"
          :r="p.last ? 8 : 5"
          :class="p.last ? 'fill-foreground' : 'fill-border-strong'"
        />
        <text
          :x="p.cx"
          :y="p.cy - 15"
          text-anchor="middle"
          font-size="14"
          :class="p.last ? 'fill-foreground font-bold' : 'fill-muted-foreground'"
        >
          {{ p.text }}
        </text>
        <text
          :x="p.cx"
          :y="HEIGHT - 8"
          text-anchor="middle"
          font-size="13"
          class="fill-muted-foreground"
        >
          {{ dayMonth(p.date) }}
        </text>
      </g>
    </svg>
    <figcaption class="text-sm text-muted-foreground">
      {{ curve.caption }} <span v-if="marksText" class="block">{{ marksText }}</span>
    </figcaption>
  </figure>
</template>
