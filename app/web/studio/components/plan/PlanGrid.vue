<script setup lang="ts">
import { computed } from "vue";
import type { AlertGroup } from "../../../../domain/plan-alerts";
import {
  SORTE_LABEL,
  servesGoal,
  type PlanBand as Band,
  type PlanContext,
  type PlanTest,
  type PlanRow,
  type planGrid,
} from "../../../../domain/plan-grid";
import type { Day } from "../../../../domain/schema";
import { principalItem } from "../../../../domain/week";
import { activityCover, seanceCover } from "../../../lib/covers";
import { testName, type Pane } from "../../plan-page";
import { postureUrl } from "../../preview";
import { addDays, capital, DAY_NAME, shortDayMonth } from "../../programme";
import PlanBand from "./PlanBand.vue";

export type PlanGoal = { id: string; name: string; cibles: string[]; served: boolean };

/** Une ligne par jour, une colonne par semaine. Toucher une case ouvre son jour. */
const props = defineProps<{
  context: PlanContext;
  grid: ReturnType<typeof planGrid>;
  goals: PlanGoal[];
  goal: string | null;
  alerts: AlertGroup[];
  pane: Pane;
  current: number | null;
  reperes: { slug: string; label: string; court?: string }[];
  /** Images qui manquent sur le disque (`checkStudio`). */
  errors?: readonly string[];
}>();
const emit = defineEmits<{ open: [pane: NonNullable<Pane>] }>();

const weeks = computed(() => props.grid.roles.length);
const chosen = computed(() => (props.pane?.kind === "jour" ? props.pane : null));
const openDay = (day: Day, week: number) => emit("open", { kind: "jour", week, day });

/** Un signe par point : la dernière case de sa première semaine ; les tests ont leur ligne. */
const marks = computed(() => {
  const days = new Map<Day, Set<number>>();
  const tests = new Set<number>();
  for (const g of props.alerts) {
    const week = g.weeks[0]!;
    if (g.keys[0]!.startsWith("tests:")) {
      tests.add(week);
      continue;
    }
    const cell = g.cells.filter((c) => c.week === week).at(-1);
    if (cell) days.set(cell.day, (days.get(cell.day) ?? new Set()).add(cell.week));
  }
  return { days, tests };
});

const goalOf = (b: Band) =>
  props.goals.find((g) => b.items.some((i) => servesGoal(i, g)))?.name ?? null;
const isOff = (b: Band) => {
  const g = props.goals.find((x) => x.id === props.goal);
  return g !== undefined && !b.items.some((i) => servesGoal(i, g));
};
/** L'image du jour : ce qu'on y fait le plus longtemps ; celle choisie dans la note d'abord. */
function coverOf(row: PlanRow): string | null {
  const [band] = row.bands
    .filter((b) => b.items.length)
    .sort((a, b) => b.to - b.from - (a.to - a.from));
  const item = band && principalItem({ items: band.items });
  if (!item) return null;
  if (!("seance" in item)) return activityCover(item.activity);
  const seance = props.context.seances.find((s) => s.slug === item.seance);
  if (!seance) return null;
  const own = props.context.exercises.find((e) => e.slug === seance.plan?.image);
  return (own && postureUrl(props.errors ?? [], own)) ?? seanceCover(seance);
}
const rows = computed(() => props.grid.rows.map((r) => ({ ...r, cover: coverOf(r) })));
const testLabel = (t: PlanTest) =>
  "bilan" in t
    ? `${t.bilan}, ${t.count} test${t.count > 1 ? "s" : ""}`
    : testName(props.reperes, t.repere);
</script>

<template>
  <div
    class="grid-plan"
    :class="{ long: weeks > 6, beside: pane }"
    :style="{ '--weeks': weeks }"
    data-testid="plan-grid"
  >
    <div class="corner" />
    <div
      v-for="(role, i) in grid.roles"
      :key="i"
      class="head"
      :data-week="i + 1"
      :data-current="current === i + 1 ? '' : undefined"
      :data-selected="chosen?.week === i + 1 ? '' : undefined"
    >
      <p class="truncate font-semibold">
        Semaine {{ i + 1 }}
        <span v-if="current === i + 1" class="now text-sm text-primary">en cours</span>
      </p>
      <p class="truncate text-sm text-muted-foreground">
        <span class="date">{{ shortDayMonth(addDays(context.programme.start, i * 7)) }} · </span
        >{{ role }}
      </p>
    </div>

    <div
      v-for="row in rows"
      :key="row.day"
      class="row"
      role="group"
      :aria-label="capital(DAY_NAME[row.day])"
      :data-row="row.day"
      :data-selected="chosen?.day === row.day ? '' : undefined"
    >
      <div class="day">
        <span class="image" :class="{ plate: row.cover }"
          ><img v-if="row.cover" :src="row.cover" alt=""
        /></span>
        <span class="min-w-0">
          <span class="block truncate font-semibold">{{ capital(DAY_NAME[row.day]) }}</span>
          <span
            v-for="s in row.sortes.slice(0, 2)"
            :key="s"
            class="block truncate text-sm leading-tight font-semibold"
            :style="{ color: `var(--sorte-${s})` }"
            >{{ SORTE_LABEL[s] }}</span
          >
        </span>
      </div>
      <PlanBand
        v-for="b in row.bands"
        :key="b.from"
        :band="b"
        :day="row.day"
        :weeks="weeks"
        :alert-weeks="[...(marks.days.get(row.day) ?? [])]"
        :selected="chosen?.day === row.day ? chosen.week : null"
        :goal-name="goalOf(b)"
        :off="isOff(b)"
        @open="openDay(row.day, $event)"
      />
    </div>

    <div class="day tests-name font-semibold">Tests</div>
    <div v-for="(list, i) in grid.tests" :key="`t${i}`" class="tests" :data-test-week="i + 1">
      <button
        v-for="t in list"
        :key="`${t.day}-${testLabel(t)}`"
        :title="`${capital(DAY_NAME[t.day])} : ${testLabel(t)}`"
        :aria-label="`${capital(DAY_NAME[t.day])} : ${testLabel(t)}`"
        type="button"
        class="test hover-tint"
        @click="openDay(t.day, i + 1)"
      >
        <span class="test-day">{{ t.day }}. </span>{{ testLabel(t) }}
      </button>
      <span v-if="!list.length" class="text-muted-foreground">Aucun</span>
      <span
        v-if="marks.tests.has(i + 1)"
        class="badge"
        role="img"
        aria-label="À regarder"
        title="À regarder"
        :data-alert="`tests-${i + 1}`"
        >!</span
      >
    </div>
  </div>
</template>

<style scoped>
.grid-plan {
  --first: 11.5rem;
  display: grid;
  grid-template-columns: var(--first) repeat(var(--weeks), minmax(0, 1fr));
  --gap: 0.4rem;
  gap: 0.35rem var(--gap);
}
.row {
  display: contents;
}
.head {
  height: 3.5rem;
  min-width: 0;
  border-bottom: 2px solid transparent;
  padding: 0.2rem 0.85rem 0.4rem;
}
.head[data-current] {
  border-color: var(--primary);
}
/* La semaine en cours garde son trait : la semaine touchée se dit aussi par son fond. */
.head[data-selected] {
  border-radius: 0.75rem 0.75rem 0 0;
  background: var(--surface);
}
.head[data-selected]:not([data-current]) {
  border-color: var(--foreground);
}
.now {
  font-weight: 600;
}
.day {
  display: flex;
  height: 4.35rem;
  min-width: 0;
  align-items: center;
  gap: 0.7rem;
  border-radius: 0.75rem;
}
.row[data-selected] .day {
  outline: 2px solid var(--foreground);
  outline-offset: -2px;
}
.image {
  width: 4.9rem;
  height: 4.1rem;
  flex: none;
  border-radius: 0.75rem;
  padding: 0.25rem;
}
.image img {
  width: 100%;
  height: 100%;
  object-fit: contain;
}
.tests-name {
  height: auto;
  min-height: 3.9rem;
  padding-left: 0.5rem;
}
.tests {
  position: relative;
  display: flex;
  min-width: 0;
  min-height: 3.9rem;
  flex-direction: column;
  align-items: flex-start;
  justify-content: center;
  border-radius: 0.75rem;
  background: var(--surface);
  padding: 0.5rem 0.85rem;
  font-size: var(--text-sm);
}
/* Le signe a sa place : il ne couvre jamais un nom de test. */
.tests:has(.badge) {
  padding-right: 1.8rem;
}
.test {
  max-width: 100%;
  min-height: 1.5rem;
  overflow: hidden;
  border-radius: 0.4rem;
  text-align: left;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.badge {
  position: absolute;
  right: 0.3rem;
  bottom: 0.45rem;
  display: grid;
  width: 1.25rem;
  height: 1.25rem;
  place-items: center;
  border-radius: 50%;
  background: var(--background);
  color: var(--status-warning);
  font-weight: 700;
  line-height: 1;
}
.long {
  --first: 9.5rem;
}
.long .image {
  width: 3.9rem;
}
.long :deep(.cell),
.long .head,
.long .tests {
  padding-inline: 0.5rem;
}
.long .tests:has(.badge) {
  padding-right: 1.8rem;
}
.long :deep(.narrow .title) {
  inset-inline: 0.5rem 0.3rem;
  font-size: var(--text-sm);
}
/* Volet ouvert : mêmes hauteurs, on cache ce qui se lit déjà ailleurs. */
@media (max-width: 1999px) {
  .beside {
    --first: 9.5rem;
    --gap: 0.25rem;
  }
  .beside .day {
    padding-left: 0.7rem;
  }
  .beside .head {
    padding-inline: 0.5rem;
  }
  .beside .image,
  .beside .now,
  .beside .date,
  .beside :deep(.unit) {
    display: none;
  }
  /* Le nom du test tient en entier : son jour se lit au survol et dans le volet. */
  .beside .tests {
    padding-inline: 0.5rem 0.3rem;
  }
  .beside .test-day {
    display: none;
  }
  /* Le signe est en bas : seule la dernière ligne lui laisse sa place. */
  .beside .tests:has(.badge) .test:last-of-type {
    max-width: calc(100% - 1.4rem);
  }
}
</style>
