<script setup lang="ts">
import { computed } from "vue";
import { RouterLink, useRoute } from "vue-router";
import { Plus } from "@lucide/vue";
import { MOI_ITEMS, useMoi } from "../../moi";
import { repereGroups } from "../../repere";
import { useStudioStore } from "../../store";

/** Colonne de gauche de « Moi » ; la liste des tests s'ouvre sous « Tests ». */
const store = useStudioStore();
const moi = useMoi();
const route = useRoute();
const inTests = computed(() => route.path.startsWith("/studio/tests"));
const groups = computed(() => repereGroups(store.state?.studio.reperes ?? []));
const isActive = (to: string) => route.path === to || route.path.startsWith(`${to}/`);
const row =
  "hover-tint flex items-center gap-2 rounded-xl border border-transparent px-3 aria-[current=page]:border-accent aria-[current=page]:bg-surface-2";
</script>

<template>
  <nav
    aria-label="Moi"
    class="min-h-0 flex-1 overflow-y-auto px-3 pt-13 pb-4 [scrollbar-gutter:stable]"
  >
    <ul class="flex flex-col gap-1">
      <li v-for="i in MOI_ITEMS" :key="i.to">
        <RouterLink
          :to="i.to"
          :class="row"
          class="min-h-11 font-semibold"
          :aria-current="isActive(i.to) ? (route.path === i.to ? 'page' : 'true') : undefined"
          :data-moi="i.to"
        >
          <span class="min-w-0 flex-1">{{ i.label }}</span>
          <span
            v-if="i.note && moi.dirty.includes(i.note)"
            class="size-2.5 shrink-0 rounded-full bg-accent"
            title="Pas enregistré"
            data-testid="dirty-dot"
            ><span class="sr-only">pas enregistré</span></span
          >
        </RouterLink>
        <div v-if="i.to === '/studio/tests' && inTests" class="mb-2 pl-3" data-testid="tests-nav">
          <RouterLink
            to="/studio/tests/_nouveau"
            :class="row"
            class="min-h-9 text-sm font-semibold"
          >
            <Plus class="size-4" aria-hidden="true" /> Nouveau test
          </RouterLink>
          <section v-for="g in groups" :key="g.title" class="mt-2">
            <h2 class="px-3 text-sm text-muted-foreground">{{ g.title }}</h2>
            <ul>
              <li v-for="r in g.items" :key="r.slug">
                <RouterLink
                  :to="{ name: 'studio-test', params: { slug: r.slug } }"
                  :class="row"
                  class="min-h-9 py-1.5 text-sm leading-tight"
                  >{{ r.label }}</RouterLink
                >
              </li>
            </ul>
          </section>
        </div>
      </li>
    </ul>
  </nav>
</template>
