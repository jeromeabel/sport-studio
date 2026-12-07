<script setup lang="ts">
import type { Component } from "vue";
import { RouterLink, type RouteLocationRaw } from "vue-router";
import { ChevronRight } from "@lucide/vue";
import DoneToggle from "@/components/DoneToggle.vue";

/**
 * Rangée d'un élément du jour (secondaire, « chaque jour ») : icône, titre sur deux lignes au
 * plus (jamais coupé), lien vers la fiche si `to`, bascule « Fait » si `canToggle`. La bascule
 * passe sous le titre quand celui-ci n'a plus 12 caractères de large.
 */
defineProps<{
  title: string;
  icon: Component;
  done: boolean;
  to?: RouteLocationRaw;
  canToggle: boolean;
}>();
const emit = defineEmits<{ toggle: [] }>();
</script>

<template>
  <div
    class="flex min-h-12 flex-wrap items-center gap-x-3 gap-y-1 rounded-2xl bg-surface px-3 py-2"
  >
    <component :is="icon" class="size-6 shrink-0" aria-hidden="true" />
    <RouterLink
      v-if="to"
      :to="to"
      class="flex min-h-12 min-w-[12ch] flex-1 items-center gap-1 text-lg font-semibold"
    >
      <span class="line-clamp-2 min-w-0">{{ title }}</span>
      <ChevronRight class="size-5 shrink-0" aria-hidden="true" />
    </RouterLink>
    <p v-else class="line-clamp-2 min-w-[12ch] flex-1 text-lg font-semibold">{{ title }}</p>
    <DoneToggle v-if="canToggle" :done="done" :name="title" @toggle="emit('toggle')" />
  </div>
</template>
