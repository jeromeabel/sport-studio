<script setup lang="ts">
import { Info } from "@lucide/vue";
import type { ConseilLine } from "../../domain/conseil-lines";

defineProps<{ lines: ConseilLine[]; clamp?: boolean }>();
</script>

<template>
  <ul v-if="lines.length" class="flex flex-col gap-0.5 text-base text-muted-foreground">
    <li v-for="l in lines" :key="l.id" class="flex items-start gap-2" data-testid="conseil">
      <Info class="mt-1 size-4 shrink-0" aria-hidden="true" />
      <span :class="{ 'line-clamp-2': clamp }">
        <span class="font-semibold">{{ l.prefix }}</span> {{ l.text }}
      </span>
    </li>
  </ul>
</template>
