<script setup lang="ts">
import { computed } from "vue";
import { useRoute, useRouter } from "vue-router";
import { ChevronLeft, ChevronRight, NotebookPen } from "@lucide/vue";
import { Button } from "@/components/ui/button";
import ListLink from "@/components/ListLink.vue";
import ProgressTile from "@/components/ProgressTile.vue";
import ViewHeader from "@/components/ViewHeader.vue";
import { calendarMonth, type CalDay, type MarkSubject } from "../../domain/calendar";
import { heldMonth, heldMonthText } from "../../domain/held";
import { DAY_NAMES, fullDay } from "../../domain/home";
import { MONTHS_FR } from "../../domain/print";
import { programmeSummary, shortDate } from "../../domain/programme-view";
import { nextBilan } from "../../domain/bilan";
import { unreadText } from "../../domain/reponses";
import { useReponses } from "../composables/useReponses";
import { weekTest } from "../../domain/reperes";
import { DAYS } from "../../domain/schema";
import { dayOf } from "../../domain/week";
import { MARK_TEXT } from "@/components/DayDot.vue";
import { activityIcon, seanceDotIcon } from "../lib/seance-icons";
import { useCalendarInput } from "../composables/useCalendarInput";
import { useAppStore } from "../stores/app";

/**
 * Progrès (lot 20), page de premier niveau : deux tuiles (Programme, Tests), le mois (‹ ›) en
 * grille, puis Notes. Un jour tenu = tuile inversée ; aujourd'hui = contour épais.
 * Toucher un jour ouvre sa page ; aujourd'hui ramène à l'accueil.
 */
const store = useAppStore();
const route = useRoute();
const router = useRouter();

const today = computed(() => store.today);
const { unread } = useReponses();
const notesSub = computed(() => unreadText(unread.value.length) ?? undefined);

const input = useCalendarInput();

/** Le mois affiché vit dans l'URL (`?mois=AAAA-MM`) : le retour depuis un jour le retrouve. */
const month = computed(() =>
  input.value
    ? calendarMonth(
        input.value,
        typeof route.query.mois === "string" ? route.query.mois : undefined,
      )
    : null,
);
function showMonth(m: string | null): void {
  if (m) void router.replace({ query: { ...route.query, mois: m } });
}

/** Tuile Programme : où on en est, en nombre de semaines. */
const programme = computed(() => {
  const b = store.bundle;
  const s = b ? programmeSummary({ bundle: b, today: today.value }) : null;
  if (!s) return null;
  if (s.phase === "before")
    return {
      main: `${s.weeks} semaines`,
      sub: `commence le ${shortDate(s.start)}`,
      steps: { on: 0, total: s.weeks },
    };
  if (s.phase === "after" || s.current === null)
    return {
      main: "Terminé",
      sub: `le ${shortDate(s.end)}`,
      steps: { on: s.weeks, total: s.weeks },
    };
  return {
    main: `${s.current} / ${s.weeks}`,
    sub: "semaines",
    steps: { on: s.current, total: s.weeks },
  };
});

/** Jours tenus du mois affiché, pas du mois en cours. */
const monthText = computed(() =>
  month.value
    ? heldMonthText(
        heldMonth({
          bundle: store.bundle,
          entries: store.journal,
          month: month.value.month,
          today: today.value,
        }),
      )
    : "",
);

/** Tuile Tests : celui de la semaine et ses niveaux, sinon le prochain bilan, sinon le compte. */
const tests = computed(() => {
  const reperes = store.bundle?.reperes ?? [];
  if (!reperes.length) return null;
  const t = weekTest({ bundle: store.bundle, entries: store.journal, today: today.value });
  if (t)
    return {
      main: t.repere.label,
      sub: "à faire cette semaine",
      ...(t.repere.kind === "palier" && {
        steps: { on: t.reached, total: t.repere.paliers.length },
      }),
    };
  const b = nextBilan({ bundle: store.bundle, entries: store.journal, today: today.value });
  if (b)
    return {
      main: "Bilan",
      sub: b.date === today.value ? "aujourd'hui" : fullDay(b.date).toLowerCase(),
    };
  const n = reperes.filter((r) => r.status !== "paused").length;
  return { main: String(n), sub: n > 1 ? "tests" : "test" };
});

const iconOf = (s: MarkSubject | null) =>
  !s ? null : s.kind === "seance" ? seanceDotIcon(s.type) : activityIcon(s.activity);

const monthOf = (date: string) => MONTHS_FR[Number(date.slice(5, 7)) - 1] ?? "";

/** « Jeudi 26 novembre, fait » (+ « , aujourd'hui »). */
const cellLabel = (d: CalDay) =>
  `${DAY_NAMES[dayOf(d.date)]} ${d.num} ${monthOf(d.date)}, ${MARK_TEXT[d.mark]}${
    d.isToday ? ", aujourd'hui" : ""
  }`;

/** Aujourd'hui vit à l'accueil ; tout autre jour, sur sa page. */
function open(date: string): void {
  void router.push(date === today.value ? { name: "home" } : { name: "day", params: { date } });
}
</script>

<template>
  <section class="mx-auto flex min-h-dvh max-w-xl flex-col gap-6 p-4 pb-8">
    <ViewHeader title="Progrès" root />

    <p v-if="!store.bundle" class="text-muted-foreground">Aucune séance pour l'instant.</p>

    <template v-else-if="month">
      <div
        v-if="programme || tests"
        data-testid="tiles"
        class="grid gap-3"
        :class="programme && tests ? 'grid-cols-2' : 'grid-cols-1'"
      >
        <ProgressTile
          v-if="programme"
          data-testid="programme-tile"
          :to="{ name: 'programme' }"
          title="Programme"
          v-bind="programme"
        />
        <ProgressTile
          v-if="tests"
          data-testid="tests-tile"
          :to="{ name: 'tests' }"
          title="Tests"
          plate
          v-bind="tests"
        />
      </div>

      <div class="flex flex-col gap-3">
        <!-- Titre du mois à gauche, ‹ › groupés à droite en icônes discrètes (48 px). -->
        <div class="flex items-center gap-1">
          <div class="min-w-0 flex-1">
            <h2
              data-testid="cal-month"
              :data-month="month.month"
              class="truncate text-xl font-semibold"
              aria-live="polite"
            >
              {{ month.label }}
            </h2>
            <p data-testid="month-held" class="text-sm text-muted-foreground">{{ monthText }}</p>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            class="size-12 shrink-0"
            data-testid="month-prev"
            aria-label="Mois précédent"
            :disabled="!month.prev"
            @click="showMonth(month.prev)"
          >
            <ChevronLeft class="size-6" aria-hidden="true" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            class="size-12 shrink-0"
            data-testid="month-next"
            aria-label="Mois suivant"
            :disabled="!month.next"
            @click="showMonth(month.next)"
          >
            <ChevronRight class="size-6" aria-hidden="true" />
          </Button>
        </div>

        <!--
          Une tuile par jour, l'état est la tuile elle-même : tenu = inversée, prévu = icône, pas ce
          jour-là = contour tireté, jour d'un mois voisin = atténué.
        -->
        <div class="flex flex-col gap-0.5">
          <div
            class="grid grid-cols-7 gap-0.5 pb-1 text-center text-xs text-muted-foreground uppercase"
            aria-hidden="true"
          >
            <span v-for="d in DAYS" :key="d">{{ d }}</span>
          </div>
          <ul
            v-for="w in month.weeks"
            :key="w.monday"
            data-testid="cal-week"
            class="grid grid-cols-7 gap-0.5"
          >
            <li v-for="d in w.days" :key="d.date">
              <button
                type="button"
                :data-testid="`cal-${d.date}`"
                :data-outside="d.outside || undefined"
                :aria-current="d.isToday ? 'date' : undefined"
                :aria-label="cellLabel(d)"
                :data-mark="d.mark"
                class="flex min-h-14 w-full cursor-pointer flex-col items-center justify-center gap-0.5 rounded-2xl border-2 py-1 text-base leading-6 font-semibold transition-colors duration-(--duration-state)"
                :class="[
                  d.mark === 'done' ? 'bg-select text-select-foreground' : 'hover-tint',
                  d.mark !== 'done' && (d.outside ? 'text-muted-foreground' : 'bg-surface'),
                  d.mark === 'done' && d.outside && 'opacity-70',
                  d.isToday
                    ? d.mark === 'done'
                      ? 'border-accent'
                      : 'border-foreground'
                    : d.mark === 'dropped'
                      ? 'border-dashed border-border-strong'
                      : 'border-transparent',
                ]"
                @click="open(d.date)"
              >
                <span>{{ d.num }}</span>
                <component
                  :is="iconOf(d.subject)"
                  v-if="iconOf(d.subject) && d.mark !== 'none'"
                  class="size-4"
                  aria-hidden="true"
                />
              </button>
            </li>
          </ul>
        </div>
      </div>

      <ListLink
        data-testid="notes-row"
        :to="{ name: 'notes' }"
        title="Notes"
        :icon="NotebookPen"
        :sub="notesSub"
      />
    </template>
  </section>
</template>
