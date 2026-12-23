<script setup lang="ts">
import { computed, ref, type Component } from "vue";
import { fold } from "../../../../domain/exercise-filter";
import { estimateMinutes } from "../../../../domain/minutes";
import { ACTIVITIES, type DayItem } from "../../../../domain/schema";
import { activityIcon, seanceIcon } from "../../../lib/seance-icons";
import { seanceImages } from "../../nav";
import { ACTIVITY_LABELS } from "../../programme";
import { useProgrammeDrafts } from "../../programme-drafts";
import { useStudioStore } from "../../store";

/** Colonne de droite : ce qu'on pose sur un jour. Tirer, ou toucher puis choisir le jour. */
const store = useStudioStore();
const drafts = useProgrammeDrafts();
const query = ref("");

type Row = {
  key: string;
  name: string;
  line: string;
  images: string[];
  icon: Component;
  item: DayItem;
};
const matches = (r: Row): boolean => fold(r.name).includes(fold(query.value));
const seances = computed<Row[]>(() => {
  if (!store.state) return [];
  const studio = drafts.studio!;
  return studio.seances
    .filter((s) => !s.depart)
    .sort((a, b) => a.title.localeCompare(b.title, "fr"))
    .map((s) => ({
      key: `seance:${s.slug}`,
      name: s.title,
      line: `${estimateMinutes(s)} min`,
      images: seanceImages(s.phases, studio),
      icon: seanceIcon(s.type),
      item: { seance: s.slug },
    }));
});
const activities: Row[] = ACTIVITIES.map((activity) => ({
  key: `activity:${activity}`,
  name: ACTIVITY_LABELS[activity],
  line: "",
  images: [],
  icon: activityIcon(activity),
  item: { activity, label: ACTIVITY_LABELS[activity] },
}));
const groups = computed(() =>
  [
    { id: "seances", title: "Séances", rows: seances.value.filter(matches) },
    { id: "activities", title: "Activités", rows: activities.filter(matches) },
  ].filter((g) => g.rows.length > 0),
);

const keyOf = (i: DayItem | null): string =>
  !i ? "" : "seance" in i ? `seance:${i.seance}` : `activity:${i.activity}`;
const heldKey = computed(() => keyOf(drafts.held));
const hold = (r: Row): void => {
  drafts.held = heldKey.value === r.key ? null : r.item;
};
function lift(r: Row, e: DragEvent): void {
  drafts.held = r.item;
  if (!e.dataTransfer) return;
  e.dataTransfer.effectAllowed = "copy";
  e.dataTransfer.setData("text/plain", r.name);
}
</script>

<template>
  <div
    class="flex h-full min-h-0 flex-col"
    data-testid="programme-shelf"
    @keydown.esc="drafts.held = null"
  >
    <div class="shrink-0 px-3.5 pb-2">
      <h2 class="flex h-12 items-center truncate pr-9 text-base font-bold">Séances et activités</h2>
      <input
        v-model="query"
        type="search"
        placeholder="Chercher"
        aria-label="Chercher une séance ou une activité"
        class="h-11 w-full rounded-xl border border-border-strong bg-background px-3"
        data-testid="shelf-search"
      />
      <p class="mt-2 h-10 text-sm leading-5 text-muted-foreground" aria-live="polite">
        {{
          !drafts.entry
            ? "Ouvre un programme pour y poser une séance."
            : heldKey
              ? "Choisis maintenant le jour, au centre."
              : "Tire sur un jour, ou touche puis choisis le jour."
        }}
      </p>
    </div>
    <div class="min-h-0 flex-1 overflow-y-auto px-3.5 pb-24 [scrollbar-gutter:stable]">
      <section v-for="g in groups" :key="g.id" class="mt-3 first:mt-0">
        <h3 class="px-1 text-sm text-muted-foreground">{{ g.title }}</h3>
        <ul>
          <li
            v-for="r in g.rows"
            :key="r.key"
            :draggable="drafts.entry !== null"
            class="mt-1.5"
            :data-row="r.key"
            @dragstart="lift(r, $event)"
            @dragend="drafts.held = null"
          >
            <button
              type="button"
              class="hover-tint flex h-17 w-full items-center gap-2.5 rounded-xl border border-border bg-surface px-2 text-left disabled:opacity-60 aria-pressed:border-accent aria-pressed:bg-surface-2"
              :aria-pressed="heldKey === r.key"
              :disabled="!drafts.entry"
              @click="hold(r)"
            >
              <span
                class="grid h-11 w-16 shrink-0 place-items-center overflow-hidden rounded-lg"
                :class="r.images.length > 0 && 'grid-cols-3 gap-px bg-plate-paper p-0.5'"
                aria-hidden="true"
              >
                <img
                  v-for="src in r.images"
                  :key="src"
                  :src="src"
                  alt=""
                  loading="lazy"
                  draggable="false"
                  class="h-full min-h-0 w-full min-w-0 object-contain"
                />
                <component :is="r.icon" v-if="r.images.length === 0" class="size-6" />
              </span>
              <span class="min-w-0 flex-1">
                <span class="line-clamp-2 text-[15px] leading-tight font-semibold">{{
                  r.name
                }}</span>
                <span v-if="r.line" class="block text-sm text-muted-foreground">{{ r.line }}</span>
              </span>
            </button>
          </li>
        </ul>
      </section>
      <p v-if="groups.length === 0" class="py-4 text-sm text-muted-foreground">Rien trouvé.</p>
    </div>
  </div>
</template>
