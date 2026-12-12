<script setup lang="ts">
import { usePostureUrl } from "../composables/usePostureUrl";
import { appDeps } from "../stores/app";

/** Une posture d'exercice, lue en IndexedDB, avec son libellé dessous. Sans image stockée : rien. */
const props = defineProps<{ image: string; label: string }>();
const url = usePostureUrl(appDeps.db, () => props.image);
</script>

<template>
  <figure v-if="url" data-testid="posture" class="flex flex-col gap-1">
    <img
      :src="url"
      :alt="label"
      class="aspect-square w-full rounded-2xl bg-surface object-contain"
    />
    <figcaption v-if="label" class="text-sm text-muted-foreground">{{ label }}</figcaption>
  </figure>
</template>
