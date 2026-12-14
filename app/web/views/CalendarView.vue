<script setup lang="ts">
import { computed } from "vue";
import { useRoute, useRouter } from "vue-router";
import { ChevronLeft, ChevronRight } from "@lucide/vue";
import { Button } from "@/components/ui/button";
import ListLink from "@/components/ListLink.vue";
import ViewHeader from "@/components/ViewHeader.vue";
import WeekCap from "@/components/WeekCap.vue";
import {
  calendarList,
  calendarMonth,
  weekCap,
  type CalDay,
  type ListRow,
  type MarkSubject,
} from "../../domain/calendar";
import { heldCounts, heldLineFor, heldMonthText } from "../../domain/held";
import { DAY_NAMES } from "../../domain/home";
import { MONTHS_FR } from "../../domain/print";
import { programmeLinkSub, programmeSummary } from "../../domain/programme-view";
import { DAYS } from "../../domain/schema";
import { dayOf } from "../../domain/week";
import DayDot, { MARK_TEXT } from "@/components/DayDot.vue";
import { activityIcon, seanceDotIcon } from "../lib/seance-icons";
import { useCalendarInput } from "../composables/useCalendarInput";
import { useAppStore } from "../stores/app";

/**
 * Calendrier (lots 14d et 15), une seule page : le mois (‹ ›), sa grille aux codes de la bande de la
 * semaine, la légende, le suivi en une ligne, le programme, puis « À venir » et « Fait ».
 * Toucher un jour ouvre sa page ; aujourd'hui ramène à l'accueil.
 */
const store = useAppStore();
const route = useRoute();
const router = useRouter();

const today = computed(() => store.today);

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
const cap = computed(() => (input.value ? weekCap(input.value) : null));
const capMonth = computed(() =>
  heldMonthText(
    heldCounts({ bundle: store.bundle, entries: store.journal, today: today.value }).month,
    today.value,
  ),
);

/**
 * Régularité : un fait, en texte ; jamais de série ni de badge. Au mois courant, le cap de la
 * semaine la dit déjà ; elle reste pour un mois passé, ou sans rien de prévu cette semaine.
 */
const held = computed(() =>
  cap.value && month.value?.month === today.value.slice(0, 7)
    ? null
    : heldLineFor({
        bundle: store.bundle,
        entries: store.journal,
        today: today.value,
        month: month.value?.month,
      }),
);

/** « À venir » et « Fait » suivent le mois affiché. */
const list = computed(() => (input.value ? calendarList(input.value, month.value?.month) : null));
/** « À venir » : 7 lignes, la suite (les 13 jours de la liste) sur demande. */
const UPCOMING_SHOWN = 7;
const more = computed(() => route.query.suite === "1");
function showMore(): void {
  void router.replace({ query: { ...route.query, suite: "1" } });
}
const upcomingRows = computed(() => {
  const rows = list.value?.upcoming ?? [];
  return more.value ? rows : rows.slice(0, UPCOMING_SHOWN);
});
const hasMore = computed(() => !more.value && (list.value?.upcoming.length ?? 0) > UPCOMING_SHOWN);

const iconOf = (s: MarkSubject | null) =>
  !s ? null : s.kind === "seance" ? seanceDotIcon(s.type) : activityIcon(s.activity);

const monthOf = (date: string) => MONTHS_FR[Number(date.slice(5, 7)) - 1] ?? "";

/** « Jeudi 26 novembre, fait » (+ « , aujourd'hui »). */
const cellLabel = (d: CalDay) =>
  `${DAY_NAMES[dayOf(d.date)]} ${d.num} ${monthOf(d.date)}, ${MARK_TEXT[d.mark]}${
    d.isToday ? ", aujourd'hui" : ""
  }`;

/** « Jeu 3 · Renfo ». */
const rowTitle = (r: ListRow) => {
  const day = `${DAY_NAMES[dayOf(r.date)].slice(0, 3)} ${Number(r.date.slice(8, 10))}`;
  return r.title ? `${day} · ${r.title}` : day;
};

/** Aujourd'hui vit à l'accueil ; tout autre jour, sur sa page. */
function open(date: string): void {
  void router.push(date === today.value ? { name: "home" } : { name: "day", params: { date } });
}
</script>

<template>
  <section class="mx-auto flex min-h-dvh max-w-xl flex-col gap-6 p-4 pb-8">
    <ViewHeader title="Calendrier" />

    <p v-if="!store.bundle" class="text-muted-foreground">Aucune séance pour l'instant.</p>

    <template v-else-if="month && list">
      <div class="flex flex-col gap-3">
        <!-- Titre du mois à gauche, ‹ › groupés à droite en icônes discrètes (48 px). -->
        <div class="flex items-center gap-1">
          <h2
            data-testid="cal-month"
            :data-month="month.month"
            class="min-w-0 flex-1 text-xl font-semibold"
            aria-live="polite"
          >
            {{ month.label }}
          </h2>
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

      <WeekCap v-if="cap" :cap="cap" :month-text="capMonth" />
      <p v-if="held" data-testid="held-line" class="text-muted-foreground">{{ held }}</p>
      <ListLink
        v-if="programme !== null"
        data-testid="programme-banner"
        :to="{ name: 'programme' }"
        title="Programme"
        :sub="programme"
      />
      <ListLink
        v-if="store.bundle.reperes?.length"
        data-testid="reperes-link"
        :to="{ name: 'reperes' }"
        title="Mes repères"
        sub="Les petits tests et leurs paliers"
      />

      <section
        v-for="s in [
          { key: 'upcoming', title: 'À venir', rows: upcomingRows },
          { key: 'done', title: 'Fait', rows: list.done },
        ].filter((x) => x.rows.length)"
        :key="s.key"
        :data-testid="`list-${s.key}`"
        class="flex flex-col gap-1"
      >
        <h2 class="section-label">{{ s.title }}</h2>
        <ul class="flex flex-col gap-1">
          <li v-for="r in s.rows" :key="r.date">
            <button
              type="button"
              :data-testid="`row-${r.date}`"
              class="hover-tint flex min-h-12 w-full cursor-pointer items-center gap-3 rounded-lg px-1 py-1 text-left"
              @click="open(r.date)"
            >
              <DayDot :mark="s.key === 'upcoming' ? 'planned' : 'done'" :icon="iconOf(r.subject)" />
              <span class="min-w-0 flex-1">
                <span data-testid="row-title" class="line-clamp-2 font-semibold">{{
                  rowTitle(r)
                }}</span>
                <span
                  v-if="r.sub"
                  class="line-clamp-2 text-sm first-letter:uppercase text-muted-foreground"
                  >{{ r.sub }}</span
                >
              </span>
            </button>
          </li>
        </ul>
        <Button
          v-if="s.key === 'upcoming' && hasMore"
          type="button"
          variant="outline"
          size="xl"
          data-testid="list-more"
          class="self-start"
          @click="showMore"
        >
          Voir la suite
        </Button>
      </section>
    </template>
  </section>
</template>
