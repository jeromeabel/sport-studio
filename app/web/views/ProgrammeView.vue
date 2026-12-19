<script setup lang="ts">
import { CalendarDays, ChevronDown, ChevronRight } from "@lucide/vue";
import { computed } from "vue";
import { RouterLink } from "vue-router";
import DayDot, { MARK_TEXT } from "@/components/DayDot.vue";
import ViewHeader from "@/components/ViewHeader.vue";
import { MONTHS_FR } from "../../domain/print";
import { frenchSpacing } from "../../domain/french-spacing";
import {
  programGrid,
  programmeSummary,
  type GridCell,
  type WeeklyLine,
} from "../../domain/programme-view";
import { activityIcon, seanceIcon } from "../lib/seance-icons";
import { useAppStore } from "../stores/app";

/** Programme en lecture seule (lot 20) : où on en est, toutes les semaines d'un coup, règles. */
const store = useAppStore();
const summary = computed(() =>
  store.bundle ? programmeSummary({ bundle: store.bundle, today: store.today }) : null,
);
const longDate = (d: string) => `${Number(d.slice(8))} ${MONTHS_FR[Number(d.slice(5, 7)) - 1]}`;
const where = computed(() => {
  const s = summary.value;
  if (!s) return "";
  if (s.phase === "before") return `Commence le ${longDate(s.start)} · ${s.weeks} semaines`;
  if (s.phase === "after") return `Terminé le ${longDate(s.end)}`;
  return `Semaine ${s.current} sur ${s.weeks} · jusqu'au ${longDate(s.end)}`;
});
/** Ce qui change, sous la ligne de sa semaine. */
const changes = computed(() => new Map(summary.value?.changes.map((c) => [c.week, c.lines])));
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
    <ViewHeader title="Programme" />

    <p v-if="!summary">Aucun programme.</p>

    <template v-else>
      <div class="plate flex flex-col gap-3 rounded-3xl p-4">
        <div class="flex items-center gap-3">
          <span class="flex size-12 shrink-0 items-center justify-center rounded-full bg-surface-2">
            <CalendarDays class="size-6" aria-hidden="true" />
          </span>
          <div class="min-w-0 flex-1">
            <h2 data-testid="nom" class="text-lg leading-tight font-semibold">
              {{ frenchSpacing(summary.name) }}
            </h2>
            <p data-testid="periode" class="text-sm text-muted-foreground">{{ where }}</p>
          </div>
        </div>
        <p v-if="summary.goal && summary.goal !== summary.name" data-testid="objectif">
          {{ frenchSpacing(summary.goal) }}
        </p>
        <div data-testid="avancement" class="flex gap-1" aria-hidden="true">
          <i
            v-for="n in summary.weeks"
            :key="n"
            :data-on="summary.phase === 'after' || (summary.current ?? 0) >= n"
            class="h-1.5 flex-1 rounded-full bg-foreground/20 data-[on=true]:bg-foreground"
          />
        </div>
      </div>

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
            class="flex flex-col rounded-2xl border-2 p-0.5"
            :class="w.current ? 'border-foreground' : 'border-transparent'"
          >
            <div class="flex items-center gap-1">
              <span class="w-6 shrink-0 text-center text-sm font-semibold"
                ><span class="sr-only">Semaine </span>{{ w.week }}</span
              >
              <span
                v-for="c in w.cells"
                :key="c.day"
                data-testid="grille-case"
                :aria-label="cellText(c)"
                role="img"
                class="flex flex-1 items-center justify-center py-1"
              >
                <DayDot :mark="cellMark(c)" :icon="cellIcon(c)" large />
              </span>
            </div>
            <p
              v-if="changes.get(w.week)"
              data-testid="changement"
              class="pr-2 pb-1 pl-8 text-sm text-muted-foreground"
            >
              {{ changes.get(w.week)!.join(" · ") }}
            </p>
          </div>
        </div>
      </section>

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
