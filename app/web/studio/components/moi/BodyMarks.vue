<script setup lang="ts">
import { computed } from "vue";
import type { Endroit } from "../../../../domain/fiche";
import { BACK, BODY_HALF, FRONT } from "../../../lib/body-map";

/**
 * Silhouettes de face et de dos, un numéro par endroit surveillé : toucher un numéro l'ouvre dans la
 * liste. Avec `pose`, un seul endroit, et toucher le corps pose ou ôte un point.
 */
const props = defineProps<{ endroits: Endroit[]; selected?: string | null; pose?: string }>();
const emit = defineEmits<{
  select: [id: string];
  point: [point: { face: "face" | "dos"; x: number; y: number }];
}>();
const HALVES = ["", "translate(200 0) scale(-1 1)"];
const faces = computed(() =>
  (["face", "dos"] as const).map((face) => ({
    face,
    name: face === "face" ? "Face" : "Dos",
    parts: face === "face" ? FRONT : BACK,
    marks: props.endroits.flatMap((e, i) =>
      props.pose && e.id !== props.pose
        ? []
        : e.points
            .filter((p) => p.face === face)
            .map((p) => ({ id: e.id, titre: e.titre, x: p.x, y: p.y, n: i + 1 })),
    ),
  })),
);
function touch(e: MouseEvent, face: "face" | "dos"): void {
  if (!props.pose) return;
  const svg = e.currentTarget as SVGSVGElement;
  const matrix = svg.getScreenCTM();
  if (!matrix) return;
  const at = new DOMPoint(e.clientX, e.clientY).matrixTransform(matrix.inverse());
  emit("point", { face, x: Math.round(at.x), y: Math.round(at.y) });
}
</script>

<template>
  <div class="bodies" :class="{ pose }">
    <figure v-for="f in faces" :key="f.face">
      <svg viewBox="18 4 164 424" @click="touch($event, f.face)">
        <g v-for="h in HALVES" :key="h" :transform="h || undefined">
          <path class="body" :d="BODY_HALF" />
          <path v-for="(p, i) in f.parts" :key="i" class="part" :d="p.d" />
        </g>
        <template v-for="(m, i) in f.marks" :key="i">
          <g v-if="pose" class="mark" data-mark>
            <circle :cx="m.x" :cy="m.y" r="12" />
            <text :x="m.x" :y="m.y + 5">{{ m.n }}</text>
          </g>
          <g
            v-else
            class="mark touch"
            :class="{ on: selected === m.id }"
            role="button"
            tabindex="0"
            :aria-pressed="selected === m.id"
            :aria-label="m.titre"
            data-mark
            @click="emit('select', m.id)"
            @keydown.enter.space.prevent="emit('select', m.id)"
          >
            <circle :cx="m.x" :cy="m.y" r="12" />
            <text :x="m.x" :y="m.y + 5">{{ m.n }}</text>
          </g>
        </template>
      </svg>
      <figcaption>{{ f.name }}</figcaption>
    </figure>
  </div>
</template>

<style scoped>
.bodies {
  display: flex;
  gap: 1rem;
}
figure {
  color: var(--muted-foreground);
  font-size: 0.875rem;
  text-align: center;
}
svg {
  display: block;
  width: 8.75rem;
  margin-bottom: 0.5rem;
}
.pose svg {
  cursor: crosshair;
}
.body {
  fill: var(--surface-2);
}
.pose .body {
  fill: var(--border);
}
.part {
  fill: var(--foreground);
  fill-opacity: 0.12;
}
.mark circle {
  fill: var(--status-warning);
}
.mark text {
  fill: var(--background);
  font-size: 14px;
  font-weight: 700;
  text-anchor: middle;
}
.touch {
  cursor: pointer;
  outline: none;
}
.on circle {
  stroke: var(--foreground);
  stroke-width: 4;
}
.touch:focus-visible circle {
  stroke: var(--primary);
  stroke-width: 4;
}
</style>
