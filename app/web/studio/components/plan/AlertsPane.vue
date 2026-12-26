<script setup lang="ts">
import { computed, nextTick, onMounted, ref } from "vue";
import { ChevronDown } from "@lucide/vue";
import { RouterLink } from "vue-router";
import { renderNote } from "../../../../domain/note-parts";
import type { AlertGroup, Fix } from "../../../../domain/plan-alerts";
import type { PlanContext } from "../../../../domain/plan-grid";
import { avisDate, avisOf } from "../../home";
import { useMoi } from "../../moi";
import { useStudioStore } from "../../store";
import { useAlertAnswers } from "../../plan-page";
import { weeksText } from "../../usage";
import NoteBlocks from "../moi/NoteBlocks.vue";
import AlertCard from "./AlertCard.vue";

/** Tout ce que les règles disent du plan entier, puis le dernier avis d'un médecin ou d'un kiné. */
const props = defineProps<{ context: PlanContext; alerts: AlertGroup[]; meant: AlertGroup[] }>();
const answers = useAlertAnswers(() => props.context);
const moi = useMoi();
const store = useStudioStore();
/** Ce que le plan évite pour l'instant : une phrase par raison, telle qu'elle est écrite. */
const waiting = computed(() => [
  ...new Set(
    (store.state?.regles.items ?? []).filter((r) => r.genre === "attente").map((r) => r.pourquoi),
  ),
]);
onMounted(() => void moi.load("avis-soignants"));

const rises = (g: AlertGroup) => g.keys.some((k) => k.startsWith("hausse:"));
/** Sans note lisible, rien : ce volet parle du plan, l'erreur se lit dans Moi. */
const avis = computed(() => {
  const note = moi.errors["avis-soignants"] ? undefined : moi.textNote("avis-soignants");
  return avisOf(note?.text ?? "")
    .slice(0, 1)
    .map((a) => ({ ...a, blocks: renderNote(a.text) }));
});

const root = ref<HTMLElement | null>(null);
/** Le bouton touché vient de disparaître : le clavier reste dans le volet. */
function answer(run: () => void): void {
  run();
  void nextTick(() => {
    if (root.value && !root.value.contains(document.activeElement))
      root.value.focus({ preventScroll: true });
  });
}
const fix = (f: Fix) => answer(() => answers.fix(f));
</script>

<template>
  <div ref="root" tabindex="-1" class="outline-none">
    <AlertCard
      v-for="g in alerts"
      :key="g.keys[0]"
      :alert="g"
      :fixes="g.fixes"
      :rising="rises(g)"
      dated
      @fix="fix"
      @meant="(keys) => answer(() => answers.meant(keys))"
    />
    <p v-if="!alerts.length" class="mt-6">Rien à regarder dans ce plan.</p>

    <template v-if="meant.length">
      <h3 class="mt-8 font-semibold">Voulu</h3>
      <div v-for="g in meant" :key="g.keys[0]" class="mt-3">
        <p>{{ g.title }}, {{ weeksText(g.weeks) }}</p>
        <button type="button" class="again" @click="answer(() => answers.unmeant(g.keys))">
          Prévenir à nouveau
        </button>
      </div>
    </template>

    <section v-if="waiting.length" class="mt-10" data-testid="plan-waiting">
      <h3 class="text-2xl leading-tight font-bold">En attente</h3>
      <ul class="mt-3 flex list-disc flex-col gap-1 pl-5">
        <li v-for="w in waiting" :key="w">{{ w }}</li>
      </ul>
    </section>

    <section v-if="avis.length" class="mt-10" data-testid="plan-avis">
      <h3 class="text-2xl leading-tight font-bold">Médecin et kiné</h3>
      <details v-for="(a, i) in avis" :key="i" class="group mt-3">
        <summary
          class="flex min-h-11 cursor-pointer list-none items-center gap-2 py-2.5 font-semibold [&::-webkit-details-marker]:hidden"
        >
          {{ a.date ? `${a.who}, ${avisDate(a.date)}` : a.who }}
          <ChevronDown class="size-5 shrink-0 group-open:rotate-180" aria-hidden="true" />
        </summary>
        <NoteBlocks :blocks="a.blocks" class="pb-4" />
      </details>
      <RouterLink to="/studio/profil/avis-soignants" class="again inline-flex items-center"
        >Tous les avis ›</RouterLink
      >
    </section>
  </div>
</template>

<style scoped>
.again {
  min-height: 2.25rem;
  text-decoration: underline;
  text-underline-offset: 4px;
}
</style>
