<script setup lang="ts">
import { computed, onMounted, toRaw } from "vue";
import { RouterLink } from "vue-router";
import { ArrowRight, MessageCircle } from "@lucide/vue";
import { Button } from "@/components/ui/button";
import { useColumns } from "../columns";
import { MOI_GROUPS, useMoi } from "../moi";
import { currentProgrammeSlug } from "../programme";
import { useStudioStore } from "../store";
import { useStudioToday } from "../useStudioToday";

/** Moi, d'un coup d'œil : ce qui compte, ce que je vise, puis le programme qui en découle. */
const store = useStudioStore();
const moi = useMoi();
const cols = useColumns();
const today = useStudioToday();
onMounted(() => void moi.load("objectifs"));

const HEALTH: Record<string, string> = {
  contexte: "Ton quotidien, tes horaires, tes habitudes.",
  "points-faibles": "Ce qui coince, à travailler en douceur.",
  "historique-medical": "Ce qui s'est passé, daté.",
  "avis-soignants": "Ce que des soignants ont dit, mot pour mot.",
};
const health = MOI_GROUPS[0]!;
const goals = computed(() => (moi.objectifs?.rows ?? []).filter((r) => r.texte.trim()));
type Goal = (typeof goals.value)[number];
const detail = (g: Goal): string => {
  const tests = moi.followers(g.id).map((r) => r.label);
  return [
    ...(g.prioritaire ? ["Prioritaire"] : []),
    ...(tests.length === 1 ? [`suivi par le test « ${tests[0]} »`] : []),
    ...(tests.length > 1 ? [`suivi par ${tests.length} tests`] : []),
  ].join(" · ");
};
const programme = computed(() => {
  const list = store.state ? toRaw(store.state).studio.programmes : [];
  const slug = currentProgrammeSlug(list, today.value);
  return list.find((p) => p.slug === slug) ?? null;
});
const link =
  "hover-tint -mx-3 flex min-h-14 items-center gap-4 rounded-xl px-3 py-2 outline-none focus-visible:ring-2 focus-visible:ring-ring";
</script>

<template>
  <div class="flex h-full flex-col" data-testid="moi-home">
    <header class="flex h-[112px] shrink-0 items-center gap-4 border-b border-border px-6">
      <div class="min-w-0 flex-1 pb-9">
        <h1 class="truncate text-2xl font-bold">Moi</h1>
        <p class="text-muted-foreground">Ta santé, tes objectifs, puis ton programme.</p>
      </div>
      <Button as-child size="lg">
        <RouterLink to="/studio/programme" data-testid="to-programme"
          >{{ programme || !store.state ? "Ouvrir le programme" : "Choisir un programme" }}
          <ArrowRight class="size-5" aria-hidden="true" />
        </RouterLink>
      </Button>
    </header>
    <div class="min-h-0 flex-1 overflow-y-auto px-6 pt-6 pb-24">
      <div class="flex max-w-3xl flex-col gap-10">
        <section aria-labelledby="home-health">
          <h2 id="home-health" class="mb-1 text-lg font-bold">{{ health.title }}</h2>
          <ul class="divide-y divide-border">
            <li v-for="i in health.items" :key="i.to">
              <RouterLink :to="i.to" :class="link">
                <span class="w-44 shrink-0 font-semibold">{{ i.label }}</span>
                <span class="min-w-0 flex-1 text-muted-foreground">{{ HEALTH[i.note!] }}</span>
                <span aria-hidden="true">›</span>
              </RouterLink>
            </li>
          </ul>
        </section>

        <section aria-labelledby="home-goals">
          <div class="mb-1 flex items-center gap-4">
            <h2 id="home-goals" class="flex-1 text-lg font-bold">Ce que je vise</h2>
            <RouterLink
              to="/studio/moi/objectifs"
              class="inline-flex min-h-9 items-center text-sm font-semibold underline underline-offset-4"
              >Modifier</RouterLink
            >
          </div>
          <p v-if="moi.errors.objectifs" role="alert" class="text-destructive">
            {{ moi.errors.objectifs.text }}
          </p>
          <p v-else-if="!moi.objectifs" class="text-muted-foreground">Chargement…</p>
          <p v-else-if="goals.length === 0" class="text-muted-foreground">
            Rien encore. Écris un objectif : c'est de là que part un programme.
          </p>
          <ol v-else class="divide-y divide-border" data-testid="home-goals">
            <li v-for="(g, i) in goals" :key="g.key" class="flex gap-4 py-3">
              <span class="w-5 shrink-0 font-bold tabular-nums text-muted-foreground">{{
                i + 1
              }}</span>
              <div class="min-w-0 flex-1">
                <p class="font-semibold">{{ g.texte }}</p>
                <p v-if="detail(g)" class="text-sm text-muted-foreground">{{ detail(g) }}</p>
              </div>
            </li>
          </ol>
        </section>

        <section aria-labelledby="home-programme">
          <h2 id="home-programme" class="mb-1 text-lg font-bold">Et le programme ?</h2>
          <p v-if="programme" class="max-w-[65ch]">
            <b class="font-semibold">{{ programme.name }}</b><template v-if="programme.goal">
              : {{ programme.goal }}</template
            >
          </p>
          <p v-else class="text-muted-foreground">
            {{ store.state ? "Aucun programme en cours." : "Chargement…" }}
          </p>
          <div class="mt-4 flex flex-wrap gap-3">
            <Button
              variant="outline"
              size="lg"
              data-testid="home-claude"
              @click="cols.openTab('claude')"
            >
              <MessageCircle class="size-5" aria-hidden="true" /> En parler avec Claude
            </Button>
          </div>
        </section>
      </div>
    </div>
  </div>
</template>
