<script setup lang="ts">
import { ExternalLink } from "@lucide/vue";
import type { WebRef } from "../../domain/refs";

/** Références web d'un exercice ou d'une séance ; s'ouvrent hors de l'appli. */
defineProps<{ refs?: readonly WebRef[] }>();
</script>

<template>
  <section v-if="refs?.length" data-testid="refs" class="flex flex-col gap-2">
    <h2 class="section-label">Références</h2>
    <ul class="flex flex-col gap-2">
      <li v-for="r in refs" :key="r.url">
        <a
          :href="r.url"
          target="_blank"
          rel="noopener noreferrer"
          class="hover-tint flex min-h-12 items-center gap-3 rounded-2xl bg-surface px-4 py-3"
        >
          <span class="min-w-0 flex-1 text-base font-semibold">{{ r.titre }}</span>
          <ExternalLink class="size-5 shrink-0" aria-hidden="true" />
        </a>
      </li>
    </ul>
  </section>
</template>
