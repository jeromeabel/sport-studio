<script setup lang="ts">
import { useEventListener } from "@vueuse/core";
import { ChevronLeft, ChevronRight } from "@lucide/vue";
import { computed, nextTick, onMounted, ref, shallowRef, toRaw } from "vue";
import { useRoute, useRouter } from "vue-router";
import { markRemoved } from "../../../domain/gestures";
import { dayMonth, fullDay } from "../../../domain/home";
import type { JournalEntry } from "../../../domain/journal";
import { SORTE_LABEL } from "../../../domain/plan-grid";
import {
  calendarContext,
  calendarDay,
  calendarWeek,
  doneEntry,
  moveToNextDay,
  studioMonth,
  type CalendarDay,
  type CalendarNote,
  type DayLine,
  type Dot,
  type MonthCell,
} from "../../../domain/studio-calendar";
import { itemKey } from "../../../domain/week";
import CoachBadge from "../../components/CoachBadge.vue";
import { getJournal, postJournal, type ApiResult } from "../api";
import InvalidNote from "../components/InvalidNote.vue";
import { listContext } from "../list-context";
import { LIVE_TOAST_MS, useSeanceDrafts } from "../seance-drafts";
import { useStudioStore } from "../store";
import { useStudioToday } from "../useStudioToday";

/** Ce qui a été fait et ce qui vient, jour par jour. Le plan se construit ailleurs. */
const store = useStudioStore();
const drafts = useSeanceDrafts();
const route = useRoute();
const router = useRouter();
const today = useStudioToday();

const WEEKDAYS = ["lun.", "mar.", "mer.", "jeu.", "ven.", "sam.", "dim."];
const DOT_TEXT: Record<Dot["state"], string> = {
  done: "fait",
  planned: "prévu",
  missed: "rien de noté",
};
const NOTES_MAX = 3;
const NOTE_LENGTH = 220;

// --- Journal, lu sur l'ordinateur ---
const entries = shallowRef<JournalEntry[] | null>(null);
const readError = ref<string | null>(null);
/** Une lecture partie avant une écriture ne doit pas l'effacer à son retour. */
let turn = 0;
async function read(): Promise<void> {
  const mine = ++turn;
  const res = await getJournal();
  if (mine !== turn) return;
  readError.value = res.ok ? null : res.error;
  if (res.ok) entries.value = res.data.entries;
}
onMounted(read);
useEventListener(window, "focus", () => void read());

const context = computed(() => {
  const list = listContext(store.state, today.value);
  if (!list || !store.state || !entries.value) return null;
  return calendarContext({
    studio: toRaw(store.state).studio,
    programme: list.programme,
    entries: entries.value,
    today: today.value,
  });
});
const invalid = computed(
  () => store.state?.invalid.filter((n) => n.path.startsWith("data/programmes/")) ?? [],
);

// --- Jour choisi et mois montré : dans l'adresse ---
const isDate = (text: unknown): text is string => {
  if (typeof text !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(text)) return false;
  const d = new Date(`${text}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(text);
};
const chosen = computed(() => (isDate(route.query.jour) ? route.query.jour : today.value));
const shownMonth = computed(() => {
  const m = route.query.mois;
  return isDate(`${String(m)}-01`) ? String(m) : chosen.value.slice(0, 7);
});
const go = (query: { mois: string; jour: string }) => router.replace({ query });
/** Un autre mois montre aussi ses jours : aujourd'hui s'il y est, sinon le premier. */
function goMonth(mois: string): void {
  held.value = null;
  allNotes.value = false;
  void go({ mois, jour: today.value.startsWith(mois) ? today.value : `${mois}-01` });
}
/** Place gardée par le jour qui vient de se refermer, quand la page ne peut pas défiler. */
const held = ref<{ date: string; height: number } | null>(null);
/** Le jour choisi au-dessus se referme : la rangée touchée reste sous le pointeur. */
async function choose(date: string, event?: Event): Promise<void> {
  const row = (event?.currentTarget as HTMLElement | undefined)?.closest("li");
  const top = row?.getBoundingClientRect().top;
  const before = chosen.value;
  held.value = null;
  allNotes.value = false;
  await go({ mois: shownMonth.value, jour: date });
  await nextTick();
  if (!row || top === undefined) return;
  const moved = row.getBoundingClientRect().top - top;
  if (moved) window.scrollBy(0, moved);
  const missing = top - row.getBoundingClientRect().top;
  const closed = row.parentElement?.querySelector(`:scope > [data-date="${before}"]`);
  if (missing > 0 && closed)
    held.value = { date: before, height: closed.getBoundingClientRect().height + missing };
}

const month = computed(() => context.value && studioMonth(context.value, shownMonth.value));
const week = computed(() => context.value && calendarWeek(context.value, chosen.value));
const weekDays = computed(() => new Set(week.value?.days.map((d) => d.date)));

const dotLabel = (d: Dot) => `${d.sorte ? SORTE_LABEL[d.sorte] : "Séance"} ${DOT_TEXT[d.state]}`;
const cellLabel = (c: MonthCell) => [fullDay(c.date), ...c.dots.map(dotLabel)].join(", ");
const color = (sorte: Dot["sorte"]) => ({
  color: sorte ? `var(--sorte-${sorte})` : "var(--muted-foreground)",
});
const weekdayName = (date: string) => fullDay(date).split(" ")[0];

// --- Notes du jour choisi ---
const allNotes = ref(false);
const cut = (n: CalendarNote) => n.text.length > NOTE_LENGTH;
const shownNotes = (d: CalendarDay) => (allNotes.value ? d.notes : d.notes.slice(0, NOTES_MAX));
const noteText = (n: CalendarNote) =>
  allNotes.value || !cut(n) ? n.text : `${n.text.slice(0, NOTE_LENGTH).trimEnd()}…`;
function moreNotes(d: CalendarDay): string | null {
  const hidden = d.notes.length - NOTES_MAX;
  const long = d.notes.filter(cut).length;
  if (hidden <= 0 && !long) return null;
  if (allNotes.value) return "Réduire";
  if (hidden > 1) return `Voir les ${hidden} autres notes`;
  if (hidden === 1) return "Voir l'autre note";
  return long > 1 ? "Voir les notes entières" : "Voir la note entière";
}

// --- Gestes ---
const busy = ref(false);
let queue: Promise<unknown> = Promise.resolve();
/** Une écriture après l'autre ; `false` si elle est refusée, le journal est alors relu. */
function write(entry: JournalEntry): Promise<boolean> {
  const run = queue.then(async () => {
    busy.value = true;
    turn++;
    const res: ApiResult<{ entries: JournalEntry[] }> = await postJournal(entry);
    busy.value = false;
    if (res.ok) {
      entries.value = res.data.entries;
      store.error = null;
      return true;
    }
    store.error = `Rien n'a été noté : ${res.error}`;
    await read();
    return false;
  });
  queue = run;
  return run;
}
const now = () => new Date().toISOString();

/** Le même élément tel qu'il est maintenant, une fois le journal écrit. */
const lineNow = (l: DayLine, date: string): DayLine | undefined =>
  context.value
    ? calendarDay(context.value, date).lines.find((x) => itemKey(x.item) === itemKey(l.item))
    : undefined;

/** `onLine` : la ligne offre déjà le geste inverse, le message n'a pas à le redire. */
async function gesture(
  entry: JournalEntry,
  back: JournalEntry,
  text: string,
  event: Event,
  onLine: () => boolean,
) {
  if (busy.value) return;
  busy.value = true;
  const row = (event.currentTarget as HTMLElement).closest<HTMLElement>("[data-line]");
  if (!(await write(entry))) return;
  const message = `${text}. Noté sur l'ordinateur, pas sur le téléphone.`;
  if (onLine()) drafts.notify(message, null, false, LIVE_TOAST_MS);
  else drafts.notifyUndo(message, "calendrier", () => void write(back), LIVE_TOAST_MS);
  // Le bouton touché a pu disparaître : le clavier reste sur la même ligne.
  await nextTick();
  if (document.activeElement === document.body) row?.querySelector("button")?.focus();
}
function toggle(l: DayLine, date: string, event: Event): void {
  if (l.undo) {
    const moved = l.status === "moved";
    const text = moved ? `${l.name} : remis` : `${l.name} : pas fait`;
    void gesture(markRemoved(l.undo, now()), l.undo, text, event, () => {
      const next = lineNow(l, date);
      return moved ? !!next?.move && "to" in next.move : !!next?.canDo;
    });
  } else {
    const entry = doneEntry(l, date, now());
    void gesture(
      entry,
      markRemoved(entry, now()),
      `${l.name} : fait`,
      event,
      () => !!lineNow(l, date)?.undo,
    );
  }
}
function postpone(l: DayLine, date: string, event: Event): void {
  const entry = context.value && moveToNextDay(context.value, l, date, now());
  if (!entry) return;
  const text = `${l.name} : décalé au ${dayMonth(entry.to!)}`;
  void gesture(entry, markRemoved(entry, now()), text, event, () => !!lineNow(l, date)?.undo);
}
/** Le premier bouton garde sa place : seul son mot change. */
const toggleLabel = (l: DayLine): string | null =>
  l.undo ? (l.status === "moved" ? "Remettre" : "Pas fait") : l.canDo ? "Je l'ai fait" : null;
</script>

<template>
  <div class="page">
    <div v-if="store.state && invalid.length" class="mb-6 flex flex-col gap-3">
      <InvalidNote v-for="n in invalid" :key="n.path" :note="n" :root="store.state.root" />
    </div>
    <div v-if="readError" role="alert" class="mb-6 flex flex-wrap items-center gap-4">
      <p><b>Le journal ne se lit pas</b> : {{ readError }}</p>
      <button type="button" class="action" @click="read">Réessayer</button>
    </div>
    <p v-if="!context && !readError" class="text-muted-foreground">Lecture du journal…</p>

    <div v-if="month && week" class="cols">
      <section aria-label="Mois">
        <div class="flex items-center justify-between gap-4">
          <h1 class="text-[2rem] leading-tight font-bold">{{ month.title }}</h1>
          <div class="flex gap-2">
            <button
              type="button"
              class="turn"
              aria-label="Mois d'avant"
              :disabled="!month.prev"
              @click="goMonth(month.prev!)"
            >
              <ChevronLeft class="size-5" aria-hidden="true" />
            </button>
            <button
              type="button"
              class="turn"
              aria-label="Mois d'après"
              :disabled="!month.next"
              @click="goMonth(month.next!)"
            >
              <ChevronRight class="size-5" aria-hidden="true" />
            </button>
          </div>
        </div>
        <div class="month mt-4">
          <span
            v-for="d in WEEKDAYS"
            :key="d"
            class="py-1.5 text-center text-sm text-muted-foreground"
            aria-hidden="true"
            >{{ d }}</span
          >
          <button
            v-for="c in month.cells"
            :key="c.date"
            type="button"
            class="cell"
            :class="{ outside: c.outside, inweek: weekDays.has(c.date) }"
            data-testid="month-cell"
            :data-date="c.date"
            :aria-label="cellLabel(c)"
            :aria-pressed="c.date === chosen"
            :aria-current="c.date === today ? 'date' : undefined"
            @click="choose(c.date)"
          >
            <span class="number">{{ Number(c.date.slice(8)) }}</span>
            <span class="dots">
              <i
                v-for="(d, i) in c.dots"
                :key="i"
                class="dot"
                :class="d.state"
                :style="d.state === 'missed' ? undefined : color(d.sorte)"
              />
            </span>
          </button>
        </div>
        <ul class="legend" aria-label="Légende">
          <li v-for="(label, s) in SORTE_LABEL" :key="s">
            <i class="dot done" :style="color(s)" />{{ label }}
          </li>
          <li><i class="dot done" />Fait</li>
          <li><i class="dot planned" />Prévu</li>
          <li><i class="dot missed" />Rien de noté</li>
        </ul>
      </section>

      <section aria-labelledby="calendar-week">
        <h2
          id="calendar-week"
          class="mx-4 mt-2.5 mb-6 text-[1.25rem] font-bold"
          data-testid="week-title"
        >
          {{ week.title
          }}<span v-if="week.week" class="font-normal text-muted-foreground">{{
            ` · semaine ${week.week} du plan`
          }}</span>
        </h2>
        <ul>
          <li
            v-for="d in week.days"
            :key="d.date"
            class="day"
            data-testid="week-day"
            :data-date="d.date"
            :data-chosen="d.date === chosen"
            :style="held?.date === d.date ? { minHeight: `${held.height}px` } : undefined"
          >
            <button
              type="button"
              class="self-start text-left"
              data-testid="choose-day"
              :aria-pressed="d.date === chosen"
              @click="choose(d.date, $event)"
            >
              <span class="block" :class="d.today ? 'font-bold' : 'font-medium'">{{
                weekdayName(d.date)
              }}</span>
              <span class="block text-sm text-muted-foreground">{{ dayMonth(d.date) }}</span>
            </button>
            <div class="min-w-0">
              <div v-for="(l, i) in d.lines" :key="i" class="line" data-line>
                <p class="min-w-0">
                  <b>{{ l.name }}</b>
                  <span v-if="l.detail" class="ml-2 text-muted-foreground">{{ l.detail }}</span>
                </p>
                <span class="status" :class="{ done: l.status === 'done' }">{{
                  l.statusText
                }}</span>
                <div v-if="d.date === chosen && (toggleLabel(l) || l.move)" class="acts">
                  <button
                    v-if="toggleLabel(l)"
                    type="button"
                    class="action"
                    :aria-disabled="busy"
                    @click="toggle(l, d.date, $event)"
                  >
                    {{ toggleLabel(l) }}
                  </button>
                  <button
                    v-if="l.move && 'to' in l.move"
                    type="button"
                    class="action"
                    :aria-disabled="busy"
                    @click="postpone(l, d.date, $event)"
                  >
                    Décaler au lendemain
                  </button>
                  <span v-else-if="l.move" class="text-sm text-muted-foreground">{{
                    l.move.why
                  }}</span>
                </div>
              </div>
              <p v-for="t in d.tests" :key="t" class="text-muted-foreground">{{ t }}</p>
              <p
                v-if="!d.lines.length && !d.tests.length && !d.notes.length"
                class="min-h-[1.9rem] text-muted-foreground"
              >
                Rien
              </p>
              <template v-if="d.notes.length">
                <button
                  v-if="d.date !== chosen"
                  type="button"
                  class="more"
                  @click="choose(d.date, $event)"
                >
                  {{ d.notes.length }} note{{ d.notes.length > 1 ? "s" : "" }}
                </button>
                <div v-else class="mt-3">
                  <ul>
                    <li v-for="n in shownNotes(d)" :key="n.key" class="note" data-testid="day-note">
                      <b v-if="n.about" class="block">{{ n.about }}</b>
                      <p class="whitespace-pre-line">« {{ noteText(n) }} »</p>
                      <div v-if="n.answer" class="answer">
                        <CoachBadge small />
                        <div class="min-w-0">
                          <span class="sr-only">Réponse du coach</span>
                          <p v-if="n.stale" class="text-sm text-muted-foreground">
                            Avant ta modification
                          </p>
                          <p class="whitespace-pre-line">{{ n.answer }}</p>
                        </div>
                      </div>
                    </li>
                  </ul>
                  <button
                    v-if="moreNotes(d)"
                    type="button"
                    class="more"
                    @click="allNotes = !allNotes"
                  >
                    {{ moreNotes(d) }}
                  </button>
                </div>
              </template>
            </div>
          </li>
        </ul>
      </section>
    </div>
  </div>
</template>

<style scoped>
.page {
  max-width: 112.5rem;
  margin-inline: auto;
  padding: 1.75rem 2.5rem 6rem;
}
.cols {
  display: grid;
  grid-template-columns: minmax(0, 36rem) minmax(0, 1fr);
  align-items: start;
  gap: 4rem;
}
@media (max-width: 60rem) {
  .cols {
    grid-template-columns: minmax(0, 1fr);
    gap: 2.5rem;
  }
}
.turn {
  display: grid;
  width: 3rem;
  height: 2.75rem;
  place-items: center;
  border: 1px solid var(--border-strong);
  border-radius: 2rem;
}
.turn:hover:not(:disabled) {
  background: var(--surface);
}
.turn:disabled {
  opacity: 0.3;
}
.month {
  display: grid;
  grid-template-columns: repeat(7, minmax(0, 1fr));
  gap: 0.35rem;
}
.cell {
  display: flex;
  height: 4.25rem;
  flex-direction: column;
  align-items: center;
  justify-content: space-between;
  border-radius: 0.75rem;
  padding: 0.4rem;
  font-weight: 600;
}
.cell:hover,
.cell.inweek {
  background: var(--surface);
}
.cell[aria-pressed="true"] {
  background: var(--surface-2);
  outline: 2px solid var(--primary);
}
.cell.outside {
  opacity: 0.35;
}
.cell[aria-current] .number {
  border-radius: 1rem;
  background: var(--foreground);
  padding-inline: 0.5rem;
  color: var(--background);
}
.dots {
  display: flex;
  min-height: 0.8rem;
  gap: 0.25rem;
}
.dot {
  display: inline-block;
  width: 0.8rem;
  height: 0.8rem;
  flex: none;
  border: 2px solid currentColor;
  border-radius: 50%;
}
.dot.done {
  background: currentColor;
}
.dot.missed {
  height: 0;
  align-self: center;
  border-width: 1px;
  border-radius: 0;
  color: var(--muted-foreground);
}
.legend {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem 1.5rem;
  margin-top: 1.25rem;
  color: var(--muted-foreground);
  font-size: 0.875rem;
}
.legend li {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}
.day {
  display: grid;
  grid-template-columns: 7rem minmax(0, 1fr);
  column-gap: 1.25rem;
  border-top: 1px solid var(--border);
  padding: 1.1rem 1rem;
}
.day[data-chosen="true"] {
  border-color: transparent;
  border-radius: 1rem;
  background: var(--surface);
}
.day[data-chosen="true"] + .day {
  border-color: transparent;
}
.line {
  display: grid;
  min-height: 1.9rem;
  /* L'état suit le nom, sans traverser la page. */
  grid-template-columns: minmax(0, max-content) minmax(max-content, 1fr);
  align-items: start;
  column-gap: 1.25rem;
}
.status {
  display: inline-flex;
  justify-self: start;
  min-height: 1.75rem;
  align-items: center;
  color: var(--muted-foreground);
  font-weight: 600;
}
.status.done {
  border-radius: 2rem;
  background: var(--foreground);
  padding-inline: 0.8rem;
  color: var(--background);
}
.acts {
  display: flex;
  grid-column: 1 / -1;
  /* Les boutons ne comptent pas dans la largeur des colonnes : le nom garde la sienne. */
  contain: inline-size;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.75rem 1.25rem;
  margin-top: 0.75rem;
}
.line:has(.acts):not(:last-child) {
  margin-bottom: 0.75rem;
}
.action {
  display: inline-flex;
  min-height: 2.5rem;
  align-items: center;
  border: 1px solid var(--border-strong);
  border-radius: 2rem;
  padding-inline: 1rem;
  font-size: 0.94rem;
  font-weight: 600;
}
.note {
  border-top: 1px dashed var(--border);
  padding-block: 0.6rem;
}
.answer {
  display: flex;
  align-items: flex-start;
  gap: 0.65rem;
  margin-top: 0.35rem;
}
.more {
  min-height: 2rem;
  color: var(--muted-foreground);
  font-size: 0.875rem;
  text-decoration: underline;
  text-underline-offset: 0.2em;
}
</style>
