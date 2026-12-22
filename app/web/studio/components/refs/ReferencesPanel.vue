<script setup lang="ts">
import { computed, nextTick, onMounted, ref, shallowRef, toRaw, watch } from "vue";
import { watchDebounced } from "@vueuse/core";
import { ChevronLeft, ExternalLink } from "@lucide/vue";
import { renderNote } from "../../../../domain/note-parts";
import { findReferences, getReference, type Reference, type ReferenceText } from "../../api";
import { studioImageUrl, useStudioStore } from "../../store";
import ExerciseLine from "../ExerciseLine.vue";
import NoteBlocks from "../moi/NoteBlocks.vue";

/** Chercher dans le savoir et les sources sans quitter ce qu'on modifie. */
const store = useStudioStore();
const query = ref("");
const found = shallowRef<Reference[] | null>(null);
const error = ref<string | null>(null);
const opened = shallowRef<ReferenceText | null>(null);
const SHOWN = 30;
const all = ref(false);

let turn = 0;
async function search(): Promise<void> {
  const mine = ++turn;
  const res = await findReferences(query.value.trim());
  if (mine !== turn) return;
  if (res.ok) {
    found.value = res.data;
    error.value = null;
  } else error.value = res.error;
}
onMounted(search);
watchDebounced(query, search, { debounce: 200 });
watch(query, () => (all.value = false));

const KINDS = [
  { id: "savoir", title: "Savoir", has: (r: Reference) => r.kind !== "source" },
  { id: "sources", title: "Sources", has: (r: Reference) => r.kind === "source" },
];
const groups = computed(() => {
  const list = found.value ?? [];
  return KINDS.map((k) => {
    const items = list.filter(k.has);
    return { ...k, count: items.length, items: all.value ? items : items.slice(0, SHOWN) };
  }).filter((g) => g.count > 0);
});
const hidden = computed(
  () => (found.value?.length ?? 0) - groups.value.reduce((n, g) => n + g.items.length, 0),
);

const list = ref<HTMLElement | null>(null);
const back = ref<HTMLButtonElement | null>(null);
let from: { top: number; key: string } | null = null;
let asked = 0;
const keyOf = (r: Reference) => `${r.kind}/${r.id}`;
async function read(r: Reference): Promise<void> {
  const mine = ++asked;
  const res = await getReference(r.kind, r.id);
  if (mine !== asked) return;
  if (!res.ok) {
    error.value = res.error;
    return;
  }
  from = { top: list.value?.scrollTop ?? 0, key: keyOf(r) };
  error.value = null;
  opened.value = res.data;
  await nextTick();
  back.value?.focus();
}
/** Retour au même endroit de la liste. */
async function close(): Promise<void> {
  opened.value = null;
  await nextTick();
  if (!list.value || !from) return;
  list.value.scrollTop = from.top;
  list.value.querySelector<HTMLElement>(`[data-ref="${from.key}"]`)?.focus();
}
const blocks = computed(() => (opened.value ? renderNote(opened.value.body) : []));
const image = (slug: string): string | null => {
  const e = store.state && toRaw(store.state).studio.exercises.find((x) => x.slug === slug);
  return e && e.postures[0] ? studioImageUrl(e, e.postures[0].image) : null;
};
</script>

<template>
  <section aria-label="Références" class="flex min-h-0 flex-1 flex-col" data-testid="refs-panel">
    <template v-if="opened">
      <div class="flex h-12 shrink-0 items-center gap-1 pr-4 pl-2">
        <button
          ref="back"
          type="button"
          class="hover-tint grid size-9 shrink-0 place-items-center rounded-full"
          aria-label="Retour aux références"
          data-testid="refs-back"
          @click="close"
        >
          <ChevronLeft class="size-5" aria-hidden="true" />
        </button>
        <p class="truncate text-sm text-muted-foreground">{{ opened.sub }}</p>
      </div>
      <article class="min-h-0 flex-1 overflow-y-auto px-4 pb-8 [scrollbar-gutter:stable]">
        <h2 class="text-lg leading-tight font-bold">{{ opened.titre }}</h2>
        <a
          v-if="opened.url"
          :href="opened.url"
          target="_blank"
          rel="noopener noreferrer"
          class="mt-1 inline-flex min-h-9 items-center gap-1.5 text-sm font-semibold underline underline-offset-4"
        >
          Ouvrir la page <ExternalLink class="size-4" aria-hidden="true" />
        </a>
        <template v-if="opened.exercices.length">
          <h3 class="mt-5 mb-1 text-sm font-bold">Exercices reconnus</h3>
          <ul class="flex flex-col gap-1">
            <ExerciseLine v-for="s in opened.exercices" :key="s" :slug="s" />
          </ul>
        </template>
        <NoteBlocks v-if="blocks.length" :blocks="blocks" class="mt-5 text-[15px]" />
        <p v-else class="mt-5 text-sm text-muted-foreground">Pas de texte dans cette note.</p>
      </article>
    </template>
    <template v-else>
      <div class="shrink-0 px-4 pt-3 pb-2">
        <label for="refs-query" class="sr-only">Chercher dans les références</label>
        <input
          id="refs-query"
          v-model="query"
          type="search"
          autocomplete="off"
          placeholder="Une zone, un geste, un titre"
          class="h-11 w-full rounded-lg border border-border-strong bg-background px-3 text-base"
          data-testid="refs-query"
        />
      </div>
      <p v-if="error" role="alert" class="px-4 py-2 text-sm text-destructive">{{ error }}</p>
      <div ref="list" class="min-h-0 flex-1 overflow-y-auto px-4 pb-8 [scrollbar-gutter:stable]">
        <p v-if="found === null && !error" class="py-3 text-sm text-muted-foreground">
          Lecture des références…
        </p>
        <p v-else-if="found?.length === 0" class="py-3 text-sm text-muted-foreground">
          {{
            query.trim()
              ? "Rien à ces mots. Essaie un seul mot, ou demande à Claude."
              : "Aucune référence pour l'instant. Donne un lien ou un fichier à Claude Code : il en fait une source."
          }}
        </p>
        <section v-for="g in groups" :key="g.id" class="pt-4 first:pt-2">
          <h2 class="mb-1 flex items-baseline gap-2 text-sm font-bold">
            {{ g.title }}
            <span class="font-normal text-muted-foreground tabular-nums">{{ g.count }}</span>
          </h2>
          <ul>
            <li v-for="r in g.items" :key="keyOf(r)" class="border-t border-border">
              <button
                type="button"
                class="hover-tint flex min-h-14 w-full items-center gap-3 py-2 text-left"
                :data-ref="keyOf(r)"
                @click="read(r)"
              >
                <span class="flex min-w-0 flex-1 flex-col">
                  <span class="line-clamp-2 text-sm leading-snug font-semibold">{{ r.titre }}</span>
                  <span class="line-clamp-2 text-[13px] text-muted-foreground">{{
                    r.extrait ?? r.sub
                  }}</span>
                </span>
                <span
                  v-if="r.exercices[0] && image(r.exercices[0])"
                  class="size-11 shrink-0 rounded-lg bg-plate-paper p-0.5"
                >
                  <img
                    :src="image(r.exercices[0])!"
                    alt=""
                    loading="lazy"
                    class="size-full object-contain"
                  />
                </span>
              </button>
            </li>
          </ul>
        </section>
        <button
          v-if="hidden > 0"
          type="button"
          class="hover-tint mt-2 min-h-11 w-full rounded-lg text-sm font-semibold"
          data-testid="refs-all"
          @click="all = true"
        >
          Montrer les {{ hidden }} autres
        </button>
      </div>
    </template>
  </section>
</template>
