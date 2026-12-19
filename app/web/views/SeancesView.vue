<script setup lang="ts">
import ExoThumb from "@/components/ExoThumb.vue";
import SeanceTile from "@/components/SeanceTile.vue";
import ViewHeader from "@/components/ViewHeader.vue";
import { ChevronRight } from "@lucide/vue";
import { computed, ref } from "vue";
import {
  exoGroups,
  gridSeances,
  hubFilters,
  hubSeances,
  seanceCardSub,
  type HubFilter,
} from "../../domain/hub";
import { OTHER_GROUP_LABEL, SEANCE_TYPE_LABEL, iconOfSeance } from "../lib/seance-icons";
import { seanceCover } from "../lib/covers";
import { useFavorites } from "../composables/useFavorites";
import { useAppStore } from "../stores/app";

/** Page « Séances » (lots 14b, 17a) : les séances en grille illustrée, puis le catalogue. */
const store = useAppStore();
const { favorites } = useFavorites();
const filter = ref<HubFilter>("toutes");
const seances = computed(() => gridSeances(store.bundle?.seances ?? []));

const filterLabel = (f: HubFilter): string =>
  f === "toutes" ? "Toutes" : f === "autres" ? OTHER_GROUP_LABEL : SEANCE_TYPE_LABEL[f];

const filters = computed(() => hubFilters(seances.value));
const tiles = computed(() =>
  hubSeances(seances.value, { filter: filter.value, favorites: favorites.value }).map((s) => ({
    slug: s.slug,
    title: s.title,
    sub: seanceCardSub({
      minutes: s.minutes,
      steps: s.phases.flatMap((p) => p.steps).filter((st) => st.status !== "paused").length,
    }),
    cover: seanceCover(s),
    icon: iconOfSeance(s),
    favorite: favorites.value.includes(s.slug),
  })),
);
const groups = computed(() => exoGroups(store.bundle?.exos ?? []));
</script>

<template>
  <section class="mx-auto flex max-w-xl flex-col gap-6 p-4">
    <ViewHeader title="Séances" root />

    <section v-if="seances.length" data-testid="hub-seances" class="flex flex-col gap-3">
      <div
        v-if="filters.length"
        role="group"
        aria-label="Type de séance"
        class="-mx-4 -my-1 flex gap-2 overflow-x-auto px-4 [scrollbar-width:none]"
      >
        <!-- Cible de 48 px, puce de 36. Une seule ligne, jusqu'aux bords : une puce coupée dit qu'elle glisse. -->
        <button
          v-for="f in filters"
          :key="f"
          type="button"
          :data-testid="`chip-${f}`"
          :aria-pressed="filter === f"
          class="group/chip flex min-h-12 shrink-0 items-center border-0 bg-transparent p-0"
          @click="filter = f"
        >
          <span
            class="flex h-9 items-center rounded-full border border-border-strong px-3.5 group-aria-pressed/chip:border-foreground group-aria-pressed/chip:bg-foreground group-aria-pressed/chip:font-semibold group-aria-pressed/chip:text-background"
            >{{ filterLabel(f) }}</span
          >
        </button>
      </div>
      <ul class="grid grid-cols-2 gap-3">
        <li v-for="t in tiles" :key="t.slug">
          <SeanceTile v-bind="t" />
        </li>
      </ul>
    </section>

    <section v-if="groups.length" data-testid="hub-exos" class="flex flex-col gap-3">
      <h2 class="text-lg font-bold">Catalogue</h2>
      <details
        v-for="g in groups"
        :key="g.type"
        data-testid="exo-group"
        class="group rounded-2xl bg-surface"
      >
        <summary
          class="hover-tint flex min-h-12 cursor-pointer list-none items-center gap-3 rounded-2xl px-4 py-3 [&::-webkit-details-marker]:hidden"
        >
          <span class="flex-1 text-lg font-semibold">{{ SEANCE_TYPE_LABEL[g.type] }}</span>
          <span class="text-sm text-muted-foreground">{{ g.exos.length }}</span>
          <ChevronRight
            class="size-5 shrink-0 transition-transform group-open:rotate-90"
            aria-hidden="true"
          />
        </summary>
        <ul class="flex flex-col px-2 pb-2">
          <li v-for="e in g.exos" :key="e.slug">
            <RouterLink
              :to="{ name: 'exercice', params: { slug: e.slug } }"
              data-testid="exo-link"
              class="hover-tint flex min-h-14 items-center gap-3 rounded-xl px-2 py-1"
            >
              <ExoThumb small :image="e.postures[0]?.image" :type="e.type" />
              <span class="min-w-0 flex-1">{{ e.name }}</span>
            </RouterLink>
          </li>
        </ul>
      </details>
    </section>
  </section>
</template>
