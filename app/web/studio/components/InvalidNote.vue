<script setup lang="ts">
import { computed } from "vue";
import { withoutPaths } from "../text";

/** Note rejetée par `checkStudio` : lecture seule, correction dans Obsidian. */
const props = defineProps<{
  note: { path: string; text: string; errors: string[] };
  root: string;
}>();

/** Nom du fichier seul : jamais de chemin à l'écran. */
const name = computed(() => props.note.path.split("/").at(-1)!.replace(/\.md$/, ""));
const href = computed(
  () => `obsidian://open?path=${encodeURIComponent(`${props.root}/${props.note.path}`)}`,
);
</script>

<template>
  <div class="flex flex-col gap-2 border border-destructive p-3" data-testid="invalid-note">
    <p class="font-medium">{{ name }} : cette note a une erreur, elle se corrige dans Obsidian</p>
    <ul class="list-disc pl-5 text-sm text-destructive">
      <li v-for="e in note.errors" :key="e">{{ withoutPaths(e, note.path) }}</li>
    </ul>
    <a :href="href" class="self-start text-sm underline underline-offset-4">Ouvrir dans Obsidian</a>
    <details>
      <summary class="cursor-pointer text-sm text-muted-foreground">Texte de la note</summary>
      <pre class="mt-2 overflow-x-auto bg-surface p-2 text-sm">{{ note.text }}</pre>
    </details>
  </div>
</template>
