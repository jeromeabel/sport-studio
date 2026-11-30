<script setup lang="ts">
import { RouterLink } from "vue-router";
import type { PropositionNote } from "../../../domain/proposition";
import { KIND_LABELS, propositionDate } from "../propositions";

/** Une ligne de la liste : lien vers la proposition, ou bloc d'erreur si la note est inutilisable. */
defineProps<{ p: PropositionNote }>();
</script>

<template>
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
        {{ propositionDate(p) }} · {{ KIND_LABELS[p.proposition.kind] }}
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
</template>
