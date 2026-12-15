<script setup lang="ts">
import { usePostureUrl } from "../composables/usePostureUrl";
import { appDeps } from "../stores/app";

/**
 * Image d'un palier sur plaque papier ; texte seul (`image` nul) : le texte sur la même plaque.
 * `fill` : la plaque prend la place donnée au lieu du format 4/3 (deux grandes images du bilan).
 */
const props = defineProps<{ image: string | null; text: string; fill?: boolean }>();
const src = usePostureUrl(appDeps.db, () => props.image ?? undefined);
</script>

<template>
  <span
    class="flex items-center justify-center rounded-xl bg-plate p-1"
    :class="fill ? 'min-h-0 flex-1' : 'aspect-[4/3]'"
  >
    <img v-if="src" :src="src" alt="" data-testid="palier-image" class="size-full object-contain" />
    <span
      v-else-if="!image"
      data-testid="palier-text"
      class="px-2 text-center text-sm font-semibold text-[var(--plate-foreground)]"
      >{{ text }}</span
    >
  </span>
</template>
