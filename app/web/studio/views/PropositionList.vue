<script setup lang="ts">
import { computed } from "vue";
import { RouterLink } from "vue-router";
import { openCount, propositionDate, sortPropositions } from "../propositions";
import { useStudioStore } from "../store";

const store = useStudioStore();
const notes = computed(() => sortPropositions(store.state?.propositions ?? []));
const open = computed(() => openCount(store.state?.propositions ?? []));
</script>

<template>
  <section class="flex flex-col gap-4">
    <h1 class="text-xl font-semibold">Propositions</h1>
    <p v-if="!store.state" class="text-sm text-muted-foreground">Chargement…</p>
    <p v-else-if="notes.length === 0" class="text-sm text-muted-foreground">Aucune proposition.</p>
    <p v-else class="text-sm text-muted-foreground">{{ open }} ouverte(s).</p>
    <ul class="flex flex-col divide-y divide-border" data-testid="propositions">
      <li v-for="p in notes" :key="p.slug" class="py-2">
        <div
          v-if="p.blocking.length || !p.proposition"
          class="flex flex-col gap-1"
          data-testid="proposition-error"
        >
          <span class="font-medium">{{ p.path }}</span>
          <ul class="list-disc pl-5 text-sm text-destructive">
            <li v-for="e in p.errors" :key="e">{{ e }}</li>
          </ul>
        </div>
        <RouterLink v-else :to="`/studio/propositions/${p.slug}`" class="flex items-center gap-3">
          <span class="flex-1">
            <span class="font-medium">{{ p.proposition.summary }}</span>
            <span class="block text-sm text-muted-foreground">
              {{ propositionDate(p) }} · {{ p.proposition.kind === "seance" ? "séance" : "point" }}
            </span>
            <span
              v-for="e in p.errors"
              :key="e"
              class="block text-sm text-destructive"
              data-testid="item-error"
            >
              {{ e }}
            </span>
          </span>
          <span class="rounded-md border border-border px-2 text-sm">
            {{ p.proposition.status === "open" ? "ouverte" : "traitée" }}
          </span>
        </RouterLink>
      </li>
    </ul>
  </section>
</template>
