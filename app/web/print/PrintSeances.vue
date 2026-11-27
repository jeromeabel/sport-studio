<script setup lang="ts">
import { computed } from "vue";
import { useRoute, useRouter } from "vue-router";
import { seanceSheets } from "../../domain/print";
import type { Day } from "../../domain/schema";
import { useAppStore } from "../stores/app";
import PostureImg from "./PostureImg.vue";
import PrintBar from "./PrintBar.vue";
import { parseWeek } from "./print-params";

const FOOTER = [
  "Douleur > 3/10 : on arrête l'exercice, pas la séance.",
  "Consulter sans attendre : engourdissement, perte de force, douleur continue, réveils nocturnes.",
];
const DAY_ABBR: Record<Day, string> = {
  lun: "Lun",
  mar: "Mar",
  mer: "Mer",
  jeu: "Jeu",
  ven: "Ven",
  sam: "Sam",
  dim: "Dim",
};
const CIRCLED = ["①", "②", "③", "④", "⑤", "⑥", "⑦", "⑧", "⑨"];

const store = useAppStore();
const route = useRoute();
const router = useRouter();

const programme = computed(() => store.bundle?.programme ?? null);
const week = computed(() =>
  parseWeek(route.query.semaine, programme.value?.weeks ?? null, store.currentWeek ?? 1),
);
const sheets = computed(() =>
  store.bundle ? seanceSheets(store.bundle, week.value, store.adjustments) : [],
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
const select = (v: string) => void router.replace({ query: { semaine: v } });
</script>

<template>
  <div data-testid="print-root" :data-images-expected="expected">
    <PrintBar
      label="Semaine"
      :options="options"
      :selected="week === null ? null : String(week)"
      @select="select"
    />
    <p v-if="!store.bundle" class="p-4">
      Importer d'abord un bundle (écran Données).
      <RouterLink to="/donnees" class="underline">Données</RouterLink>
    </p>
    <template v-else>
      <article v-for="sheet in sheets" :key="sheet.slug" class="print-sheet">
        <!-- Tableau : Chrome répète thead / tfoot sur chaque page d'une séance longue. -->
        <table class="print-frame">
          <thead>
            <tr>
              <td>
                <header class="print-head">
                  <h1>{{ sheet.title }}</h1>
                  <p v-if="sheet.plannedDays.length" class="print-planned">
                    {{ sheet.plannedDays.map((d) => DAY_ABBR[d]).join(" · ") }}
                  </p>
                  <p v-if="programme && week !== null" class="print-meta">
                    {{ programme.name }} · semaine {{ week }}/{{ programme.weeks }}
                  </p>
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
                    <span class="print-num">{{ CIRCLED[pi] ?? pi + 1 }}</span>
                    <span>
                      {{ phase.title }}
                      <small v-if="phase.subtitle">{{ phase.subtitle }}</small>
                    </span>
                  </h2>
                  <ul class="print-grid">
                    <li v-for="step in phase.steps" :key="step.id" class="print-card">
                      <PostureImg v-if="step.image" :path="step.image" />
                      <p class="print-label">
                        <span class="print-box" aria-hidden="true"></span>
                        <strong>{{ step.label }}</strong>
                      </p>
                      <p v-if="step.text" class="print-text">{{ step.text }}</p>
                      <p v-if="step.days.length" class="print-days">
                        <span v-for="d in step.days" :key="d">{{ DAY_ABBR[d] }}</span>
                      </p>
                      <p v-if="step.caution" class="print-caution">
                        ⚠ Prudence : passer à la moindre douleur
                      </p>
                    </li>
                  </ul>
                </section>
              </td>
            </tr>
          </tbody>
          <tfoot>
            <tr>
              <td>
                <footer class="print-foot">
                  <p v-for="t in FOOTER" :key="t">{{ t }}</p>
                </footer>
              </td>
            </tr>
          </tfoot>
        </table>
      </article>
    </template>
  </div>
</template>
