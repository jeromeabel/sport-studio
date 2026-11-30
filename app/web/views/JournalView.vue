<script setup lang="ts">
import BackHome from "@/components/BackHome.vue";
import { computed, ref } from "vue";
import { Button } from "@/components/ui/button";
import { toVaultLine, type SeanceEntry } from "../../domain/journal";
import { groupByWeek, stepCounts, stepText } from "../../domain/journal-view";
import { ddmm } from "../../domain/home";
import { imprevuLine } from "../../domain/imprevu";
import { useAppStore } from "../stores/app";

const store = useAppStore();
const weeks = computed(() => groupByWeek(store.journal));
const copied = ref(false);
const copyFailed = ref(false);

const titleOf = (slug: string) => store.bundle?.seances.find((s) => s.slug === slug)?.title ?? slug;
const minutes = (sec: number) => `${Math.max(1, Math.round(sec / 60))} min`;

async function copyLines() {
  const lines = store.journal
    .filter((e): e is SeanceEntry => e.kind === "seance")
    .sort((a, b) => a.date.localeCompare(b.date) || a.startedAt.localeCompare(b.startedAt))
    .map((e) => toVaultLine(e, titleOf(e.seance)));
  copied.value = false;
  copyFailed.value = false;
  try {
    await navigator.clipboard.writeText(lines.join("\n"));
    copied.value = true;
  } catch {
    copyFailed.value = true;
  }
}
</script>

<template>
  <section class="flex flex-col gap-4 p-4">
    <BackHome />
    <h1 class="text-xl font-semibold">Journal</h1>

    <p v-if="store.journal.length === 0">Aucune séance enregistrée.</p>

    <template v-else>
      <section v-for="w in weeks" :key="w.monday" class="flex flex-col gap-2">
        <h2 class="text-base font-semibold">Semaine du {{ ddmm(w.monday) }}</h2>
        <ul class="flex flex-col gap-2">
          <li
            v-for="e in w.entries"
            :key="e.id"
            class="rounded-lg border border-border p-3"
            data-testid="entry"
          >
            <template v-if="e.kind === 'seance'">
              <details>
                <summary class="min-h-12 cursor-pointer">
                  <span class="font-semibold">{{ ddmm(e.date) }} · {{ titleOf(e.seance) }}</span>
                  <span class="block text-sm text-muted-foreground">
                    {{ minutes(e.durationSec) }} ·
                    <template v-if="e.pain !== undefined">douleur {{ e.pain }}/10 ·</template>
                    {{ stepCounts(e.steps) }}
                  </span>
                  <span v-if="e.note" class="block text-sm">{{ e.note }}</span>
                </summary>
                <ul class="mt-2 flex flex-col gap-1 text-sm">
                  <li v-for="s in e.steps" :key="s.id">
                    {{ s.label }}<template v-if="stepText(s)"> : {{ stepText(s) }}</template>
                  </li>
                </ul>
              </details>
            </template>
            <p v-else class="min-h-12 py-2">
              <span class="font-semibold"
                >{{ ddmm(e.date) }} ·
                {{
                  e.kind === "activity"
                    ? e.label
                    : `${titleOf(e.seance)} — ${imprevuLine(e, titleOf)}`
                }}</span
              >
            </p>
          </li>
        </ul>
      </section>

      <Button size="xl" variant="outline" data-testid="copy" @click="copyLines">
        Copier en lignes
      </Button>
      <p v-if="copied" role="status">Copié</p>
      <p v-if="copyFailed" role="alert">Copie impossible.</p>
    </template>
  </section>
</template>
