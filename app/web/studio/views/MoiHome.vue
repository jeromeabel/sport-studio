<script setup lang="ts">
import { computed, onMounted, toRaw } from "vue";
import { RouterLink } from "vue-router";
import { ArrowRight, MessageCircle } from "@lucide/vue";
import { Button } from "@/components/ui/button";
import { renderNote } from "../../../domain/note-parts";
import { useColumns } from "../columns";
import NoteBlocks from "../components/moi/NoteBlocks.vue";
import { avisDate, avisOf, zonesOf } from "../home";
import { useMoi } from "../moi";
import { currentProgrammeSlug } from "../programme";
import { useStudioStore } from "../store";
import { useStudioToday } from "../useStudioToday";

/** Moi, en lecture : ce que je vise, ce que des soignants ont dit, les zones, le programme. */
const store = useStudioStore();
const moi = useMoi();
const cols = useColumns();
const today = useStudioToday();
onMounted(() => {
  void moi.load("objectifs");
  void moi.load("avis-soignants");
  void moi.load("points-faibles");
});

const rows = computed(() => (moi.objectifs?.rows ?? []).filter((r) => r.texte.trim()));
const goals = computed(() => rows.value.filter((r) => r.prioritaire));
const tests = (id: string | null): string => {
  const names = moi.followers(id).map((r) => r.label);
  if (names.length === 0) return "";
  return names.length === 1
    ? `Suivi par le test « ${names[0]} »`
    : `Suivi par ${names.length} tests`;
};
const avis = computed(() => {
  const note = moi.textNote("avis-soignants");
  return note ? avisOf(note.text).map((a) => ({ ...a, blocks: renderNote(a.text) })) : null;
});
const zones = computed(() => zonesOf(moi.textNote("points-faibles")?.text ?? ""));
const programme = computed(() => {
  const list = store.state ? toRaw(store.state).studio.programmes : [];
  const slug = currentProgrammeSlug(list, today.value);
  return list.find((p) => p.slug === slug) ?? null;
});
const h2 = "mb-2 text-lg font-bold";
</script>

<template>
  <div class="flex h-full flex-col" data-testid="moi-home">
    <header class="flex h-[112px] shrink-0 items-center gap-4 border-b border-border px-6">
      <h1 class="min-w-0 flex-1 truncate text-2xl font-bold">Moi</h1>
      <Button as-child size="lg">
        <RouterLink to="/studio/programme" data-testid="to-programme"
          >{{ programme || !store.state ? "Ouvrir le programme" : "Choisir un programme" }}
          <ArrowRight class="size-5" aria-hidden="true" />
        </RouterLink>
      </Button>
    </header>
    <div class="min-h-0 flex-1 overflow-y-auto px-6 pt-6 pb-24">
      <div class="flex max-w-3xl flex-col gap-10">
        <section aria-labelledby="home-goals">
          <h2 id="home-goals" :class="h2">Ce que je vise d'abord</h2>
          <p v-if="moi.errors.objectifs" role="alert" class="text-destructive">
            {{ moi.errors.objectifs.text }}
          </p>
          <p v-else-if="!moi.objectifs" class="text-muted-foreground">Chargement…</p>
          <p v-else-if="rows.length === 0" class="text-muted-foreground">
            Rien encore. Écris un objectif : c'est de là que part un programme.
          </p>
          <p v-else-if="goals.length === 0" class="text-muted-foreground">
            Aucun objectif prioritaire.
          </p>
          <ul v-else class="divide-y divide-border" data-testid="home-goals">
            <li v-for="g in goals" :key="g.key" class="py-2.5">
              <p class="font-semibold">{{ g.texte }}</p>
              <p v-if="tests(g.id)" class="text-sm text-muted-foreground">{{ tests(g.id) }}</p>
            </li>
          </ul>
        </section>

        <section aria-labelledby="home-avis">
          <h2 id="home-avis" :class="h2">Ce que des soignants ont dit</h2>
          <p v-if="moi.errors['avis-soignants']" role="alert" class="text-destructive">
            {{ moi.errors["avis-soignants"].text }}
          </p>
          <p v-else-if="!avis" class="text-muted-foreground">Chargement…</p>
          <p v-else-if="avis.length === 0" class="text-muted-foreground">Aucun avis recopié.</p>
          <div v-else class="divide-y divide-border">
            <details v-for="(a, i) in avis" :key="i" :open="i === 0" data-testid="home-avis">
              <summary class="hover-tint min-h-11 cursor-pointer rounded-lg py-2.5 font-semibold">
                {{ a.date ? `${avisDate(a.date)} · ${a.who}` : a.who }}
              </summary>
              <NoteBlocks :blocks="a.blocks" class="pb-4" />
            </details>
          </div>
        </section>

        <section
          v-if="moi.errors['points-faibles'] || zones.length > 0"
          aria-labelledby="home-zone"
        >
          <h2 id="home-zone" :class="h2">Zones en jeu</h2>
          <p v-if="moi.errors['points-faibles']" role="alert" class="text-destructive">
            {{ moi.errors["points-faibles"].text }}
          </p>
          <ul v-else class="flex flex-wrap gap-2" data-testid="home-zones">
            <li v-for="z in zones" :key="z" class="rounded-full bg-surface-2 px-3 py-1">{{ z }}</li>
          </ul>
        </section>

        <section aria-labelledby="home-programme">
          <h2 id="home-programme" :class="h2">Programme en cours</h2>
          <p v-if="programme" class="max-w-[65ch]">
            <b class="font-semibold">{{ programme.name }}</b><template v-if="programme.goal">
              : {{ programme.goal }}</template
            >
          </p>
          <p v-else class="text-muted-foreground">
            {{ store.state ? "Aucun programme en cours." : "Chargement…" }}
          </p>
          <Button
            variant="outline"
            size="lg"
            class="mt-4"
            data-testid="home-claude"
            @click="cols.openTab('claude')"
          >
            <MessageCircle class="size-5" aria-hidden="true" /> En parler avec Claude
          </Button>
        </section>
      </div>
    </div>
  </div>
</template>
