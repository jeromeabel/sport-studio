<script setup lang="ts">
import { ChevronDown, MessageSquare, Plus } from "@lucide/vue";
import { computed, nextTick, onMounted, ref } from "vue";
import { useRoute } from "vue-router";
import CoachBadge from "@/components/CoachBadge.vue";
import CoachReponse from "@/components/CoachReponse.vue";
import FilterChip from "@/components/FilterChip.vue";
import NoteSheet from "@/components/NoteSheet.vue";
import ViewHeader from "@/components/ViewHeader.vue";
import { dayNoteEntry, dayNoteOf } from "../../domain/gestures";
import { headDate } from "../../domain/home";
import { allNotes, DAY_NOTE_SUBJECT, noteDays, notePreview } from "../../domain/notes";
import { answeredNotes, reponseTo } from "../../domain/reponses";
import type { JournalEntry } from "../../domain/journal";
import { type NoteSaved, useSpots } from "../composables/useSpots";
import { useReponses } from "../composables/useReponses";
import { useAppStore } from "../stores/app";

/**
 * Notes (lots 17a, 20) : une carte par jour, repliée sauf la plus récente, ou celle du jour
 * demandé (`?jour=`, depuis la page d'un jour).
 */
const store = useAppStore();
const route = useRoute();

const rows = computed(() => allNotes(store.bundle, store.journal));
const { reponses, markAllSeen } = useReponses();
const answered = computed(() => answeredNotes(rows.value, reponses.value));

const filter = ref<"toutes" | "coach">("toutes");
// Plus aucune réponse (note effacée) : le filtre disparaît, la liste entière revient.
const coachOnly = computed(() => filter.value === "coach" && answered.value.length > 0);
const days = computed(() =>
  noteDays(coachOnly.value ? answered.value : rows.value).map((d) => ({
    date: d.date,
    notes: d.rows.map((row) => ({ row, answer: reponseTo(row, reponses.value) })),
  })),
);

const asked = computed(() => days.value.find((d) => d.date === route.query.jour)?.date);
/** Ce qui a été ouvert ou replié à la main ; le reste suit la règle. */
const toggled = ref<Record<string, boolean>>({});
const isOpen = (date: string): boolean =>
  toggled.value[date] ?? date === (asked.value ?? days.value[0]?.date);
function toggle(date: string): void {
  toggled.value = { ...toggled.value, [date]: !isOpen(date) };
}

onMounted(async () => {
  // Afficher la page, c'est lire les réponses.
  markAllSeen();
  if (!asked.value) return;
  await nextTick();
  document.getElementById(`jour-${asked.value}`)?.scrollIntoView?.({ block: "center" });
});

const todayNote = computed(() => dayNoteOf(store.journal, store.today)?.text ?? "");
const sheet = ref(false);

const { spots, spotEntries } = useSpots(() => store.today);

function saveToday(n: NoteSaved): void {
  const entries: JournalEntry[] = spotEntries(n.spots);
  if (n.note !== todayNote.value)
    entries.push(dayNoteEntry({ date: store.today, text: n.note, now: new Date().toISOString() }));
  if (entries.length > 0) void store.saveEntries(entries);
}

/** Aujourd'hui vit à l'accueil ; tout autre jour, sur sa page. */
const dayRoute = (date: string) =>
  date === store.today ? { name: "home" } : { name: "day", params: { date } };
</script>

<template>
  <section class="mx-auto flex min-h-dvh max-w-xl flex-col gap-4 p-4 pb-8">
    <ViewHeader title="Notes">
      <template #actions>
        <button
          type="button"
          data-testid="note-today"
          aria-label="Noter pour aujourd'hui"
          class="hover-tint flex size-12 shrink-0 items-center justify-center rounded-full border border-border-strong"
          @click="sheet = true"
        >
          <Plus class="size-6" aria-hidden="true" />
        </button>
      </template>
    </ViewHeader>

    <div v-if="answered.length" role="group" aria-label="Notes à montrer" class="-my-1 flex gap-2">
      <FilterChip
        data-testid="filter-toutes"
        :pressed="filter === 'toutes'"
        @click="filter = 'toutes'"
        >Toutes</FilterChip
      >
      <FilterChip
        data-testid="filter-coach"
        :pressed="filter === 'coach'"
        @click="filter = 'coach'"
      >
        <MessageSquare class="size-4" aria-hidden="true" />
        Réponses du coach
      </FilterChip>
    </div>

    <p v-if="!rows.length" data-testid="notes-empty" class="text-muted-foreground">
      Aucune note pour l'instant.
    </p>
    <ul v-else class="flex flex-col gap-2.5">
      <li
        v-for="d in days"
        :id="`jour-${d.date}`"
        :key="d.date"
        data-testid="note-day"
        class="rounded-2xl bg-surface"
      >
        <h2>
          <button
            type="button"
            data-testid="note-day-toggle"
            :aria-expanded="isOpen(d.date)"
            class="hover-tint flex min-h-14 w-full cursor-pointer items-center gap-3 rounded-2xl px-4 py-3 text-left"
            @click="toggle(d.date)"
          >
            <span class="flex min-w-0 flex-1 flex-col">
              <span class="font-semibold">{{ headDate(d.date) }}</span>
              <span
                v-if="!isOpen(d.date)"
                data-testid="note-preview"
                class="flex gap-1 text-sm text-muted-foreground"
              >
                <span class="truncate">{{ notePreview(d.notes[0]!.row) }}</span>
                <span v-if="d.notes.length > 1" class="shrink-0">+ {{ d.notes.length - 1 }}</span>
              </span>
            </span>
            <template v-if="!isOpen(d.date) && d.notes.some((n) => n.answer)">
              <CoachBadge small />
              <span class="sr-only">Le coach a répondu</span>
            </template>
            <ChevronDown
              class="size-5 shrink-0 transition-transform"
              :class="{ 'rotate-180': isOpen(d.date) }"
              aria-hidden="true"
            />
          </button>
        </h2>
        <div v-if="isOpen(d.date)" class="flex flex-col gap-4 px-4 pb-1">
          <div
            v-for="(n, i) in d.notes"
            :key="`${n.row.entryId}-${n.row.step ?? ''}-${i}`"
            data-testid="note-row"
            class="flex flex-col gap-3"
          >
            <div>
              <p v-if="n.row.subject !== DAY_NOTE_SUBJECT" class="text-sm text-muted-foreground">
                {{ n.row.subject }}
              </p>
              <p class="text-base whitespace-pre-line">{{ n.row.text }}</p>
            </div>
            <CoachReponse v-if="n.answer" :text="n.answer.reponse.text" :stale="n.answer.stale" />
          </div>
          <RouterLink
            :to="dayRoute(d.date)"
            data-testid="note-open-day"
            class="hover-tint -mx-2 -mt-2 flex min-h-12 items-center self-start rounded-xl px-2 text-sm text-muted-foreground underline underline-offset-4"
            >Voir ce jour</RouterLink
          >
        </div>
      </li>
    </ul>
    <NoteSheet v-model:open="sheet" :note="todayNote" :spots="spots" hide-pain @save="saveToday" />
  </section>
</template>
