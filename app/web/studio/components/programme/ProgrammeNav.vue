<script setup lang="ts">
import { computed, toRaw } from "vue";
import { RouterLink } from "vue-router";
import { Plus } from "@lucide/vue";
import { useProgrammeDrafts } from "../../programme-drafts";
import { programmeGroups } from "../../programme-view";
import { useStudioStore } from "../../store";
import { useStudioToday } from "../../useStudioToday";

/** Colonne de gauche des programmes : en cours, à venir, passés. */
const store = useStudioStore();
const drafts = useProgrammeDrafts();
const today = useStudioToday();
const groups = computed(() =>
  store.state ? programmeGroups(toRaw(store.state), drafts.entries, drafts.dirty, today.value) : [],
);
</script>

<template>
  <div class="flex h-full min-h-0 flex-col">
    <div class="shrink-0 py-2 pr-4 pl-12">
      <button
        type="button"
        class="hover-tint flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-dashed border-border-strong text-sm font-semibold"
        data-testid="new-programme"
        @click="drafts.creating = { from: null }"
      >
        <Plus class="size-4 shrink-0" aria-hidden="true" /> Nouveau programme
      </button>
    </div>
    <nav
      aria-label="Programmes"
      class="min-h-0 flex-1 overflow-y-auto px-3 pb-4 [scrollbar-gutter:stable]"
    >
      <section v-for="g in groups" :key="g.id" :data-group="g.id" class="mt-4 first:mt-1">
        <h2 class="px-1 text-sm text-muted-foreground">{{ g.title }}</h2>
        <ul>
          <li v-for="r in g.rows" :key="r.slug" class="mt-1.5">
            <RouterLink
              :to="{ name: 'studio-programme', params: { slug: r.slug } }"
              class="hover-tint flex h-17 items-center gap-2.5 rounded-xl border border-transparent px-3 aria-[current=page]:border-accent aria-[current=page]:bg-surface-2"
              :data-programme="r.slug"
              :title="r.unreadable ? r.line : undefined"
            >
              <span class="min-w-0 flex-1">
                <span class="line-clamp-2 text-[15px] leading-tight font-semibold">{{
                  r.name
                }}</span>
                <span
                  class="block truncate text-sm"
                  :class="r.unreadable ? 'text-destructive' : 'text-muted-foreground'"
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
    </nav>
  </div>
</template>
