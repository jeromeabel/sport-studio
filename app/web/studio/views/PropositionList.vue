<script setup lang="ts">
import { computed } from "vue";
import PropositionRow from "../components/PropositionRow.vue";
import StudioPage from "../components/StudioPage.vue";
import { openCount, splitPropositions } from "../propositions";
import { useStudioStore } from "../store";

const store = useStudioStore();
const groups = computed(() => splitPropositions(store.state?.propositions ?? []));
const open = computed(() => openCount(store.state?.propositions ?? []));
</script>

<template>
  <StudioPage
    title="Propositions"
    :summary="
      store.state && (groups.open.length || groups.done.length) ? `${open} ouverte(s).` : undefined
    "
  >
    <p v-if="!store.state" class="text-sm text-muted-foreground">Chargement…</p>
    <p v-else-if="!groups.open.length && !groups.done.length" class="text-sm text-muted-foreground">
      Aucune proposition.
    </p>
    <template v-else>
      <ul class="flex flex-col divide-y divide-border" data-testid="propositions">
        <li v-for="p in groups.open" :key="p.slug" class="py-2">
          <PropositionRow :p="p" />
        </li>
      </ul>
      <details v-if="groups.done.length" data-testid="propositions-done">
        <summary class="cursor-pointer py-2 text-sm">Traitées ({{ groups.done.length }})</summary>
        <ul class="flex flex-col divide-y divide-border">
          <li v-for="p in groups.done" :key="p.slug" class="py-2">
            <PropositionRow :p="p" />
          </li>
        </ul>
      </details>
    </template>
  </StudioPage>
</template>
