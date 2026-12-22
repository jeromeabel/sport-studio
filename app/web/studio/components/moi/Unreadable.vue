<script setup lang="ts">
import { computed } from "vue";
import { useStudioStore } from "../../store";

/** Note illisible : lecture seule ici, jamais écrasée. */
const props = defineProps<{ path: string }>();
const store = useStudioStore();
const href = computed(
  () => `obsidian://open?path=${encodeURIComponent(`${store.state?.root ?? ""}/${props.path}`)}`,
);
</script>

<template>
  <div class="m-6 rounded-2xl border border-destructive p-4" role="alert" data-testid="unreadable">
    <p class="font-semibold">Cette note est illisible.</p>
    <p class="mt-1">Son en-tête est à corriger dans Obsidian ; rien n'est modifié ici.</p>
    <a :href="href" class="mt-2 inline-flex min-h-9 items-center underline underline-offset-4"
      >Ouvrir dans Obsidian</a
    >
  </div>
</template>
