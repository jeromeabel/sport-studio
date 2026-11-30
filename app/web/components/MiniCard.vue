<script setup lang="ts">
import type { Component } from "vue";
import { Button } from "@/components/ui/button";

/**
 * `done` : carte inversée, « Fait » pressé (bascule) ; absent (pause bureau), « Fait » compte
 * sans bascule, donc sans `aria-pressed`. `hideView` : pas de « Voir » (activité).
 */
// Défaut explicite : sans lui, Vue change un booléen absent en `false`.
withDefaults(
  defineProps<{
    title: string;
    sub?: string;
    icon: Component;
    done?: boolean;
    hideView?: boolean;
  }>(),
  { sub: undefined, done: undefined },
);
const emit = defineEmits<{ view: []; done: [] }>();
</script>

<template>
  <div
    class="flex items-center gap-2 rounded-2xl p-3"
    :class="done ? 'bg-foreground text-background' : 'hover-tint bg-surface'"
  >
    <component :is="icon" class="size-6 shrink-0" aria-hidden="true" />
    <div class="min-w-0 flex-1">
      <p class="truncate text-lg font-semibold">{{ title }}</p>
      <p v-if="sub" class="truncate text-sm" :class="done ? '' : 'text-muted-foreground'">
        {{ sub }}
      </p>
    </div>
    <!-- Boutons compacts (px-3, text-base) : le titre garde la place à 360 px ; cibles ≥ 48 px. -->
    <Button
      v-if="!hideView"
      type="button"
      variant="outline"
      size="xl"
      class="min-w-12 px-3 text-base"
      @click="emit('view')"
      >Voir</Button
    >
    <Button
      type="button"
      variant="outline"
      size="xl"
      :aria-pressed="done"
      class="min-w-12 px-3 text-base"
      :class="
        done
          ? 'border-background/60 bg-transparent text-background hover:bg-transparent hover:text-background'
          : ''
      "
      @click="emit('done')"
      >Fait</Button
    >
  </div>
</template>
