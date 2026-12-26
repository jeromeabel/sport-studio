<script setup lang="ts">
import { computed } from "vue";
import { MUSCLE_LABELS } from "../../domain/body";
import type { MuscleRole } from "../../domain/coverage";
import { MUSCLES, type Muscle } from "../../domain/schema";
import { BACK, BODY_HALF, FRONT, mapLabels, type MuscleRoles } from "../lib/body-map";

/**
 * Silhouette face / dos, noms écrits et reliés par un trait. Principal plein, en aide clair et
 * cerné, souplesse en pointillé : jamais la couleur seule, le nom principal est aussi en gras.
 * `wide` : place d'ordinateur ; sinon les noms restent lisibles dans une carte de 360 px.
 */
const props = defineProps<{
  roles: MuscleRoles;
  wide?: boolean;
  /** Force de la teinte par muscle, de 0 à 1 ; absente : pleine. */
  tints?: Partial<Record<Muscle, number>>;
}>();

/** Largeur utile d'une face : mains comprises, de x = 24 à x = 176. */
const INSET = 24;
const FACE = 152;
const font = computed(() => (props.wide ? 15 : 28));
const margin = computed(() => font.value * 6.8 + 10);
const box = computed(() => ({ width: 2 * (margin.value + FACE) + 8, height: 432 + font.value }));

const faces = computed(() =>
  (
    [
      { name: "face", side: "left", parts: FRONT, dx: margin.value - INSET },
      { name: "dos", side: "right", parts: BACK, dx: margin.value + FACE + 8 - INSET },
    ] as const
  ).map((f) => ({
    ...f,
    labels: mapLabels(f.parts, props.roles, f.side, font.value * 1.3),
    edge: f.side === "left" ? INSET - 6 : 200 - INSET + 6,
    out: f.side === "left" ? -1 : 1,
  })),
);

const ROLE_TEXT: Record<MuscleRole, string> = {
  principal: "principal",
  aide: "en aide",
  souplesse: "souplesse ou mobilité",
};
const partClass = (m: Muscle): string => props.roles[m] ?? "none";
const description = computed(() => {
  const parts = (["principal", "aide", "souplesse"] as const).flatMap((role) => {
    const names = MUSCLES.filter((m) => props.roles[m] === role).map((m) => MUSCLE_LABELS[m]);
    return names.length ? [`${ROLE_TEXT[role]} : ${names.join(", ")}`] : [];
  });
  return `Silhouette de face et de dos. ${parts.join(" ; ")}`;
});
</script>

<template>
  <svg
    data-testid="body-map"
    role="img"
    :aria-label="description"
    :viewBox="`0 0 ${box.width} ${box.height}`"
    class="block h-auto w-full"
  >
    <g v-for="f in faces" :key="f.name" :transform="`translate(${f.dx} 0)`">
      <g v-for="half in ['', 'translate(200 0) scale(-1 1)']" :key="half" :transform="half">
        <path class="body" :d="BODY_HALF" />
        <path
          v-for="p in f.parts"
          :key="p.muscle"
          class="part"
          :class="partClass(p.muscle)"
          :style="{ fillOpacity: tints?.[p.muscle] }"
          :d="p.d"
        />
        <path class="contour" :d="BODY_HALF" />
      </g>
      <g
        v-for="l in f.labels"
        :key="l.muscle"
        :data-label="l.muscle"
        :data-role="l.role"
        :font-size="font"
      >
        <path class="leader" :d="`M${l.x} ${l.y}L${f.edge - f.out * 4} ${l.textY}H${f.edge}`" />
        <circle class="dot" :cx="l.x" :cy="l.y" r="2.5" />
        <text
          :x="f.edge + f.out * 4"
          :y="l.textY + font * 0.34"
          :text-anchor="f.side === 'left' ? 'end' : 'start'"
          :font-weight="l.role === 'principal' ? 700 : 400"
          fill="var(--foreground)"
        >
          {{ l.text }}
        </text>
      </g>
      <text
        x="100"
        :y="420 + font * 0.9"
        text-anchor="middle"
        :font-size="font"
        fill="var(--muted-foreground)"
      >
        {{ f.name }}
      </text>
    </g>
  </svg>
</template>

<style scoped>
.body {
  fill: var(--surface-2);
  stroke: var(--surface-2);
}
.contour {
  fill: none;
  stroke: var(--border-strong);
  stroke-width: 1.4;
}
.part {
  fill: none;
  stroke: var(--border);
}
.principal {
  fill: var(--accent);
  stroke: var(--surface-2);
}
.aide {
  fill: color-mix(in oklab, var(--accent) 35%, transparent);
  stroke: var(--accent);
  stroke-width: 1.4;
}
.souplesse {
  stroke: var(--accent);
  stroke-width: 1.8;
  stroke-dasharray: 4 3;
}
.leader {
  fill: none;
  stroke: var(--border-strong);
}
.dot {
  fill: var(--foreground);
  stroke: var(--background);
}
</style>
