<script setup lang="ts">
import { computed, nextTick, onMounted, ref } from "vue";
import { renderNote } from "../../../../domain/note-parts";
import type { AlertGroup, Fix } from "../../../../domain/plan-alerts";
import type { PlanContext } from "../../../../domain/plan-grid";
import { avisDate, avisOf } from "../../home";
import { useMoi } from "../../moi";
import { useAlertAnswers } from "../../plan-page";
import { weeksText } from "../../usage";
import NoteBlocks from "../moi/NoteBlocks.vue";
import AlertCard from "./AlertCard.vue";

/** Tout ce que les règles disent du plan entier, puis ce qu'un médecin ou un kiné a écrit. */
const props = defineProps<{ context: PlanContext; alerts: AlertGroup[]; meant: AlertGroup[] }>();
const answers = useAlertAnswers(() => props.context);
const moi = useMoi();
onMounted(() => void moi.load("avis-soignants"));

const rises = (g: AlertGroup) => g.keys.some((k) => k.startsWith("hausse:"));
/** Sans note lisible, rien : ce volet parle du plan, l'erreur se lit dans Moi. */
const avis = computed(() => {
  const note = moi.errors["avis-soignants"] ? undefined : moi.textNote("avis-soignants");
  return avisOf(note?.text ?? "").map((a) => ({ ...a, blocks: renderNote(a.text) }));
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

    <section v-if="avis.length" class="mt-10" data-testid="plan-avis">
      <h3 class="text-2xl leading-tight font-bold">Médecin et kiné</h3>
      <div v-for="(a, i) in avis" :key="i" class="mt-4 border-t border-border pt-4">
        <p class="mb-2 font-semibold">{{ a.date ? `${a.who}, ${avisDate(a.date)}` : a.who }}</p>
        <NoteBlocks :blocks="a.blocks" />
      </div>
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
