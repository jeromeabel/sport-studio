<script setup lang="ts">
import type { Component } from "vue";
import { Button } from "@/components/ui/button";

defineProps<{ icon: Component; label: string }>();
</script>

<template>
  <Button
    type="button"
    variant="outline"
    class="h-auto min-h-12 min-w-12 flex-1 basis-0 flex-col gap-1 bg-transparent px-1 py-2 text-sm leading-tight whitespace-normal text-center"
  >
    <component :is="icon" class="size-6" aria-hidden="true" />
    <span>{{ label }}</span>
  </Button>
</template>
