<script setup lang="ts">
import { usePostureUrl } from "../composables/usePostureUrl";
import { appDeps } from "../stores/app";

/** Image d'un palier sur plaque papier ; texte seul (`image` nul) : le texte sur la même plaque. */
const props = defineProps<{ image: string | null; text: string }>();
const src = usePostureUrl(appDeps.db, () => props.image ?? undefined);
</script>

<template>
  <span class="flex aspect-[4/3] items-center justify-center rounded-xl bg-plate p-1">
    <img v-if="src" :src="src" alt="" data-testid="palier-image" class="size-full object-contain" />
    <span
      v-else-if="!image"
      data-testid="palier-text"
      class="px-2 text-center text-sm font-semibold text-[var(--plate-foreground)]"
      >{{ text }}</span
    >
  </span>
</template>
