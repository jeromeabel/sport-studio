<script setup lang="ts">
import { RouterLink, useRoute } from "vue-router";
import { useIdeas } from "../../idea-actions";
import { isOld } from "../../ideas";
import { KIND_LABELS, shortDate } from "../../propositions";
import { useStudioToday } from "../../useStudioToday";

/** Colonne de gauche des idées du coach : toutes celles qui attendent une réponse. */
const ideas = useIdeas();
const route = useRoute();
const today = useStudioToday();
const line = (p: (typeof ideas.open)[number]["proposition"]): string =>
  p
    ? [shortDate(p.date), KIND_LABELS[p.kind], isOld(p, today.value) ? "ancienne" : ""]
        .filter(Boolean)
        .join(" · ")
    : "Illisible";
</script>

<template>
  <nav
    aria-label="Idées du coach"
    class="min-h-0 flex-1 overflow-y-auto px-3 pt-13 pb-4 [scrollbar-gutter:stable]"
  >
    <ul v-if="ideas.open.length > 0" class="flex flex-col gap-1">
      <li v-for="n in ideas.open" :key="n.slug">
        <RouterLink
          :to="{ name: 'studio-proposition', params: { slug: n.slug } }"
          class="hover-tint flex min-h-14 items-center gap-2 rounded-xl border border-transparent px-3 py-1.5 aria-[current=page]:border-accent aria-[current=page]:bg-surface-2"
          :aria-current="route.params.slug === n.slug ? 'page' : undefined"
          data-testid="idea-row"
        >
          <span class="min-w-0 flex-1">
            <span class="line-clamp-2 text-[15px] leading-tight font-semibold">{{
              n.proposition?.summary ?? n.slug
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
