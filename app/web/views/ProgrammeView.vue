<script setup lang="ts">
import { ChevronRight } from "@lucide/vue";
import { computed } from "vue";
import { RouterLink } from "vue-router";
import ViewHeader from "@/components/ViewHeader.vue";
import { frenchSpacing } from "../../domain/french-spacing";
import { programmeSummary, shortDate, type WeeklyLine } from "../../domain/programme-view";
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
const lineIcon = (l: WeeklyLine) =>
  l.seance !== undefined ? seanceIcon(l.type) : activityIcon(l.activity);
</script>

<template>
  <section class="mx-auto flex max-w-xl flex-col gap-5 p-4">
    <ViewHeader title="Programme">
      <template v-if="summary">
        <p v-if="summary.goal" data-testid="objectif">{{ summary.goal }}</p>
        <p data-testid="periode" class="text-muted-foreground">{{ period }}</p>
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
      <div class="flex min-h-12 items-center justify-between gap-3">
        <p v-if="summary.phase === 'during'" class="font-semibold">
          Semaine {{ summary.current }} sur {{ summary.weeks }}
        </p>
        <p v-else-if="summary.phase === 'before'" class="font-semibold">
          Commence le {{ shortDate(summary.start) }}
        </p>
        <p v-else class="font-semibold">Programme terminé le {{ shortDate(summary.end) }}</p>
        <RouterLink
          :to="{ name: 'calendar' }"
          class="inline-flex min-h-12 items-center text-muted-foreground underline underline-offset-4"
          >Calendrier ›</RouterLink
        >
      </div>

      <section v-if="summary.phase !== 'after'" class="flex flex-col gap-1">
        <h2 class="text-sm font-semibold text-muted-foreground">Chaque semaine</h2>
        <ul class="flex flex-col divide-y divide-border">
          <li
            v-for="l in summary.weekly"
            :key="l.key"
            data-testid="ligne"
            class="flex min-h-12 items-center gap-3"
          >
            <component :is="lineIcon(l)" class="size-5 shrink-0" aria-hidden="true" />
            <RouterLink
              v-if="l.seance"
              :to="{ name: 'seance', params: { slug: l.seance } }"
              class="hover-tint inline-flex min-h-12 flex-1 cursor-pointer items-center rounded-md underline underline-offset-4"
              >{{ l.label }}</RouterLink
            >
            <span v-else class="flex-1">{{ l.label }}</span>
            <span class="shrink-0 text-sm text-muted-foreground"
              >{{ l.days.join(", ")
              }}<template v-if="l.minutes"> · {{ l.minutes }} min</template></span
            >
          </li>
        </ul>
      </section>

      <section v-if="summary.changes.length > 0" class="flex flex-col gap-1">
        <h2 class="text-sm font-semibold text-muted-foreground">Ce qui change</h2>
        <ul class="flex flex-col divide-y divide-border">
          <li
            v-for="c in summary.changes"
            :key="c.week"
            data-testid="changement"
            class="flex min-h-12 items-center justify-between gap-3"
          >
            <span>Semaine {{ c.week }}</span>
            <span class="text-right text-sm text-muted-foreground">{{ c.lines.join(" · ") }}</span>
          </li>
        </ul>
      </section>

      <section v-if="summary.rules.length > 0" class="flex flex-col gap-1">
        <h2 class="text-sm font-semibold text-muted-foreground">Règles</h2>
        <div class="flex flex-col divide-y divide-border">
          <details v-for="r in summary.rules" :key="r.title" data-testid="regle" class="group">
            <summary
              class="flex min-h-12 cursor-pointer list-none [&::-webkit-details-marker]:hidden items-center gap-3 font-semibold"
            >
              <ChevronRight
                class="size-5 shrink-0 transition-transform group-open:rotate-90"
                aria-hidden="true"
              />
              {{ frenchSpacing(r.title) }} ({{ r.items.length }})
            </summary>
            <ul class="list-disc space-y-3 pb-4 pl-8">
              <li v-for="item in r.items" :key="item">{{ frenchSpacing(item) }}</li>
            </ul>
          </details>
        </div>
      </section>

      <p class="text-sm text-muted-foreground">Se modifie à l'ordinateur.</p>
    </template>
  </section>
</template>
