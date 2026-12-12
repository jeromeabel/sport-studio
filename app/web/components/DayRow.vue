<script setup lang="ts">
import type { Component } from "vue";
import { RouterLink, type RouteLocationRaw } from "vue-router";
import { ChevronRight } from "@lucide/vue";
import DoneToggle from "@/components/DoneToggle.vue";

/**
 * Rangée d'un élément du jour (secondaire, « chaque jour ») : icône, titre sur deux lignes au
 * plus (jamais coupé), ligne de détail (`sub`, « 15 min »), lien vers la fiche si `to`, bascule
 * « Fait » si `canToggle`. La bascule passe sous le titre quand celui-ci n'a plus 12 caractères
 * de large. Lot 14a : rangée à contour, grande icône.
 */
defineProps<{
  title: string;
  icon: Component;
  done: boolean;
  sub?: string;
  to?: RouteLocationRaw;
  canToggle: boolean;
}>();
const emit = defineEmits<{ toggle: [] }>();
</script>

<template>
  <div
    class="flex min-h-16 flex-wrap items-center gap-x-3 gap-y-1 rounded-2xl border border-border px-3 py-1.5"
  >
    <component :is="icon" class="size-8 shrink-0" aria-hidden="true" />
    <RouterLink v-if="to" :to="to" class="flex min-h-12 min-w-[12ch] flex-1 items-center gap-1">
      <div class="min-w-0">
        <span class="line-clamp-2 text-lg leading-tight font-semibold">{{ title }}</span>
        <span v-if="sub" data-testid="row-sub" class="block text-sm text-muted-foreground">{{
          sub
        }}</span>
      </div>
      <ChevronRight class="size-5 shrink-0" aria-hidden="true" />
    </RouterLink>
    <div v-else class="min-w-[12ch] flex-1">
      <p class="line-clamp-2 text-lg leading-tight font-semibold">{{ title }}</p>
      <p v-if="sub" data-testid="row-sub" class="text-sm text-muted-foreground">{{ sub }}</p>
    </div>
    <DoneToggle v-if="canToggle" :done="done" :name="title" @toggle="emit('toggle')" />
  </div>
</template>
