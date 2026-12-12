<script setup lang="ts">
import { computed } from "vue";
import { useRoute, useRouter } from "vue-router";
import {
  NOTE_LINE_CHARS,
  PRINT_CAUTION,
  TALL_LABEL_CHARS,
  blockWeeks,
  daySheets,
  pickColumns,
  stripMarkdown,
  weeksLabel,
} from "../../domain/print";
import { activityIcon, seanceIcon } from "../lib/seance-icons";
import { useAppStore } from "../stores/app";
import PostureImg from "./PostureImg.vue";
import PrintBar from "./PrintBar.vue";
import PrintFoot from "./PrintFoot.vue";
import { parseDay, parseWeek } from "./print-params";

const store = useAppStore();
const route = useRoute();
const router = useRouter();

const programme = computed(() => store.bundle?.programme ?? null);
const week = computed(() =>
  parseWeek(route.query.semaine, programme.value?.weeks ?? null, store.currentWeek ?? 1),
);
const all = computed(() =>
  store.bundle ? daySheets(store.bundle, week.value, store.adjustments) : [],
);
const days = computed(() => all.value.map((s) => s.day));
const day = computed(() => parseDay(route.params.jour, days.value));
const sheets = computed(() =>
  day.value ? all.value.filter((s) => s.day === day.value) : all.value,
);
const range = computed(() =>
  programme.value && week.value !== null ? weeksLabel(blockWeeks(programme.value, week.value)) : "",
);
const expected = computed(() =>
  sheets.value.reduce(
    (n, s) =>
      n +
      s.parts.reduce(
        (m, p) =>
          p.kind === "seance"
            ? m +
              p.sheet.phases.reduce(
                (k, ph) => k + ph.steps.filter((st) => st.image !== null).length,
                0,
              )
            : m,
        0,
      ),
    0,
  ),
);
/** Colonnes de la grille, choisies sur les rangées réellement nécessaires. */
const columns = (sheet: (typeof all.value)[number]) =>
  pickColumns(
    sheet.parts.flatMap((p) =>
      p.kind === "seance"
        ? [
            p.sheet.phases.map((ph) => ({
              steps: ph.steps.length,
              subtitle: Boolean(ph.subtitle),
              tallRows: ph.steps.filter(
                (st) =>
                  st.caution ||
                  st.text.length > TALL_LABEL_CHARS ||
                  st.label.length > TALL_LABEL_CHARS,
              ).length,
            })),
          ]
        : [],
    ),
    sheet.parts.filter((p) => p.kind !== "seance").length +
      (sheet.note ? Math.ceil(stripMarkdown(sheet.note).length / NOTE_LINE_CHARS) : 0),
  );
const weekOptions = computed(() =>
  Array.from({ length: programme.value?.weeks ?? 0 }, (_, i) => ({
    value: String(i + 1),
    text: `S${i + 1}`,
  })),
);
const dayOptions = computed(() => [
  { value: "", text: "Tous" },
  ...all.value.map((s) => ({ value: s.day, text: s.title })),
]);
const selectWeek = (v: string) =>
  void router.replace({ params: route.params, query: { semaine: v } });
const selectDay = (e: Event) => {
  const v = (e.target as HTMLSelectElement).value;
  void router.replace({ name: "print-day", params: v ? { jour: v } : {}, query: route.query });
};
</script>

<template>
  <div data-testid="print-root" :data-images-expected="expected" :data-days="days.join(',')">
    <PrintBar
      label="Semaine"
      :options="weekOptions"
      :selected="week === null ? null : String(week)"
      @select="selectWeek"
    >
      <label v-if="all.length" class="flex items-center gap-2">
        Jour
        <select
          class="min-h-12 rounded-md border border-border bg-surface px-2"
          :value="day ?? ''"
          data-testid="print-day-select"
          @change="selectDay"
        >
          <option v-for="o in dayOptions" :key="o.value" :value="o.value">{{ o.text }}</option>
        </select>
      </label>
    </PrintBar>
    <p v-if="!store.bundle" class="p-4">
      Importer d'abord les séances.
      <RouterLink :to="{ name: 'settings' }" class="underline">Paramètres, Données</RouterLink>
    </p>
    <p v-else-if="!programme" class="p-4">Aucun programme dans les séances importées.</p>
    <p v-else-if="sheets.length === 0" class="p-4">Rien de prévu cette semaine.</p>
    <template v-else>
      <article
        v-for="sheet in sheets"
        :key="sheet.day"
        :class="['print-sheet', 'print-sheet-day', `print-cols-${columns(sheet)}`]"
      >
        <table class="print-frame">
          <thead>
            <tr>
              <td>
                <header class="print-head">
                  <h1>{{ sheet.title }}</h1>
                  <p v-if="sheet.note" class="print-planned">{{ stripMarkdown(sheet.note) }}</p>
                  <p class="print-meta">{{ range }}</p>
                </header>
              </td>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>
                <template v-for="(part, i) in sheet.parts" :key="i">
                  <section v-if="part.kind === 'seance'" class="print-part">
                    <h2 class="print-part-title">
                      <component
                        :is="seanceIcon(part.sheet.type)"
                        class="print-icon"
                        aria-hidden="true"
                      />
                      {{ part.sheet.title }}
                    </h2>
                    <section
                      v-for="(phase, pi) in part.sheet.phases"
                      :key="pi"
                      class="print-dayphase"
                    >
                      <h3>
                        <span>{{ phase.title }}</span>
                        <small v-if="phase.subtitle">{{ phase.subtitle }}</small>
                      </h3>
                      <ul class="print-cards">
                        <li v-for="step in phase.steps" :key="step.id" class="print-card">
                          <p class="print-label">
                            <strong>{{ step.label }}</strong>
                          </p>
                          <div v-if="step.image" class="print-figure">
                            <PostureImg :path="step.image" />
                          </div>
                          <p v-if="step.text" class="print-text print-dose">{{ step.text }}</p>
                          <p v-if="step.caution" class="print-caution">{{ PRINT_CAUTION }}</p>
                        </li>
                      </ul>
                    </section>
                  </section>
                  <p v-else-if="part.kind === 'activity'" class="print-line">
                    <component
                      :is="activityIcon(part.activity)"
                      class="print-icon"
                      aria-hidden="true"
                    />
                    <strong>{{ part.label }}</strong>
                  </p>
                  <p v-else class="print-line">
                    <component :is="seanceIcon(part.type)" class="print-icon" aria-hidden="true" />
                    <strong>{{ part.title }}</strong>
                  </p>
                </template>
              </td>
            </tr>
          </tbody>
          <tfoot>
            <tr>
              <td><PrintFoot /></td>
            </tr>
          </tfoot>
        </table>
      </article>
    </template>
  </div>
</template>
