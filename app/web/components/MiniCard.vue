<script setup lang="ts">
import type { Component } from "vue";
import { Button } from "@/components/ui/button";

defineProps<{ title: string; sub?: string; icon: Component }>();
const emit = defineEmits<{ view: []; done: [] }>();
</script>

<template>
  <div class="flex items-center gap-3 rounded-2xl bg-surface p-3">
    <component :is="icon" class="size-6 shrink-0" aria-hidden="true" />
    <div class="min-w-0 flex-1">
      <p class="truncate text-lg font-semibold">{{ title }}</p>
      <p v-if="sub" class="truncate text-sm text-muted-foreground">{{ sub }}</p>
    </div>
    <Button type="button" variant="outline" size="xl" @click="emit('view')">Voir</Button>
    <Button type="button" variant="outline" size="xl" @click="emit('done')">Fait</Button>
  </div>
</template>
