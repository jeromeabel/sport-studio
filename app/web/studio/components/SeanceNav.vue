<script setup lang="ts">
import { computed, ref, toRaw } from "vue";
import { RouterLink } from "vue-router";
import { ChevronDown, Plus } from "@lucide/vue";
import { fold } from "../../../domain/exercise-filter";
import { useDesk } from "../desk";
import { useIdeas } from "../idea-actions";
import { navGroups, type NavGroups, type NavRow } from "../nav";
import { useSeanceDrafts } from "../seance-drafts";
import { useStudioStore } from "../store";
import { useFold } from "../useFold";
import { useStudioToday } from "../useStudioToday";
import SeanceNavRow from "./desk/SeanceNavRow.vue";

/** Colonne de gauche des séances : dans le programme, les autres, puis les anciennes, repliées. */
const store = useStudioStore();
const drafts = useSeanceDrafts();
const desk = useDesk();
const today = useStudioToday();

const query = ref("");
const searching = computed(() => fold(query.value) !== "");
const { open, onToggle } = useFold("studio-seances-anciennes");
const found = computed((): NavGroups => {
  if (!store.state) return { week: [], others: [], old: [] };
  const g = navGroups(toRaw(store.state), drafts.entries, drafts.dirty, today.value);
  const words = fold(query.value).split(/\s+/).filter(Boolean);
  const keep = (rows: NavRow[]) =>
    rows.filter((r) => words.every((w) => fold(r.title).includes(w)));
  return { week: keep(g.week), others: keep(g.others), old: keep(g.old) };
});
/** La séance ouverte reste visible, même rangée avec les anciennes. */
const current = computed(() => found.value.old.some((r) => r.slug === desk.slug));
const groups = computed(() =>
  [
    { id: "week", title: "Dans le programme", rows: found.value.week },
    { id: "others", title: "Autres", rows: found.value.others },
  ].filter((x) => x.rows.length > 0),
);
const nothing = computed(
  () => searching.value && groups.value.length === 0 && found.value.old.length === 0,
);
const ideas = computed(() => useIdeas().open.length);
</script>

<template>
  <div class="flex h-full min-h-0 flex-col">
    <div class="shrink-0 py-2 pr-4 pl-12">
      <button
        type="button"
        class="hover-tint flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-dashed border-border-strong text-sm font-semibold"
        data-testid="new-seance"
        @click="desk.creating = { from: null }"
      >
        <Plus class="size-4" aria-hidden="true" /> Nouvelle séance
      </button>
      <input
        v-model="query"
        type="search"
        aria-label="Chercher une séance"
        placeholder="Chercher une séance"
        class="mt-2 h-10 w-full rounded-xl border border-border-strong bg-background px-3"
        data-testid="nav-search"
      />
    </div>
    <nav
      aria-label="Séances"
      class="@container min-h-0 flex-1 overflow-y-auto px-3 pb-4 [scrollbar-gutter:stable]"
    >
      <section v-for="g in groups" :key="g.id" :data-group="g.id" class="mt-4 first:mt-1">
        <h2 class="px-1 text-sm text-muted-foreground">{{ g.title }}</h2>
        <ul>
          <li v-for="r in g.rows" :key="r.slug" class="mt-1"><SeanceNavRow :row="r" /></li>
        </ul>
      </section>
      <details
        v-if="found.old.length > 0"
        :open="open || searching || current"
        class="group mt-4"
        data-group="old"
        @toggle="!searching && !current && onToggle($event)"
      >
        <summary
          class="hover-tint flex min-h-9 cursor-pointer list-none items-center gap-2 rounded-lg px-1 text-sm text-muted-foreground [&::-webkit-details-marker]:hidden"
        >
          <span class="flex-1">Anciennes · {{ found.old.length }}</span>
          <span
            v-if="found.old.some((r) => r.dirty)"
            class="size-2.5 rounded-full bg-accent"
            title="Pas enregistré"
            ><span class="sr-only">pas enregistré</span></span
          >
          <ChevronDown
            class="size-4 transition-transform group-open:rotate-180"
            aria-hidden="true"
          />
        </summary>
        <ul>
          <li v-for="r in found.old" :key="r.slug" class="mt-1"><SeanceNavRow :row="r" /></li>
        </ul>
      </details>
      <p v-if="nothing" class="px-1 py-4 text-sm text-muted-foreground">Aucune séance trouvée.</p>
      <p v-if="ideas > 0" class="mt-5 border-t border-border px-1 pt-3 text-sm">
        Le coach a {{ ideas }} idée{{ ideas > 1 ? "s" : "" }} ·
        <RouterLink
          :to="{ name: 'studio-propositions' }"
          class="inline-flex min-h-9 items-center font-semibold underline underline-offset-4"
          >Regarder</RouterLink
        >
      </p>
    </nav>
  </div>
</template>
