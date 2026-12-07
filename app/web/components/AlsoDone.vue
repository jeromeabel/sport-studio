<script setup lang="ts">
import { computed } from "vue";
import { useRouter } from "vue-router";
import { dayDone } from "../../domain/calendar";
import { ChevronRight } from "@lucide/vue";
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
    }));
});
</script>

<template>
  <div v-if="lines.length" data-testid="also" class="flex flex-col gap-2">
    <h2 class="text-base font-semibold text-muted-foreground">Aussi ce jour-là</h2>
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
          <span class="line-clamp-2 block text-lg font-semibold">{{ l.title }}</span>
          <span class="line-clamp-2 block text-sm">{{ l.sub }}</span>
        </span>
        <ChevronRight class="size-5 shrink-0" aria-hidden="true" />
      </button>
      <div v-else class="min-w-0 flex-1">
        <p class="line-clamp-2 text-lg font-semibold">{{ l.title }}</p>
        <p class="line-clamp-2 text-sm">{{ l.sub }}</p>
      </div>
    </div>
  </div>
</template>
