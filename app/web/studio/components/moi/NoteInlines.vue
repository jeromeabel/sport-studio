<script setup lang="ts">
import type { Inline } from "../../../../domain/note-parts";

/** Texte d'une note, élément par élément : jamais de HTML venu de la note. */
defineProps<{ inlines: Inline[] }>();
</script>

<template>
  <template v-for="(i, n) in inlines" :key="n"
    ><a
      v-if="i.type === 'link'"
      :href="i.href"
      target="_blank"
      rel="noopener noreferrer"
      class="underline underline-offset-4"
      >{{ i.text }}</a
    ><strong v-else-if="i.type === 'strong'">{{ i.text }}</strong
    ><em v-else-if="i.type === 'em'">{{ i.text }}</em
    ><code v-else-if="i.type === 'code'" class="rounded bg-surface-2 px-1 text-[0.9em]">{{
      i.text
    }}</code
    ><template v-else>{{ i.text }}</template></template
  >
</template>
