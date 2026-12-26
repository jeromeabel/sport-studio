<script setup lang="ts">
import { RouterLink, useRoute } from "vue-router";
import type { NavRow } from "../../nav";

/** Une séance dans la colonne de gauche. */
defineProps<{ row: NavRow }>();
const route = useRoute();
</script>

<template>
  <RouterLink
    :to="{
      // Dans les réglages, on passe d'une séance à l'autre sans en sortir.
      name: route?.name === 'studio-seance-settings' ? route.name : 'studio-seance',
      params: { slug: row.slug },
    }"
    class="hover-tint flex h-17 items-center gap-2.5 rounded-xl border border-transparent px-2 aria-[current=page]:border-accent aria-[current=page]:bg-surface-2"
    :data-seance="row.slug"
    :title="row.unreadable ? row.line : undefined"
  >
    <span
      class="grid h-13 w-19 shrink-0 grid-cols-3 gap-px overflow-hidden rounded-lg bg-plate-paper p-0.5 @max-[230px]:w-11 @max-[230px]:grid-cols-1 @max-[230px]:[&>img+img]:hidden"
      aria-hidden="true"
    >
      <img
        v-for="src in row.images"
        :key="src"
        :src="src"
        alt=""
        loading="lazy"
        class="h-full min-w-0 object-contain"
      />
    </span>
    <span class="min-w-0 flex-1">
      <span class="line-clamp-2 text-[15px] leading-tight font-semibold hyphens-auto break-words">{{
        row.title
      }}</span>
      <span
        class="block truncate text-sm text-muted-foreground"
        :class="row.unreadable && 'text-destructive'"
        >{{ row.unreadable ? `Illisible : ${row.line}` : row.line }}</span
      >
    </span>
    <span class="grid size-3 shrink-0 place-items-center">
      <span
        v-if="row.dirty"
        class="size-2.5 rounded-full bg-accent"
        title="Pas enregistré"
        data-testid="dirty-dot"
        ><span class="sr-only">pas enregistré</span></span
      >
    </span>
  </RouterLink>
</template>
