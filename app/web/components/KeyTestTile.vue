<script setup lang="ts">
import { computed } from "vue";
import { ChevronRight } from "@lucide/vue";
import type { KeyTile } from "../../domain/key-tests";
import { reperePart } from "../../domain/reperes";
import { partIcon } from "../lib/seance-icons";
import MiniCurve from "./MiniCurve.vue";

/**
 * Tuile d'un test clé (lot 21) : icône de la partie, nom, ›, dernière valeur, mini-courbe des
 * derniers résultats, puis une ligne neutre (écart depuis le départ, niveau, côté). Toute la tuile
 * ouvre la fiche du test.
 */
const props = defineProps<{ tile: KeyTile }>();
const icon = computed(() => partIcon(reperePart(props.tile.repere)));
</script>

<template>
  <RouterLink
    :to="{ name: 'test', params: { slug: tile.repere.slug } }"
    data-testid="key-tile"
    :data-slug="tile.repere.slug"
    class="hover-tint flex min-h-40 min-w-0 flex-col gap-2 rounded-3xl bg-surface p-4"
  >
    <span data-testid="key-head" class="flex items-start gap-2 text-base leading-snug">
      <!-- Icône et › centrés sur la première ligne du nom (hauteur d'une ligne : 1lh). -->
      <span class="flex h-[1lh] shrink-0 items-center"
        ><component :is="icon" class="size-5" aria-hidden="true"
      /></span>
      <span data-testid="key-label" class="line-clamp-2 min-h-[2lh] min-w-0 flex-1 break-words">{{
        tile.repere.label
      }}</span>
      <span class="flex h-[1lh] shrink-0 items-center"
        ><ChevronRight class="size-5" aria-hidden="true"
      /></span>
    </span>
    <span
      data-testid="key-value"
      class="mt-auto leading-snug"
      :class="tile.value ? 'text-lg font-semibold' : 'text-base text-muted-foreground'"
      >{{ tile.value ?? "Pas encore noté" }}</span
    >
    <MiniCurve v-if="tile.curve" :curve="tile.curve" :steps="tile.repere.kind === 'palier'" />
    <span v-if="tile.line" data-testid="key-line" class="text-sm text-muted-foreground">{{
      tile.line
    }}</span>
  </RouterLink>
</template>
