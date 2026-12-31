<script setup lang="ts">
import BodySheet from "@/components/BodySheet.vue";
import ExoThumb from "@/components/ExoThumb.vue";
import FilterChip from "@/components/FilterChip.vue";
import OrderMenu from "@/components/OrderMenu.vue";
import SeanceTile from "@/components/SeanceTile.vue";
import ViewHeader from "@/components/ViewHeader.vue";
import { ChevronDown, ListFilter } from "@lucide/vue";
import { computed, ref, toRefs } from "vue";
import { shortDate } from "../../domain/home";
import {
  BODY_ZONES,
  bodyFilter,
  exoGroups,
  gridSeances,
  hubFilters,
  hubSeances,
  lastDone,
  seanceCardSub,
  sortSeances,
  type HubFilter,
} from "../../domain/hub";
import { programmeSeances, splitSeances } from "../../domain/hub-split";
import { OTHER_GROUP_LABEL, SEANCE_TYPE_LABEL, iconOfSeance } from "../lib/seance-icons";
import { seanceCover } from "../lib/covers";
import { useFavorites } from "../composables/useFavorites";
import { useSeanceOrder } from "../composables/useSeanceOrder";
import { useSeancesPlace } from "../composables/useSeancesPlace";
import { useAppStore } from "../stores/app";

/** Page « Séances » (lots 14b, 17a) : les séances en grille illustrée, puis le catalogue. */
const store = useAppStore();
const { favorites } = useFavorites();
const order = useSeanceOrder();
const { place, isOpen, onToggle } = useSeancesPlace();
const { filter, zone } = toRefs(place);
const seances = computed(() => gridSeances(store.bundle?.seances ?? []));

const filterLabel = (f: HubFilter): string =>
  f === "toutes" ? "Toutes" : f === "autres" ? OTHER_GROUP_LABEL : SEANCE_TYPE_LABEL[f];

const filters = computed(() => hubFilters(seances.value));
const last = computed(() => lastDone(store.journal));
const sorted = computed(() => sortSeances(seances.value, order.value, last.value));
/** Triées par date, la date remplace la durée : elle dit pourquoi la carte est là. */
const doneOn = (slug: string): string | undefined =>
  order.value === "recentes" ? last.value.get(slug) : undefined;
const tileOf = (s: (typeof seances.value)[number]) => ({
  slug: s.slug,
  title: s.title,
  sub: doneOn(s.slug)
    ? shortDate(doneOn(s.slug)!)
    : seanceCardSub({
        minutes: s.minutes,
        steps: s.phases.flatMap((p) => p.steps).filter((st) => st.status !== "paused").length,
      }),
  cover: seanceCover(s),
  icon: iconOfSeance(s),
  favorite: favorites.value.includes(s.slug),
});
const programme = computed(() => programmeSeances(store.bundle));
/** Une favorite n'est jamais repliée ; triées par date, une séance déjà faite non plus. */
const split = computed(() => {
  const { shown, others } = splitSeances(
    hubSeances(sorted.value, { filter: filter.value, favorites: favorites.value }),
    {
      programme: programme.value,
      keep: new Set([...favorites.value, ...(order.value === "recentes" ? last.value.keys() : [])]),
    },
  );
  return { shown: shown.map(tileOf), others: others.map(tileOf) };
});

const exos = computed(() => store.bundle?.exos ?? []);
const zoneSheet = ref(false);
const zoneLabel = computed(() => BODY_ZONES.find((z) => z.id === zone.value)?.label);
/** Sans muscle au bundle, le filtre viderait le catalogue : pas de bouton. */
const canFilter = computed(() => exos.value.some((e) => e.muscles));
const groups = computed(() => exoGroups(bodyFilter(exos.value, zone.value)));
</script>

<template>
  <section class="mx-auto flex max-w-xl flex-col gap-6 p-4">
    <ViewHeader title="Séances" root>
      <template v-if="seances.length > 1" #actions><OrderMenu v-model="order" /></template>
    </ViewHeader>

    <section v-if="seances.length" data-testid="hub-seances" class="flex flex-col gap-3">
      <div
        v-if="filters.length"
        role="group"
        aria-label="Type de séance"
        class="-mx-4 -my-1 flex gap-2 overflow-x-auto px-4 [scrollbar-width:none]"
      >
        <!-- Une seule ligne, jusqu'aux bords : une puce coupée dit qu'elle glisse. -->
        <FilterChip
          v-for="f in filters"
          :key="f"
          :data-testid="`chip-${f}`"
          :pressed="filter === f"
          @click="filter = f"
          >{{ filterLabel(f) }}</FilterChip
        >
      </div>
      <ul class="grid grid-cols-2 gap-3">
        <li v-for="t in split.shown" :key="t.slug">
          <SeanceTile v-bind="t" />
        </li>
      </ul>
      <details
        v-if="split.others.length"
        data-testid="other-seances"
        :open="isOpen('autres-seances')"
        class="group rounded-2xl bg-surface"
        @toggle="onToggle('autres-seances', $event)"
      >
        <summary
          class="hover-tint flex min-h-12 cursor-pointer list-none items-center gap-3 rounded-2xl px-4 py-3 [&::-webkit-details-marker]:hidden"
        >
          <span class="flex-1 text-lg font-semibold"
            >Autres séances · {{ split.others.length }}</span
          >
          <ChevronDown
            class="size-5 shrink-0 transition-transform group-open:rotate-180"
            aria-hidden="true"
          />
        </summary>
        <ul class="grid grid-cols-2 gap-3 px-3 pt-1 pb-3">
          <li v-for="t in split.others" :key="t.slug">
            <SeanceTile v-bind="t" />
          </li>
        </ul>
      </details>
    </section>

    <section v-if="exos.length" data-testid="hub-exos" class="flex flex-col gap-3">
      <div class="flex min-h-12 items-center gap-3">
        <h2 class="text-lg font-bold">Catalogue</h2>
        <span data-testid="body-label" class="flex-1 text-muted-foreground">{{ zoneLabel }}</span>
        <button
          v-if="canFilter"
          type="button"
          data-testid="body-button"
          :aria-label="zoneLabel ? `Filtrer : ${zoneLabel}` : 'Filtrer'"
          class="flex size-12 shrink-0 items-center justify-center rounded-full border"
          :class="
            zone
              ? 'border-foreground bg-foreground text-background'
              : 'hover-tint border-border-strong'
          "
          @click="zoneSheet = true"
        >
          <ListFilter class="size-5" aria-hidden="true" />
        </button>
      </div>
      <p v-if="!groups.length" class="text-muted-foreground">Aucun exercice ici.</p>
      <details
        v-for="g in groups"
        :key="g.type"
        data-testid="exo-group"
        :open="isOpen(g.type)"
        class="group rounded-2xl bg-surface"
        @toggle="onToggle(g.type, $event)"
      >
        <summary
          class="hover-tint flex min-h-12 cursor-pointer list-none items-center gap-3 rounded-2xl px-4 py-3 [&::-webkit-details-marker]:hidden"
        >
          <span class="flex-1 text-lg font-semibold">{{ SEANCE_TYPE_LABEL[g.type] }}</span>
          <span class="text-sm text-muted-foreground">{{ g.exos.length }}</span>
          <ChevronDown
            class="size-5 shrink-0 transition-transform group-open:rotate-180"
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
    <BodySheet v-model:open="zoneSheet" v-model:zone="zone" />
  </section>
</template>
