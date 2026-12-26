<script setup lang="ts">
import { MUSCLE_LABELS } from "../../../../domain/body";
import type { Muscle } from "../../../../domain/schema";
import { BACK, BODY_HALF, FRONT, type BodyPart } from "../../../lib/body-map";

/** Silhouettes de face et de dos : toucher une partie du corps la choisit. */
const props = defineProps<{ chosen: Muscle | null }>();
defineEmits<{ pick: [muscle: Muscle] }>();

/** Une partie dessinée des deux côtés n'est un bouton au clavier qu'une fois. */
const seen = new Set<Muscle>();
const once = (parts: readonly BodyPart[]) =>
  [...new Set(parts.map((p) => p.muscle))].map((muscle) => {
    const first = !seen.has(muscle);
    seen.add(muscle);
    return { muscle, first, paths: parts.filter((p) => p.muscle === muscle).map((p) => p.d) };
  });
const faces = [
  { name: "Face", parts: once(FRONT) },
  { name: "Dos", parts: once(BACK) },
];
const HALVES = ["", "translate(200 0) scale(-1 1)"];
</script>

<template>
  <div class="mt-4 flex gap-2">
    <figure v-for="f in faces" :key="f.name" class="text-center">
      <svg viewBox="18 4 164 424" class="block h-60" role="group" :aria-label="f.name">
        <path v-for="h in HALVES" :key="h" class="body" :d="BODY_HALF" :transform="h" />
        <g
          v-for="p in f.parts"
          :key="p.muscle"
          class="part"
          :class="{ on: props.chosen === p.muscle }"
          :data-muscle="p.muscle"
          role="button"
          :tabindex="p.first ? 0 : -1"
          :aria-hidden="p.first ? undefined : true"
          :aria-label="MUSCLE_LABELS[p.muscle]"
          :aria-pressed="props.chosen === p.muscle"
          @click="$emit('pick', p.muscle)"
          @keydown.enter.prevent="$emit('pick', p.muscle)"
          @keydown.space.prevent="$emit('pick', p.muscle)"
        >
          <title>{{ MUSCLE_LABELS[p.muscle] }}</title>
          <template v-for="h in HALVES" :key="h">
            <path v-for="d in p.paths" :key="d" :d="d" :transform="h" />
          </template>
        </g>
      </svg>
      <figcaption class="mt-1.5 text-sm text-muted-foreground">{{ f.name }}</figcaption>
    </figure>
  </div>
</template>

<style scoped>
.body {
  fill: var(--surface-2);
}
.part {
  cursor: pointer;
  fill: var(--sorte-force);
  fill-opacity: 0.18;
  outline: none;
}
.part:hover {
  fill-opacity: 0.45;
}
.part.on {
  fill-opacity: 1;
}
.part:focus-visible {
  stroke: var(--foreground);
  stroke-width: 2.5;
}
</style>
