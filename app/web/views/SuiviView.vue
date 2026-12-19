<script setup lang="ts">
import { computed } from "vue";
import { useRoute, useRouter } from "vue-router";
import { ChevronLeft, ChevronRight } from "@lucide/vue";
import { Button } from "@/components/ui/button";
import ListLink from "@/components/ListLink.vue";
import ViewHeader from "@/components/ViewHeader.vue";
import WeekCap from "@/components/WeekCap.vue";
import { calendarMonth, type CalDay, type MarkSubject } from "../../domain/calendar";
import { heldMonth, heldMonthText, heldWeek } from "../../domain/held";
import { DAY_NAMES, fullDay } from "../../domain/home";
import { MONTHS_FR } from "../../domain/print";
import { programmeLinkSub, programmeSummary } from "../../domain/programme-view";
import { nextBilan } from "../../domain/bilan";
import { unreadText } from "../../domain/reponses";
import { useReponses } from "../composables/useReponses";
import { weekTest } from "../../domain/reperes";
import { DAYS } from "../../domain/schema";
import { dayOf } from "../../domain/week";
import DayDot, { MARK_TEXT } from "@/components/DayDot.vue";
import { activityIcon, seanceDotIcon } from "../lib/seance-icons";
import { useCalendarInput } from "../composables/useCalendarInput";
import { useAppStore } from "../stores/app";

/**
 * Progrès (lot 17a, ex-Suivi), page de premier niveau : le cap de la semaine, le mois (‹ ›) avec sa grille aux
 * codes de la bande de la semaine et sa légende, puis les rangées Programme et Mes tests.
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

const programme = computed(() => {
  const b = store.bundle;
  const s = b ? programmeSummary({ bundle: b, today: today.value }) : null;
  return s ? programmeLinkSub(s) : null;
});

/** Cap de la semaine en cours, quel que soit le mois affiché : la page ne saute pas aux ‹ ›. */
const week = computed(() =>
  heldWeek({ bundle: store.bundle, entries: store.journal, date: today.value, today: today.value }),
);
const showCap = computed(() => week.value.planned !== null || week.value.held > 0);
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

/** « Cette semaine : <test> » quand un test est à faire ; sinon la rangée n'a pas de ligne. */
const testSub = computed(() => {
  const t = weekTest({ bundle: store.bundle, entries: store.journal, today: today.value });
  if (t) return `Cette semaine : ${t.repere.label}`;
  const b = nextBilan({ bundle: store.bundle, entries: store.journal, today: today.value });
  if (!b) return undefined;
  return `Prochain bilan : ${b.date === today.value ? "aujourd'hui" : fullDay(b.date).toLowerCase()}`;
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
      <WeekCap v-if="showCap" :week="week" />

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
          Mêmes codes que la bande de la semaine : tuile `surface`, numéro sur deux chiffres, marque
          dessous ; aujourd'hui = tuile inversée ; jour d'un mois voisin = sans tuile, atténué.
          Même largeur que le reste de la page, écart de 2 px.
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
                class="flex min-h-16 w-full cursor-pointer flex-col items-center justify-center gap-1 rounded-2xl py-1.5 text-base leading-6 font-semibold transition-colors duration-(--duration-state)"
                :class="
                  d.isToday
                    ? 'bg-select text-select-foreground'
                    : d.outside
                      ? 'hover-tint text-muted-foreground'
                      : 'hover-tint bg-surface text-foreground'
                "
                @click="open(d.date)"
              >
                <span>{{ String(d.num).padStart(2, "0") }}</span>
                <DayDot :mark="d.mark" :icon="iconOf(d.subject)" :inverted="d.isToday" />
              </button>
            </li>
          </ul>
        </div>
        <p
          data-testid="legend"
          class="flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground"
        >
          <span
            v-for="m in ['done', 'planned', 'dropped'] as const"
            :key="m"
            class="flex items-center gap-1.5"
          >
            <DayDot :mark="m" :icon="null" small />
            {{ MARK_TEXT[m] }}
          </span>
        </p>
      </div>

      <ListLink
        v-if="programme !== null"
        data-testid="programme-row"
        :to="{ name: 'programme' }"
        title="Programme"
        :sub="programme"
      />
      <ListLink
        v-if="store.bundle.reperes?.length"
        data-testid="tests-row"
        :to="{ name: 'tests' }"
        title="Mes tests"
        :sub="testSub"
      />
      <ListLink data-testid="notes-row" :to="{ name: 'notes' }" title="Mes notes" :sub="notesSub" />
    </template>
  </section>
</template>
