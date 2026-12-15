<script setup lang="ts">
import { computed, ref } from "vue";
import type { BilanResult } from "../../domain/bilan";
import NoteSheet from "./NoteSheet.vue";
import { Button } from "@/components/ui/button";

const props = defineProps<{ result: BilanResult; note: string; busy: boolean }>();
const emit = defineEmits<{ note: [{ note: string; pain?: number }]; done: [] }>();

const noteOpen = ref(false);
const nothing = computed(
  () =>
    !props.result.changed.length &&
    !props.result.first.length &&
    !props.result.same.length &&
    !props.result.skipped.length,
);
</script>

<template>
  <div class="flex min-h-0 flex-1 flex-col" data-testid="bilan-end">
    <main class="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-4 pt-6">
      <header class="flex flex-col gap-1">
        <h1 class="text-3xl leading-tight font-bold">Bilan terminé</h1>
        <p class="text-sm text-muted-foreground">Il sert au coach pour proposer la suite.</p>
      </header>

      <section v-if="result.changed.length" data-testid="bilan-changed">
        <h2 class="section-label mb-1">Ce qui a changé</h2>
        <ul class="divide-y divide-border">
          <li v-for="r in result.changed" :key="r.slug" class="py-2" data-testid="bilan-row">
            <p class="text-lg leading-tight font-semibold">{{ r.label }}</p>
            <p class="text-sm text-muted-foreground">{{ r.from }} → {{ r.to }}</p>
          </li>
        </ul>
      </section>

      <section v-if="result.first.length" data-testid="bilan-first">
        <h2 class="section-label mb-1">Noté pour la première fois</h2>
        <ul class="divide-y divide-border">
          <li v-for="r in result.first" :key="r.slug" class="py-2" data-testid="bilan-row">
            <p class="text-lg leading-tight font-semibold">{{ r.label }}</p>
            <p class="text-sm text-muted-foreground">{{ r.to }}</p>
          </li>
        </ul>
      </section>

      <section v-if="result.same.length" data-testid="bilan-same">
        <h2 class="section-label mb-1">Pareil</h2>
        <ul class="divide-y divide-border">
          <li v-for="r in result.same" :key="r.slug" class="py-2" data-testid="bilan-row">
            <p class="text-lg leading-tight font-semibold">{{ r.label }}</p>
            <p class="text-sm text-muted-foreground">{{ r.to }}</p>
          </li>
        </ul>
      </section>

      <section v-if="result.skipped.length" data-testid="bilan-skipped">
        <h2 class="section-label mb-1">Passés</h2>
        <p class="text-lg">{{ result.skipped.map((r) => r.label).join(", ") }}</p>
      </section>

      <p v-if="nothing" class="text-lg text-muted-foreground">Rien n'a été noté.</p>
    </main>

    <footer
      class="flex shrink-0 flex-col gap-2 px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))]"
    >
      <Button variant="outline" size="xl" data-testid="bilan-note" @click="noteOpen = true">
        {{ note ? "Modifier la note" : "Ajouter une note" }}
      </Button>
      <Button size="primary-action" data-testid="bilan-done" :disabled="busy" @click="emit('done')">
        Terminer
      </Button>
    </footer>

    <NoteSheet v-model:open="noteOpen" :note="note" @save="emit('note', $event)" />
  </div>
</template>
