<script setup lang="ts">
import { computed, toRaw } from "vue";
import { RouterLink } from "vue-router";
import { Plus } from "@lucide/vue";
import { useDesk } from "../desk";
import { useIdeas } from "../idea-actions";
import { navGroups } from "../nav";
import { useSeanceDrafts } from "../seance-drafts";
import { useStudioStore } from "../store";
import { useStudioToday } from "../useStudioToday";

/** Colonne de gauche des séances : celles de la semaine, puis les autres. */
const store = useStudioStore();
const drafts = useSeanceDrafts();
const desk = useDesk();
const today = useStudioToday();

const groups = computed(() => {
  if (!store.state) return [];
  const g = navGroups(toRaw(store.state), drafts.entries, drafts.dirty, today.value);
  return [
    { id: "week", title: "Cette semaine", rows: g.week },
    { id: "others", title: "Autres séances", rows: g.others },
  ].filter((x) => x.rows.length > 0);
});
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
    </div>
    <nav
      aria-label="Séances"
      class="@container min-h-0 flex-1 overflow-y-auto px-3 pb-4 [scrollbar-gutter:stable]"
    >
      <section v-for="g in groups" :key="g.id" :data-group="g.id" class="mt-4 first:mt-1">
        <h2 class="px-1 text-sm text-muted-foreground">{{ g.title }}</h2>
        <ul>
          <li v-for="r in g.rows" :key="r.slug" class="mt-1.5">
            <RouterLink
              :to="{ name: 'studio-seance', params: { slug: r.slug } }"
              class="hover-tint flex h-17 items-center gap-2.5 rounded-xl border border-transparent px-2 aria-[current=page]:border-accent aria-[current=page]:bg-surface-2"
              :data-seance="r.slug"
              :title="r.unreadable ? r.line : undefined"
            >
              <span
                class="grid h-13 w-19 shrink-0 grid-cols-3 gap-px overflow-hidden rounded-lg bg-plate-paper p-0.5 @max-[230px]:w-11 @max-[230px]:grid-cols-1 @max-[230px]:[&>img+img]:hidden"
                aria-hidden="true"
              >
                <img
                  v-for="src in r.images"
                  :key="src"
                  :src="src"
                  alt=""
                  loading="lazy"
                  class="h-full min-w-0 object-contain"
                />
              </span>
              <span class="min-w-0 flex-1">
                <span
                  class="line-clamp-2 text-[15px] leading-tight font-semibold hyphens-auto break-words"
                  >{{ r.title }}</span
                >
                <span
                  class="block truncate text-sm text-muted-foreground"
                  :class="r.unreadable && 'text-destructive'"
                  >{{ r.unreadable ? `Illisible : ${r.line}` : r.line }}</span
                >
              </span>
              <span class="grid size-3 shrink-0 place-items-center">
                <span
                  v-if="r.dirty"
                  class="size-2.5 rounded-full bg-accent"
                  title="Pas enregistré"
                  data-testid="dirty-dot"
                  ><span class="sr-only">pas enregistré</span></span
                >
              </span>
            </RouterLink>
          </li>
        </ul>
      </section>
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
