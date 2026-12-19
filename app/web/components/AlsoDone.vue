<script setup lang="ts">
import { computed, ref } from "vue";
import { useRouter } from "vue-router";
import { dayDone } from "../../domain/calendar";
import DoneToggle from "@/components/DoneToggle.vue";
import type { ActivityEntry, SeanceEntry } from "../../domain/journal";
import { activityIcon, seanceIcon } from "../lib/seance-icons";
import { useAppStore } from "../stores/app";

/** « Aussi ce jour-là » : séances (hors `quick`) et activités du jour, sauf `shownIds`. */
const props = defineProps<{ date: string; shownIds: string[] }>();

const store = useAppStore();
const router = useRouter();

const lines = computed(() => {
  const b = store.bundle;
  if (!b) return [];
  return dayDone({ date: props.date, entries: store.journal, bundle: b })
    .filter((l) => !props.shownIds.includes(l.id))
    .map((l) => ({
      ...l,
      icon:
        l.subject.kind === "seance" ? seanceIcon(l.subject.type) : activityIcon(l.subject.activity),
      // Déclarée ou activité : « Fait » se défait ; une séance faite au lecteur, non.
      undo: store.journal.find(
        (e): e is SeanceEntry | ActivityEntry =>
          e.id === l.id &&
          (e.kind === "activity" || (e.kind === "seance" && e.status === "declared")),
      ),
    }));
});

const busy = ref(false);
async function undo(e: SeanceEntry | ActivityEntry): Promise<void> {
  if (busy.value) return;
  busy.value = true;
  try {
    await store.undoDone(e);
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <div v-if="lines.length" data-testid="also" class="flex flex-col gap-2">
    <h2 class="section-label">Aussi ce jour-là</h2>
    <!-- Fait : carte inversée, comme les mini-cartes faites. -->
    <div
      v-for="l in lines"
      :key="l.id"
      class="flex items-center gap-2 rounded-2xl bg-foreground p-3 text-background"
    >
      <component :is="l.icon" class="size-6 shrink-0" aria-hidden="true" />
      <button
        v-if="l.detail"
        type="button"
        class="flex min-h-12 min-w-0 flex-1 items-center gap-1 border-0 bg-transparent p-0 text-left"
        @click="router.push({ name: 'entry', params: { date, id: l.id } })"
      >
        <span class="min-w-0 flex-1">
          <span class="line-clamp-2 text-lg font-semibold">{{ l.title }}</span>
          <span class="line-clamp-2 text-sm">{{ l.sub }}</span>
        </span>
      </button>
      <div v-else class="min-w-0 flex-1">
        <p class="line-clamp-2 text-lg font-semibold">{{ l.title }}</p>
        <p class="line-clamp-2 text-sm">{{ l.sub }}</p>
      </div>
      <DoneToggle v-if="l.undo" done inverted :name="l.title" @toggle="undo(l.undo)" />
    </div>
  </div>
</template>
