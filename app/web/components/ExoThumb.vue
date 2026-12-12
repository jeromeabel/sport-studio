<script setup lang="ts">
import { computed } from "vue";
import type { SeanceType } from "../../domain/schema";
import { usePostureUrl } from "../composables/usePostureUrl";
import { seanceIcon } from "../lib/seance-icons";
import { appDeps } from "../stores/app";

/**
 * Vignette d'un exercice (lot 14d) : la posture sur une petite plaque papier ; sans posture, un
 * carré `surface-2` avec l'icône du type (repère décoratif, le nom est à côté).
 * `url` : URL déjà résolue (aperçu du studio) ; sinon `image` est lue en IndexedDB.
 * `small` : 48 px (rangées du catalogue) au lieu de 64 px (étapes d'une séance).
 */
const props = defineProps<{
  image?: string | undefined;
  url?: string | undefined;
  alt?: string | undefined;
  type?: SeanceType | undefined;
  small?: boolean;
}>();
const stored = usePostureUrl(appDeps.db, () => (props.url === undefined ? props.image : undefined));
const src = computed(() => props.url ?? stored.value);
const icon = computed(() => seanceIcon(props.type));
</script>

<template>
  <img
    v-if="src"
    :src="src"
    :alt="alt ?? ''"
    data-testid="posture"
    class="shrink-0 rounded-xl bg-plate object-contain p-0.5"
    :class="small ? 'size-12' : 'size-16'"
  />
  <span
    v-else
    data-testid="posture-slot"
    class="flex shrink-0 items-center justify-center rounded-xl bg-surface-2 text-muted-foreground"
    :class="small ? 'size-12' : 'size-16'"
    aria-hidden="true"
  >
    <component :is="icon" :class="small ? 'size-5' : 'size-6'" />
  </span>
</template>
