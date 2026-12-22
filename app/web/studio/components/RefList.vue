<script setup lang="ts">
import { computed, toRaw } from "vue";
import { RouterLink } from "vue-router";
import { ArrowUpRight, X } from "@lucide/vue";
import type { Ref } from "../../../domain/refs";
import { useDesk } from "../desk";
import { refLink } from "../refs";
import { useStudioStore } from "../store";

/** Liens de référence : web dans un nouvel onglet, interne dans le studio ou Obsidian. */
const props = defineProps<{
  refs: readonly Ref[];
  removable?: boolean;
  /** Un exercice s'ouvre dans la colonne de droite, sans quitter l'écran. */
  sheet?: boolean;
}>();
const emit = defineEmits<{ remove: [key: string] }>();
const store = useStudioStore();
const desk = useDesk();

const links = computed(() => {
  const s = store.state ? toRaw(store.state) : null;
  return s ? props.refs.map((r) => refLink(r, s)) : [];
});
const LINK =
  "min-h-9 min-w-0 flex-1 truncate py-2 text-left font-semibold underline underline-offset-4";
</script>

<template>
  <ul class="flex flex-col text-sm" data-testid="ref-list">
    <li v-for="l in links" :key="l.key" class="flex min-h-9 items-center gap-2">
      <span v-if="l.missing" class="min-w-0 flex-1 truncate py-2">{{ l.titre }}</span>
      <a
        v-else-if="l.href"
        :href="l.href"
        :target="l.href.startsWith('http') ? '_blank' : undefined"
        rel="noopener noreferrer"
        :class="LINK"
        >{{ l.titre }}</a
      >
      <button
        v-else-if="sheet && l.exercise"
        type="button"
        :class="LINK"
        @click="desk.sheet = l.exercise"
      >
        {{ l.titre }}
      </button>
      <RouterLink v-else :to="l.to!" :class="LINK">{{ l.titre }}</RouterLink>
      <span
        class="flex shrink-0 items-center gap-1 text-muted-foreground"
        :data-missing="l.missing || undefined"
      >
        {{ l.sub }}
        <ArrowUpRight v-if="l.href" class="size-4" aria-hidden="true" />
      </span>
      <button
        v-if="removable"
        type="button"
        class="hover-tint grid size-9 shrink-0 place-items-center rounded-lg"
        :aria-label="`Retirer « ${l.titre} »`"
        @click="emit('remove', l.key)"
      >
        <X class="size-4" aria-hidden="true" />
      </button>
    </li>
  </ul>
</template>
