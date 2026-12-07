<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from "vue";
import { RouterLink, useRoute, useRouter } from "vue-router";
import { Button } from "@/components/ui/button";
import Segmented from "@/components/Segmented.vue";
import ViewHeader from "@/components/ViewHeader.vue";
import {
  calendarList,
  calendarWeeks,
  dayCell,
  type CalDay,
  type CalInput,
  type ListRow,
  type MarkSubject,
} from "../../domain/calendar";
import { cardSession } from "../../domain/day-card";
import { DAY_NAMES } from "../../domain/home";
import { MONTHS_FR } from "../../domain/print";
import { programmeSummary } from "../../domain/programme-view";
import { dayOf } from "../../domain/week";
import DayDot, { MARK_TEXT } from "@/components/DayDot.vue";
import { activityIcon, seanceDotIcon } from "../lib/seance-icons";
import { useCalendarView } from "../composables/useCalendarView";
import { useAppStore } from "../stores/app";

/** Calendrier continu (Mois) ou à plat (Liste) ; toucher un jour ouvre sa page. */
const store = useAppStore();
const route = useRoute();
const router = useRouter();

const today = computed(() => store.today);

const input = computed<CalInput | null>(() => {
  const b = store.bundle;
  if (!b) return null;
  return {
    bundle: b,
    entries: store.journal,
    adjustments: store.adjustments,
    today: today.value,
    session: cardSession(store.session),
  };
});

/**
 * La vue vit dans l'URL (`?vue=liste`), le retour arrière depuis un jour la retrouve ; sans
 * `?vue`, un mois demandé (`?mois`) ouvre Mois, sinon la vue préférée — lue dès le premier rendu,
 * sans détour par l'URL (pas de frame en Mois avant la Liste).
 */
const preferred = useCalendarView();
const view = computed<"mois" | "liste">(() =>
  route.query.vue === "liste"
    ? "liste"
    : route.query.vue === "mois" || typeof route.query.mois === "string"
      ? "mois"
      : preferred.value,
);
function setView(v: "mois" | "liste"): void {
  preferred.value = v;
  if ((route.query.vue === "liste") === (v === "liste")) return;
  const rest = { ...route.query };
  delete rest.vue;
  void router.replace({ query: v === "liste" ? { ...rest, vue: "liste" } : rest });
}

/** Bandeau seulement pendant le programme. */
const banner = computed(() => {
  const b = store.bundle;
  const s = b ? programmeSummary({ bundle: b, today: today.value }) : null;
  return s && s.phase === "during" && s.current !== null ? s : null;
});

const weeks = computed(() => (input.value ? calendarWeeks(input.value) : []));
const list = computed(() => (input.value ? calendarList(input.value) : null));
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
const todayMark = computed(() => (input.value ? dayCell(input.value, today.value).mark : "none"));

const LETTERS = ["L", "M", "M", "J", "V", "S", "D"];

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

const grid = ref<HTMLElement | null>(null);
/**
 * Amène un titre de mois en haut (`?mois=AAAA-MM`, sinon celui de la semaine courante, qui la
 * suit : un mois tient sur l'écran). Le mois courant prend la branche de la semaine courante : tant
 * qu'elle commence au mois d'avant (au pire un 1er dimanche : les six premiers jours), elle
 * passerait sous son titre. Sans titre avant elle, la semaine au centre (jsdom n'a pas
 * `scrollIntoView`).
 */
async function showMonth(month?: string): Promise<void> {
  await nextTick();
  const root = grid.value;
  if (!root) return;
  const asked =
    month && month !== today.value.slice(0, 7)
      ? root.querySelector<HTMLElement>(`[data-testid=cal-month][data-month="${month}"]`)
      : null;
  if (asked && typeof asked.scrollIntoView === "function") {
    asked.scrollIntoView({ block: "start" });
    return;
  }
  const nodes = [
    ...root.querySelectorAll<HTMLElement>("[data-testid=cal-month], [data-current-week]"),
  ];
  const at = nodes.findIndex((n) => n.hasAttribute("data-current-week"));
  const week = nodes[at];
  if (!week || typeof week.scrollIntoView !== "function") return;
  const head = nodes.slice(0, at).at(-1);
  if (head) head.scrollIntoView({ block: "start" });
  else week.scrollIntoView({ block: "center" });
}
const askedMonth = () => (typeof route.query.mois === "string" ? route.query.mois : undefined);
onMounted(() => {
  if (view.value === "mois") void showMonth(askedMonth());
});
watch(view, (v) => {
  if (v === "mois") void showMonth();
});
</script>

<template>
  <section class="mx-auto flex min-h-dvh max-w-xl flex-col gap-4 p-4 pb-8">
    <ViewHeader title="Calendrier">
      <Segmented
        aria-label="Vue"
        :options="[
          { id: 'mois', label: 'Mois' },
          { id: 'liste', label: 'Liste' },
        ]"
        :model-value="view"
        @update:model-value="(v) => setView(v as 'mois' | 'liste')"
      />
    </ViewHeader>

    <p v-if="!store.bundle" class="text-muted-foreground">Aucune séance pour l'instant.</p>

    <template v-else>
      <RouterLink
        v-if="banner"
        data-testid="programme-banner"
        :to="{ name: 'programme' }"
        class="hover-tint cursor-pointer flex min-h-12 items-center justify-between gap-2 rounded-2xl border border-border px-3 py-2"
      >
        <span class="min-w-0"
          ><b>{{ banner.goal }}</b
          ><span class="text-muted-foreground">
            · semaine {{ banner.current }} sur {{ banner.weeks }}</span
          ></span
        >
        <span class="shrink-0 underline underline-offset-4">Programme ›</span>
      </RouterLink>

      <template v-if="view === 'mois'">
        <!-- Même calcul que la bande : la grille déborde de 10 px de chaque côté, écart de 2 px. -->
        <div ref="grid" class="-mx-2.5 flex flex-col gap-0.5">
          <div
            class="grid grid-cols-7 gap-0.5 text-center text-xs uppercase text-muted-foreground"
            aria-hidden="true"
          >
            <span v-for="(l, i) in LETTERS" :key="i">{{ l }}</span>
          </div>
          <template v-for="w in weeks" :key="w.monday">
            <h2
              v-if="w.monthLabel"
              data-testid="cal-month"
              :data-month="w.month"
              class="scroll-mt-4 px-2.5 pt-3 pb-1 text-base font-semibold"
            >
              {{ w.monthLabel }}
            </h2>
            <ul
              data-testid="cal-week"
              :data-current-week="w.days.some((d) => d.isToday) || undefined"
              class="grid grid-cols-7 gap-0.5"
            >
              <li v-for="d in w.days" :key="d.date">
                <button
                  type="button"
                  :data-testid="`cal-${d.date}`"
                  :aria-current="d.isToday ? 'date' : undefined"
                  :aria-label="cellLabel(d)"
                  class="hover-tint cursor-pointer flex min-h-12 w-full flex-col items-center justify-center gap-0.5 rounded-lg border py-1 text-base text-foreground"
                  :class="
                    d.isToday ? 'border-2 border-foreground font-semibold' : 'border-transparent'
                  "
                  @click="open(d.date)"
                >
                  <span>{{ d.num }}</span>
                  <DayDot :mark="d.mark" :icon="iconOf(d.subject)" />
                </button>
              </li>
            </ul>
          </template>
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
      </template>

      <template v-else-if="list">
        <section
          v-for="s in [
            { key: 'today', title: 'Aujourd\'hui', rows: list.today ? [list.today] : [] },
            { key: 'upcoming', title: 'À venir', rows: upcomingRows },
            { key: 'done', title: 'Fait', rows: list.done },
          ].filter((x) => x.rows.length)"
          :key="s.key"
          :data-testid="`list-${s.key}`"
          class="flex flex-col gap-1"
        >
          <h2 class="text-base font-semibold text-muted-foreground">{{ s.title }}</h2>
          <ul class="flex flex-col gap-1">
            <li v-for="r in s.rows" :key="r.date">
              <button
                type="button"
                :data-testid="`row-${r.date}`"
                class="hover-tint cursor-pointer flex min-h-12 w-full items-center gap-3 rounded-lg px-1 py-1 text-left"
                @click="open(r.date)"
              >
                <DayDot
                  :mark="s.key === 'upcoming' ? 'planned' : s.key === 'done' ? 'done' : todayMark"
                  :icon="iconOf(r.subject)"
                />
                <span class="min-w-0 flex-1">
                  <span
                    data-testid="row-title"
                    class="line-clamp-2"
                    :class="{ 'font-semibold': s.key !== 'upcoming' }"
                    >{{ rowTitle(r) }}</span
                  >
                  <span v-if="r.sub" class="line-clamp-2 text-sm text-muted-foreground">{{
                    r.sub
                  }}</span>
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
        <p
          v-if="!list.upcoming.length && !list.today && !list.done.length"
          class="text-muted-foreground"
        >
          Rien pour l'instant.
        </p>
      </template>
    </template>
  </section>
</template>
