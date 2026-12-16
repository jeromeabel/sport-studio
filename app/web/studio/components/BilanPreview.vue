<script setup lang="ts">
import { computed } from "vue";
import { choiceMode } from "../../../domain/bilan";
import type { Repere } from "../../../domain/reperes";
import type { Exercise } from "../../../domain/schema";
import { studioImageUrl } from "../store";

/** Aperçu simple d'un test : la question et les choix tels que le bilan les montre (pas un écran fidèle). */
const props = defineProps<{
  question: string;
  kind: Repere["kind"];
  paliers: string[];
  images: (string | null)[];
  exercises: Exercise[];
  unit?: string;
}>();

const mode = computed(() =>
  choiceMode({
    kind: props.kind,
    paliers: props.paliers.filter((p) => p.trim() !== ""),
    images: props.images,
  } as Pick<Repere, "kind" | "paliers" | "images">),
);
const urlOf = (image: string | null): string | undefined => {
  if (!image) return undefined;
  const e = props.exercises.find((x) => x.postures.some((p) => p.image === image));
  return e ? studioImageUrl(e, image) : undefined;
};
const choices = computed(() =>
  props.paliers
    .map((text, i) => ({ text, image: props.images[i] ?? null }))
    .filter((c) => c.text.trim() !== ""),
);
</script>

<template>
  <div class="flex flex-col gap-4" data-testid="bilan-preview" :data-mode="mode">
    <h2 class="text-lg font-semibold">{{ question || "Question" }}</h2>
    <p v-if="mode === 'number'" class="text-sm text-muted-foreground" data-testid="preview-number">
      Une mesure à saisir{{ unit ? ` (${unit})` : "" }}.
    </p>
    <ul
      v-else
      class="grid gap-2"
      :class="mode === 'list' ? 'grid-cols-1' : 'grid-cols-2'"
      data-testid="preview-choices"
    >
      <li
        v-for="(c, i) in choices"
        :key="i"
        class="flex flex-col items-center gap-1 rounded-md border-2 border-border p-2 text-center text-sm"
      >
        <img
          v-if="mode !== 'list' && urlOf(c.image)"
          :src="urlOf(c.image)"
          alt=""
          class="size-20 object-contain"
        />
        <span>{{ c.text }}</span>
      </li>
    </ul>
  </div>
</template>
