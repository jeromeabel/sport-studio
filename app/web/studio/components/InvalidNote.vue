<script setup lang="ts">
import { computed } from "vue";

/** Note rejetée par `checkStudio` : lecture seule, correction dans Obsidian. */
const props = defineProps<{
  note: { path: string; text: string; errors: string[] };
  root: string;
}>();

const href = computed(
  () => `obsidian://open?path=${encodeURIComponent(`${props.root}/${props.note.path}`)}`,
);
</script>

<template>
  <div class="flex flex-col gap-2 border border-destructive p-3" data-testid="invalid-note">
    <p class="font-medium">{{ note.path }} — note invalide, lecture seule</p>
    <ul class="list-disc pl-5 text-sm text-destructive">
      <li v-for="e in note.errors" :key="e">{{ e }}</li>
    </ul>
    <a :href="href" class="self-start text-sm underline underline-offset-4">Ouvrir dans Obsidian</a>
    <details>
      <summary class="cursor-pointer text-sm text-muted-foreground">Texte de la note</summary>
      <pre class="mt-2 overflow-x-auto bg-surface p-2 text-sm">{{ note.text }}</pre>
    </details>
  </div>
</template>
