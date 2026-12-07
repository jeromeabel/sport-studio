<script setup lang="ts">
import type { Component } from "vue";
import { RouterLink, type RouteLocationRaw } from "vue-router";
import { Button } from "@/components/ui/button";

/** Pause (séance `quick`) : une ligne sans fond, titre-lien, compte en texte, « Fait » si `interactive`. */
defineProps<{
  title: string;
  icon: Component;
  label: string;
  interactive: boolean;
  to: RouteLocationRaw;
}>();
const emit = defineEmits<{ done: [] }>();
</script>

<template>
  <div class="flex flex-wrap items-center gap-x-3 gap-y-1 px-3">
    <component :is="icon" class="size-6 shrink-0" aria-hidden="true" />
    <p class="min-w-[12ch] flex-1 text-lg">
      <RouterLink
        :to="to"
        class="inline-flex min-h-12 items-center font-semibold underline underline-offset-4"
        >{{ title }}</RouterLink
      >
      <span class="text-muted-foreground"> · {{ label }}</span>
    </p>
    <Button
      v-if="interactive"
      type="button"
      variant="outline"
      size="xl"
      class="min-w-16 px-3 text-base"
      @click="emit('done')"
      >Fait</Button
    >
  </div>
</template>
