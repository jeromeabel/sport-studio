<script setup lang="ts">
import { ChevronDown, ChevronRight } from "@lucide/vue";
import { computed } from "vue";
import { RouterLink } from "vue-router";
import DayDot, { MARK_TEXT } from "@/components/DayDot.vue";
import ViewHeader from "@/components/ViewHeader.vue";
import { frenchSpacing } from "../../domain/french-spacing";
import {
  programGrid,
  programmeSummary,
  shortDate,
  type GridCell,
  type WeeklyLine,
} from "../../domain/programme-view";
import { activityIcon, seanceIcon } from "../lib/seance-icons";
import { useAppStore } from "../stores/app";

/** Programme en lecture seule : objectif, avancement, semaine type, changements, règles. */
const store = useAppStore();
const summary = computed(() =>
  store.bundle ? programmeSummary({ bundle: store.bundle, today: store.today }) : null,
);
/** « 2 nov. → 29 nov. · 4 semaines », d'un seul tenant (pas de blancs du gabarit). */
const period = computed(() => {
  const s = summary.value;
  return s ? `${shortDate(s.start)} → ${shortDate(s.end)} · ${s.weeks} semaines` : "";
});
const grid = computed(() =>
  store.bundle
    ? programGrid({ bundle: store.bundle, today: store.today, entries: store.journal })
    : [],
);
const cellMark = (c: GridCell) => (c.kind === "rest" ? "none" : c.done ? "done" : "planned");
const cellIcon = (c: GridCell) =>
  c.kind === "seance"
    ? seanceIcon(c.type)
    : c.kind === "activity"
      ? activityIcon(c.activity)
      : null;
const cellText = (c: GridCell) =>
  c.kind === "rest" ? `${c.day} : libre` : `${c.day} : ${c.label}, ${MARK_TEXT[cellMark(c)]}`;
const lineIcon = (l: WeeklyLine) =>
  l.seance !== undefined ? seanceIcon(l.type) : activityIcon(l.activity);
</script>

<template>
  <section class="mx-auto flex max-w-xl flex-col gap-5 p-4">
    <ViewHeader title="Programme">
      <template v-if="summary">
        <p v-if="summary.goal" data-testid="objectif">{{ summary.goal }}</p>
        <p data-testid="periode" class="text-muted-foreground">{{ period }}</p>
        <p data-testid="edit-hint" class="text-sm text-muted-foreground">
          Se modifie à l'ordinateur.
        </p>
        <div data-testid="avancement" class="mt-2 flex gap-1" aria-hidden="true">
          <i
            v-for="n in summary.weeks"
            :key="n"
            :data-on="summary.phase === 'after' || (summary.current ?? 0) >= n"
            class="h-2 flex-1 rounded-full bg-muted data-[on=true]:bg-foreground"
          />
        </div>
      </template>
    </ViewHeader>

    <p v-if="!summary">Aucun programme.</p>

    <template v-else>
      <p v-if="summary.phase === 'during'" class="text-lg font-semibold">
        Semaine {{ summary.current }} sur {{ summary.weeks }}
      </p>
      <p v-else-if="summary.phase === 'before'" class="text-lg font-semibold">
        Commence le {{ shortDate(summary.start) }}
      </p>
      <p v-else class="text-lg font-semibold">Programme terminé le {{ shortDate(summary.end) }}</p>

      <section v-if="summary.phase !== 'after'" class="flex flex-col gap-2">
        <h2 class="section-label">Chaque semaine</h2>
        <ul class="flex flex-col divide-y divide-border overflow-hidden rounded-2xl bg-surface">
          <li v-for="l in summary.weekly" :key="l.key" data-testid="ligne">
            <component
              :is="l.seance ? RouterLink : 'div'"
              v-bind="
                l.seance
                  ? { to: { name: 'seance', params: { slug: l.seance }, query: { lire: '1' } } }
                  : {}
              "
              class="flex min-h-14 items-center gap-3 px-4 py-2"
              :class="{ 'hover-tint': l.seance }"
            >
              <component :is="lineIcon(l)" class="size-5 shrink-0" aria-hidden="true" />
              <span class="min-w-0 flex-1">
                <span class="block font-semibold">{{ l.label }}</span>
                <span class="block text-sm text-muted-foreground"
                  >{{ l.days.join(", ")
                  }}<template v-if="l.minutes"> · {{ l.minutes }} min</template></span
                >
              </span>
              <ChevronRight
                v-if="l.seance"
                class="size-5 shrink-0 text-muted-foreground"
                aria-hidden="true"
              />
            </component>
          </li>
        </ul>
      </section>

      <section v-if="grid.length > 0" class="flex flex-col gap-2" data-testid="grille">
        <h2 class="section-label">Semaine par semaine</h2>
        <div class="flex flex-col gap-1 rounded-2xl bg-surface p-2">
          <div class="flex items-center gap-1" aria-hidden="true">
            <span class="w-7 shrink-0" />
            <span
              v-for="(d, i) in ['L', 'M', 'M', 'J', 'V', 'S', 'D']"
              :key="i"
              class="flex-1 text-center text-xs text-muted-foreground"
              >{{ d }}</span
            >
          </div>
          <div
            v-for="w in grid"
            :key="w.week"
            data-testid="grille-semaine"
            :data-current="w.current"
            class="flex items-center gap-1 rounded-xl border-2 p-0.5"
            :class="w.current ? 'border-foreground' : 'border-transparent'"
          >
            <span class="w-6 shrink-0 text-center text-xs font-semibold">{{ w.week }}</span>
            <span
              v-for="c in w.cells"
              :key="c.day"
              data-testid="grille-case"
              :aria-label="cellText(c)"
              role="img"
              class="flex flex-1 items-center justify-center py-1"
            >
              <DayDot :mark="cellMark(c)" :icon="cellIcon(c)" />
            </span>
          </div>
        </div>
      </section>

      <section v-if="summary.changes.length > 0" class="flex flex-col gap-2">
        <h2 class="section-label">Ce qui change</h2>
        <ul class="flex flex-col divide-y divide-border overflow-hidden rounded-2xl bg-surface">
          <li
            v-for="c in summary.changes"
            :key="c.week"
            data-testid="changement"
            class="flex min-h-14 items-center justify-between gap-3 px-4 py-2"
          >
            <span class="shrink-0 font-semibold">Semaine {{ c.week }}</span>
            <span class="text-right text-sm text-muted-foreground">{{ c.lines.join(" · ") }}</span>
          </li>
        </ul>
      </section>

      <section v-if="summary.rules.length > 0" class="flex flex-col gap-2">
        <h2 class="section-label">Règles</h2>
        <div class="flex flex-col divide-y divide-border overflow-hidden rounded-2xl bg-surface">
          <details v-for="r in summary.rules" :key="r.title" data-testid="regle" class="group">
            <summary
              class="hover-tint flex min-h-14 cursor-pointer list-none items-center gap-3 px-4 font-semibold [&::-webkit-details-marker]:hidden"
            >
              <ChevronDown
                class="size-5 shrink-0 transition-transform group-open:rotate-180"
                aria-hidden="true"
              />
              {{ frenchSpacing(r.title) }} ({{ r.items.length }})
            </summary>
            <ul class="list-disc space-y-3 px-4 pb-4 pl-12">
              <li v-for="item in r.items" :key="item">{{ frenchSpacing(item) }}</li>
            </ul>
          </details>
        </div>
      </section>
    </template>
  </section>
</template>
