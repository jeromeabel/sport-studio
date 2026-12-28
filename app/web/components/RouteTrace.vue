<script setup lang="ts">
import { computed } from "vue";
import { traceBox, type Parcours } from "../../domain/parcours";

/**
 * Dessin d'un parcours. Avec `map` (URL de la carte), la carte passe derrière, toujours en gris
 * sombre, et le tracé clair garde un bord noir : il doit rester ce qu'on voit d'abord.
 */
const props = defineProps<{
  parcours: Pick<Parcours, "trace" | "lieux" | "carte">;
  /** Taille du dessin, en unités ; les épaisseurs et les textes sont à cette échelle. */
  width: number;
  height: number;
  labels?: boolean;
  map?: string | null | undefined;
}>();
type Point = readonly [number, number];
const drawn = computed(() => {
  const trace = props.parcours.trace;
  if (!trace) return null;
  const box = traceBox(trace, props.width / props.height);
  const k = props.width / box.w;
  const at = ([x, y]: Point): Point => [(x - box.x) * k, (y - box.y) * k];
  const points = trace.map(at);
  const { carte } = props.parcours;
  const [x, y] = at([0, 0]);
  return {
    start: points[0]!,
    line: points.map((p) => p.map((v) => v.toFixed(1)).join(",")).join(" "),
    places: (props.labels ? (props.parcours.lieux ?? []) : []).map((l) => {
      const [px, py] = points[l.point]!;
      const left = px > props.width / 2;
      // Un lieu tout en haut garde son nom entier.
      const y = Math.max(py - 9, 13);
      return { nom: l.nom, x: px + (left ? -9 : 9), y, anchor: left ? "end" : "start" };
    }),
    map: carte && props.map && { x, y, w: carte.largeur * k, h: carte.hauteur * k },
  };
});
</script>

<template>
  <svg
    :viewBox="`0 0 ${width} ${height}`"
    class="trace"
    :class="{ mapped: drawn?.map }"
    aria-hidden="true"
    data-testid="route-trace"
  >
    <template v-if="drawn">
      <image
        v-if="drawn.map"
        :href="map!"
        :x="drawn.map.x"
        :y="drawn.map.y"
        :width="drawn.map.w"
        :height="drawn.map.h"
      />
      <polyline v-if="drawn.map" class="halo" :points="drawn.line" />
      <polyline class="line" :points="drawn.line" />
      <circle class="start" :cx="drawn.start[0]" :cy="drawn.start[1]" r="4.5" />
      <text v-for="p in drawn.places" :key="p.nom" :x="p.x" :y="p.y" :text-anchor="p.anchor">
        {{ p.nom }}
      </text>
    </template>
  </svg>
</template>

<style scoped>
.trace {
  display: block;
  width: 100%;
}
polyline {
  fill: none;
  stroke-linecap: round;
  stroke-linejoin: round;
}
.line {
  stroke: currentColor;
  stroke-width: 2.5;
}
.start {
  fill: currentColor;
}
text {
  fill: currentColor;
  font-size: 12px;
  font-weight: 600;
}
.mapped {
  border-radius: 0.6rem;
  background: oklch(0.2 0.01 70);
  color: var(--state-rest);
}
.mapped image {
  filter: grayscale(1) invert(1) brightness(0.6);
}
.mapped .line {
  stroke-width: 3;
}
.halo {
  stroke: oklch(0.12 0.01 70);
  stroke-width: 6.5;
}
.mapped .start,
.mapped text {
  stroke: oklch(0.12 0.01 70);
  stroke-width: 3;
  paint-order: stroke;
}
</style>
