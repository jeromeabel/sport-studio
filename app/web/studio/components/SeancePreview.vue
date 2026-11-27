<script setup lang="ts">
import { computed } from "vue";
import { formatDose } from "../../../domain/dose-view";
import type { SeanceProposition } from "../../../domain/proposition";
import type { Warning } from "../../../domain/rules";
import type { Seance } from "../../../domain/schema";
import type { JournalRef } from "../../../node/propositions";
import { refText } from "../propositions";
import RuleWarnings from "./RuleWarnings.vue";

/** Aperçu en lecture seule du brouillon de séance d'une proposition. */
const props = defineProps<{
  proposition: SeanceProposition;
  warnings: Warning[];
  journal: JournalRef[];
  seances: Seance[];
}>();

const source = (s: SeanceProposition["sources"][number]): string =>
  s.ref ? `${s.text} (${refText(s.ref, props.journal, props.seances)})` : s.text;

const general = computed(() => props.proposition.sources.filter((s) => s.step === undefined));
const forStep = (id: string) => props.proposition.sources.filter((s) => s.step === id);
</script>

<template>
  <div class="flex flex-col gap-4" data-testid="seance-preview">
    <h2 class="text-lg font-semibold">{{ proposition.seance.title }}</h2>
    <ul v-if="general.length" class="list-disc pl-5 text-sm text-muted-foreground">
      <li v-for="s in general" :key="s.text">{{ source(s) }}</li>
    </ul>
    <section v-for="(phase, pi) in proposition.seance.phases" :key="pi" class="flex flex-col gap-2">
      <h3 class="font-semibold">{{ phase.title }}</h3>
      <RuleWarnings :warnings="warnings" :path="`phase:${pi}`" />
      <ul class="flex flex-col divide-y divide-border">
        <li v-for="st in phase.steps" :key="st.id" class="flex flex-col gap-1 py-2">
          <span>
            <span class="font-medium">{{ st.label }}</span>
            <span class="ml-2 text-sm text-muted-foreground">
              {{ st.detail ?? (st.dose ? formatDose(st.dose) : "") }}
            </span>
          </span>
          <RuleWarnings :warnings="warnings" :path="`step:${st.id}`" />
          <p
            v-for="s in forStep(st.id)"
            :key="s.text"
            data-testid="step-source"
            class="text-sm text-muted-foreground"
          >
            {{ source(s) }}
          </p>
        </li>
      </ul>
    </section>
  </div>
</template>
