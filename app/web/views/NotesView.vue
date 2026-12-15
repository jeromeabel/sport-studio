<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { useRouter } from "vue-router";
import { Button } from "@/components/ui/button";
import NoteSheet from "@/components/NoteSheet.vue";
import CoachReponse from "@/components/CoachReponse.vue";
import ViewHeader from "@/components/ViewHeader.vue";
import { dayNoteEntry, dayNoteOf } from "../../domain/gestures";
import { shortDate } from "../../domain/home";
import { allNotes } from "../../domain/notes";
import { reponseTo } from "../../domain/reponses";
import { useReponses } from "../composables/useReponses";
import { useAppStore } from "../stores/app";

/** Mes notes (lot 17a) : toutes les notes du journal, de la plus récente à la plus ancienne. */
const store = useAppStore();
const router = useRouter();

const rows = computed(() => allNotes(store.bundle, store.journal));
const { reponses, markAllSeen } = useReponses();
const answerOf = (r: (typeof rows.value)[number]) => reponseTo(r, reponses.value);
// Afficher la page, c'est lire les réponses.
onMounted(markAllSeen);
const todayNote = computed(() => dayNoteOf(store.journal, store.today)?.text ?? "");
const sheet = ref(false);

function saveToday(n: { note: string }): void {
  if (n.note === "" && todayNote.value === "") return;
  void store.saveEntries([
    dayNoteEntry({ date: store.today, text: n.note, now: new Date().toISOString() }),
  ]);
}

/** Aujourd'hui vit à l'accueil ; tout autre jour, sur sa page. */
function open(date: string): void {
  void router.push(date === store.today ? { name: "home" } : { name: "day", params: { date } });
}
</script>

<template>
  <section class="mx-auto flex min-h-dvh max-w-xl flex-col gap-6 p-4 pb-8">
    <ViewHeader title="Mes notes" />
    <Button
      type="button"
      variant="outline"
      size="xl"
      class="self-start"
      data-testid="note-today"
      @click="sheet = true"
      >Noter pour aujourd'hui</Button
    >
    <p v-if="!rows.length" data-testid="notes-empty" class="text-muted-foreground">
      Aucune note pour l'instant.
    </p>
    <ul v-else class="flex flex-col gap-2">
      <li
        v-for="(r, i) in rows"
        :key="`${r.entryId}-${r.step ?? ''}-${i}`"
        class="flex flex-col gap-2"
      >
        <button
          type="button"
          data-testid="note-row"
          class="hover-tint flex min-h-12 w-full cursor-pointer flex-col gap-1 rounded-2xl border border-border p-3 text-left"
          @click="open(r.date)"
        >
          <span class="section-label">{{ shortDate(r.date) }} · {{ r.subject }}</span>
          <span class="text-base whitespace-pre-line">{{ r.text }}</span>
        </button>
        <CoachReponse
          v-if="answerOf(r)"
          class="ml-3"
          :date="answerOf(r)!.reponse.date"
          :text="answerOf(r)!.reponse.text"
          :stale="answerOf(r)!.stale"
        />
      </li>
    </ul>
    <NoteSheet v-model:open="sheet" :note="todayNote" hide-pain @save="saveToday" />
  </section>
</template>
