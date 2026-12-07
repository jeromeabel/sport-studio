<script setup lang="ts">
import type { Component } from "vue";
import { RouterLink, type RouteLocationRaw } from "vue-router";
import { ChevronRight } from "@lucide/vue";

/** Lien de liste : toute la rangée est tapable, le chevron dit qu'on change d'écran. */
defineProps<{ to: RouteLocationRaw; title: string; sub?: string; icon?: Component }>();
</script>

<template>
  <RouterLink
    :to="to"
    class="hover-tint flex min-h-12 items-center gap-3 rounded-2xl bg-surface px-4 py-3"
  >
    <component :is="icon" v-if="icon" class="size-6 shrink-0" aria-hidden="true" />
    <div class="min-w-0 flex-1">
      <p class="text-lg font-semibold">{{ title }}</p>
      <p v-if="sub" class="text-sm text-muted-foreground">{{ sub }}</p>
    </div>
    <ChevronRight class="size-5 shrink-0" aria-hidden="true" />
  </RouterLink>
</template>
