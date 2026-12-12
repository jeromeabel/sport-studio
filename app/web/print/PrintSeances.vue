<script setup lang="ts">
import { computed } from "vue";
import { useRoute, useRouter } from "vue-router";
import { PRINT_CAUTION, blockWeeks, seanceSheets, weeksLabel } from "../../domain/print";
import type { Day } from "../../domain/schema";
import { seanceIcon } from "../lib/seance-icons";
import { useAppStore } from "../stores/app";
import PostureImg from "./PostureImg.vue";
import PrintBar from "./PrintBar.vue";
import PrintFoot from "./PrintFoot.vue";
import { parseSeance, parseWeek } from "./print-params";

const DAY_ABBR: Record<Day, string> = {
  lun: "Lun",
  mar: "Mar",
  mer: "Mer",
  jeu: "Jeu",
  ven: "Ven",
  sam: "Sam",
  dim: "Dim",
};

const store = useAppStore();
const route = useRoute();
const router = useRouter();

const programme = computed(() => store.bundle?.programme ?? null);
const week = computed(() =>
  parseWeek(route.query.semaine, programme.value?.weeks ?? null, store.currentWeek ?? 1),
);
/** `?seance=<slug>` : une seule fiche ; une séance inconnue ou sans étape cette semaine : aucune. */
const only = computed(() => parseSeance(route.query.seance));
const sheets = computed(() => {
  if (!store.bundle) return [];
  const all = seanceSheets(store.bundle, week.value, store.adjustments);
  if (only.value === null) return all;
  return all.filter((s) => s.slug === only.value && s.phases.length > 0);
});
const nothing = computed(
  () => store.bundle !== null && only.value !== null && !sheets.value.length,
);
const range = computed(() =>
  programme.value && week.value !== null ? weeksLabel(blockWeeks(programme.value, week.value)) : "",
);
const expected = computed(() =>
  sheets.value.reduce(
    (n, s) =>
      n + s.phases.reduce((m, p) => m + p.steps.filter((st) => st.image !== null).length, 0),
    0,
  ),
);
const options = computed(() =>
  Array.from({ length: programme.value?.weeks ?? 0 }, (_, i) => ({
    value: String(i + 1),
    text: `S${i + 1}`,
  })),
);
const select = (v: string) =>
  void router.replace({
    query: { ...(only.value !== null && { seance: only.value }), semaine: v },
  });
</script>

<template>
  <div data-testid="print-root" :data-images-expected="expected">
    <PrintBar
      label="Semaine"
      :options="options"
      :selected="week === null ? null : String(week)"
      :printable="!nothing"
      @select="select"
    />
    <p v-if="!store.bundle" class="p-4">
      Importer d'abord les séances.
      <RouterLink :to="{ name: 'settings' }" class="underline">Paramètres, Données</RouterLink>
    </p>
    <p v-else-if="nothing" class="p-4" data-testid="print-nothing">
      Rien à imprimer pour cette séance.
    </p>
    <template v-else>
      <article v-for="sheet in sheets" :key="sheet.slug" class="print-sheet">
        <!-- Tableau : Chrome répète thead / tfoot sur chaque page d'une séance longue. -->
        <table class="print-frame">
          <thead>
            <tr>
              <td>
                <header class="print-head">
                  <h1>
                    <component :is="seanceIcon(sheet.type)" class="print-icon" aria-hidden="true" />
                    {{ sheet.title }}
                  </h1>
                  <p v-if="sheet.plannedDays.length" class="print-planned">
                    {{ sheet.plannedDays.map((d) => DAY_ABBR[d]).join(" · ") }}
                  </p>
                  <p v-if="range" class="print-meta">{{ range }}</p>
                </header>
              </td>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>
                <p v-if="sheet.phases.length === 0" class="print-empty">
                  Rien à faire cette semaine.
                </p>
                <section v-for="(phase, pi) in sheet.phases" :key="pi" class="print-phase">
                  <h2>
                    <span class="print-phase-title">{{ phase.title }}</span>
                    <small v-if="phase.subtitle">{{ phase.subtitle }}</small>
                  </h2>
                  <ul class="print-grid">
                    <li v-for="step in phase.steps" :key="step.id" class="print-card">
                      <PostureImg v-if="step.image" :path="step.image" />
                      <p class="print-label">
                        <strong>{{ step.label }}</strong>
                      </p>
                      <p v-if="step.text" class="print-text">{{ step.text }}</p>
                      <p v-if="step.days.length" class="print-days">
                        <span v-for="d in step.days" :key="d">{{ DAY_ABBR[d] }}</span>
                      </p>
                      <p v-if="step.caution" class="print-caution">{{ PRINT_CAUTION }}</p>
                    </li>
                  </ul>
                </section>
              </td>
            </tr>
          </tbody>
          <tfoot>
            <tr>
              <td>
                <PrintFoot />
              </td>
            </tr>
          </tfoot>
        </table>
      </article>
    </template>
  </div>
</template>
