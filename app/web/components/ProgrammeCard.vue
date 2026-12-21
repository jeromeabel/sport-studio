<script setup lang="ts">
import { ChevronDown, ChevronRight, Route } from "@lucide/vue";
import { computed, ref, useId } from "vue";
import { RouterLink } from "vue-router";
import { frenchSpacing } from "../../domain/french-spacing";
import { MONTHS_FR } from "../../domain/print";
import type { ProgrammeSummary, WeeklyLine } from "../../domain/programme-view";
import { activityIcon, seanceIcon } from "../lib/seance-icons";

/**
 * Carte programme du Calendrier (lot 21), dépliée sur place (˅ → ˄). Fermée : nom, où on en est,
 * un segment par semaine. Ouverte : objectif, ce qui change cette semaine, la semaine type, règles.
 */
const props = defineProps<{ summary: ProgrammeSummary }>();
const open = ref(false);
const bodyId = useId();

const longDate = (d: string) => `${Number(d.slice(8))} ${MONTHS_FR[Number(d.slice(5, 7)) - 1]}`;
const where = computed(() => {
  const s = props.summary;
  if (s.phase === "before") return `Commence le ${longDate(s.start)} · ${s.weeks} semaines`;
  if (s.phase === "after") return `Terminé le ${longDate(s.end)}`;
  return `Semaine ${s.current} sur ${s.weeks} · jusqu'au ${longDate(s.end)}`;
});

/** Semaine passée (pleine atténuée), en cours (pleine), à venir. */
const weekState = (n: number): "past" | "current" | "next" => {
  const s = props.summary;
  if (s.phase === "after") return "past";
  if (s.current === null) return "next";
  return n < s.current ? "past" : n === s.current ? "current" : "next";
};

const thisWeek = computed(
  () => props.summary.changes.find((c) => c.week === props.summary.current)?.lines ?? [],
);
const lineIcon = (l: WeeklyLine) =>
  l.seance !== undefined ? seanceIcon(l.type) : activityIcon(l.activity);
</script>

<template>
  <section data-testid="programme-card" class="flex flex-col rounded-3xl bg-surface">
    <button
      type="button"
      data-testid="programme-toggle"
      :aria-expanded="open"
      :aria-controls="bodyId"
      class="hover-tint flex cursor-pointer flex-col gap-3 rounded-3xl p-4 text-left"
      @click="open = !open"
    >
      <span class="flex items-center gap-3">
        <span class="flex size-12 shrink-0 items-center justify-center rounded-full bg-surface-2">
          <Route class="size-6" aria-hidden="true" />
        </span>
        <span class="min-w-0 flex-1">
          <span data-testid="programme-name" class="block text-lg leading-tight font-semibold">
            {{ frenchSpacing(summary.name) }}
          </span>
          <span data-testid="programme-where" class="block text-sm text-muted-foreground">
            {{ where }}
          </span>
        </span>
        <ChevronDown
          class="size-5 shrink-0 transition-transform duration-(--duration-state)"
          :class="open && 'rotate-180'"
          aria-hidden="true"
        />
      </span>
      <span class="flex gap-1" aria-hidden="true">
        <i
          v-for="n in summary.weeks"
          :key="n"
          data-testid="programme-week"
          :data-state="weekState(n)"
          class="h-1.5 flex-1 rounded-full bg-foreground/20 data-[state=current]:bg-foreground data-[state=past]:bg-foreground/50"
        />
      </span>
    </button>

    <div
      v-if="open"
      :id="bodyId"
      data-testid="programme-body"
      class="flex flex-col gap-5 px-4 pb-4"
    >
      <p v-if="summary.goal && summary.goal !== summary.name" data-testid="programme-goal">
        {{ frenchSpacing(summary.goal) }}
      </p>

      <section
        v-if="thisWeek.length > 0"
        data-testid="programme-changes"
        class="flex flex-col gap-2"
      >
        <h3 class="section-label">Cette semaine</h3>
        <ul class="flex flex-col gap-1">
          <li v-for="c in thisWeek" :key="c" data-testid="programme-change">{{ c }}</li>
        </ul>
      </section>

      <section
        v-if="summary.phase !== 'after' && summary.weekly.length > 0"
        class="flex flex-col gap-2"
      >
        <h3 class="section-label">Chaque semaine</h3>
        <ul class="flex flex-col divide-y divide-border overflow-hidden rounded-2xl bg-surface-2">
          <li v-for="l in summary.weekly" :key="l.key" data-testid="programme-line">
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
        <h3 class="section-label">Règles</h3>
        <div class="flex flex-col divide-y divide-border overflow-hidden rounded-2xl bg-surface-2">
          <details
            v-for="r in summary.rules"
            :key="r.title"
            data-testid="programme-rule"
            class="group"
          >
            <summary
              class="hover-tint flex min-h-14 cursor-pointer list-none items-center gap-3 px-4 font-semibold [&::-webkit-details-marker]:hidden"
            >
              <span class="min-w-0 flex-1"
                >{{ frenchSpacing(r.title) }} ({{ r.items.length }})</span
              >
              <ChevronDown
                class="size-5 shrink-0 transition-transform group-open:rotate-180"
                aria-hidden="true"
              />
            </summary>
            <ul class="list-disc space-y-3 px-4 pb-4 pl-12">
              <li v-for="item in r.items" :key="item">{{ frenchSpacing(item) }}</li>
            </ul>
          </details>
        </div>
      </section>
    </div>
  </section>
</template>
