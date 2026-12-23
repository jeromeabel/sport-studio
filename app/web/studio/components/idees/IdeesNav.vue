<script setup lang="ts">
import { computed } from "vue";
import { RouterLink, useRoute } from "vue-router";
import { useIdeas } from "../../idea-actions";
import { groupIdeas } from "../../ideas";
import { KIND_LABELS, shortDate } from "../../propositions";
import { useStudioToday } from "../../useStudioToday";

/** Colonne de gauche des idées du coach : toutes celles qui attendent une réponse. */
const ideas = useIdeas();
const route = useRoute();
const today = useStudioToday();
const groups = computed(() => groupIdeas(ideas.open, today.value));
const line = (p: (typeof ideas.open)[number]["proposition"]): string =>
  p ? `${shortDate(p.date)} · ${KIND_LABELS[p.kind]}` : "À corriger";
/** L'idée ouverte reste visible même rangée avec les anciennes. */
const oldOpen = computed(() => groups.value.old.some((n) => n.slug === route.params.slug));
const oldDirty = computed(() => groups.value.old.some((n) => ideas.isDirty(n.slug)));
</script>

<template>
  <nav
    aria-label="Idées du coach"
    class="min-h-0 flex-1 overflow-y-auto px-3 pt-13 pb-4 [scrollbar-gutter:stable]"
  >
    <template v-if="ideas.open.length > 0">
      <component
        :is="g.old ? 'details' : 'div'"
        v-for="g in [
          { old: false, list: groups.recent },
          { old: true, list: groups.old },
        ].filter((g) => g.list.length > 0)"
        :key="String(g.old)"
        :open="g.old ? oldOpen : undefined"
        :class="g.old && 'mt-3'"
        :data-testid="g.old ? 'old-ideas' : undefined"
      >
        <summary
          v-if="g.old"
          class="hover-tint min-h-9 cursor-pointer rounded-lg px-1 py-1.5 text-sm font-semibold text-muted-foreground"
        >
          Anciennes ({{ g.list.length }})<span v-if="oldDirty" title="Modifiée, pas gardée">
            •</span
          >
        </summary>
        <ul class="flex flex-col gap-1">
          <li v-for="n in g.list" :key="n.slug">
            <RouterLink
              :to="{ name: 'studio-proposition', params: { slug: n.slug } }"
              class="hover-tint flex min-h-14 items-center gap-2 rounded-xl border border-transparent px-3 py-1.5 aria-[current=page]:border-accent aria-[current=page]:bg-surface-2"
              :aria-current="route.params.slug === n.slug ? 'page' : undefined"
              data-testid="idea-row"
            >
              <span class="min-w-0 flex-1">
                <span class="line-clamp-2 text-[15px] leading-tight font-semibold">{{
                  n.proposition?.summary ?? "Idée illisible"
                }}</span>
                <span
                  class="block truncate text-sm text-muted-foreground"
                  :class="!n.proposition && 'text-destructive'"
                  >{{ line(n.proposition) }}</span
                >
              </span>
              <span class="grid size-3 shrink-0 place-items-center">
                <span
                  v-if="ideas.isDirty(n.slug)"
                  class="size-2.5 rounded-full bg-accent"
                  title="Modifiée, pas gardée"
                  data-testid="dirty-dot"
                  ><span class="sr-only">modifiée, pas gardée</span></span
                >
              </span>
            </RouterLink>
          </li>
        </ul>
      </component>
    </template>
    <p v-else class="px-1 text-sm text-muted-foreground">Aucune idée en attente.</p>
    <p class="mt-5 border-t border-border px-1 pt-3 text-sm">
      <RouterLink
        to="/studio/seances"
        class="inline-flex min-h-9 items-center font-semibold underline underline-offset-4"
        >Revenir aux séances</RouterLink
      >
    </p>
  </nav>
</template>
