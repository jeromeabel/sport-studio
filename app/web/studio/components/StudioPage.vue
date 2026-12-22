<script setup lang="ts">
import { computed, inject, type Ref } from "vue";
import { RouterLink, type RouteLocationRaw } from "vue-router";

/**
 * Coquille d'une vue du studio : fil, titre, résumé (liens à droite : `head`), contenu ; colonne de droite collante
 * (`aside`) et barre collante en bas du contenu (`bar`). Au centre du bureau (lot 22), elle défile
 * elle-même ; l'aperçu passe dans la colonne de droite quand elle l'attend, sinon il est laissé.
 */
defineProps<{
  /** `note` : précision estompée après le lien (« · étape Corps »). */
  crumbs?: { label: string; to?: RouteLocationRaw; note?: string }[];
  title: string;
  summary?: string;
}>();
const inDesk = inject("studioInDesk", false);
const asideReady = inject<Ref<boolean> | null>("studioAside", null);
const toAside = computed(() => inDesk && asideReady?.value === true);
</script>

<template>
  <div
    class="grid items-start"
    :class="[
      $slots.aside && !inDesk ? 'grid-cols-[minmax(0,1fr)_28rem]' : 'grid-cols-1',
      inDesk && 'h-full scroll-pb-24 overflow-y-auto',
    ]"
  >
    <component
      :is="inDesk ? 'div' : 'main'"
      class="flex min-w-0 flex-col gap-6 px-6"
      :class="!inDesk && 'pt-6'"
    >
      <header
        class="flex flex-wrap items-center gap-x-6 gap-y-2"
        :class="inDesk && '-mx-6 min-h-[112px] border-b border-border px-6 py-3'"
      >
        <div
          class="flex min-w-0 flex-1 flex-col gap-1"
          :class="inDesk && !crumbs?.length && 'pb-9'"
        >
          <nav
            v-if="crumbs?.length"
            aria-label="Fil d'Ariane"
            class="flex items-center gap-1.5 text-sm"
          >
            <template v-for="(c, i) in crumbs" :key="i">
              <span v-if="i > 0" aria-hidden="true" class="text-muted-foreground">›</span>
              <template v-if="c.to">
                <RouterLink
                  :to="c.to"
                  class="-my-2 inline-flex min-h-9 items-center font-semibold underline underline-offset-4"
                >
                  {{ c.label }}
                </RouterLink>
                <span v-if="c.note" class="text-muted-foreground">{{ c.note }}</span>
              </template>
              <span v-else aria-current="page" class="text-muted-foreground">{{ c.label }}</span>
            </template>
          </nav>
          <h1 :class="inDesk ? 'text-2xl font-bold' : 'text-xl font-semibold'">{{ title }}</h1>
          <p v-if="summary" class="max-w-[70ch] text-muted-foreground">{{ summary }}</p>
        </div>
        <slot name="head" />
      </header>
      <div class="flex min-w-0 max-w-[110ch] flex-col gap-6 pb-24"><slot /></div>
      <slot name="bar" />
    </component>
    <aside
      v-if="$slots.aside && !inDesk"
      aria-label="Aperçu"
      class="sticky top-14 h-[calc(100dvh-3.5rem)] scroll-pb-24 overflow-auto border-l border-border"
    >
      <slot name="aside" />
    </aside>
    <Teleport v-if="$slots.aside && toAside" defer to="#studio-aside"
      ><slot name="aside"
    /></Teleport>
  </div>
</template>
