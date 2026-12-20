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
const line = computed(() => points.value.map((p) => `${p.cx},${p.cy}`).join(" "));
</script>

<template>
  <figure data-testid="history-curve" class="flex flex-col gap-1">
    <svg :viewBox="`0 0 ${WIDTH} ${HEIGHT}`" class="w-full" aria-hidden="true">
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
    <figcaption class="text-sm text-muted-foreground">{{ curve.caption }}</figcaption>
  </figure>
</template>
