<script setup lang="ts">
import { usePostureUrl } from "../composables/usePostureUrl";
import { appDeps } from "../stores/app";

/**
 * Une posture d'exercice, lue en IndexedDB, sur la plaque papier (trait sombre lisible dans les
 * deux thèmes, comme au lecteur), avec son libellé dessous. Sans image stockée : rien.
 */
const props = defineProps<{ image: string; label: string }>();
const url = usePostureUrl(appDeps.db, () => props.image);
</script>

<template>
  <figure v-if="url" data-testid="posture" class="flex flex-col gap-1">
    <div class="plate flex aspect-square w-full rounded-2xl border border-border p-2">
      <img :src="url" :alt="label" class="min-h-0 w-full flex-1 object-contain" />
    </div>
    <figcaption v-if="label" class="text-sm text-muted-foreground">{{ label }}</figcaption>
  </figure>
</template>
