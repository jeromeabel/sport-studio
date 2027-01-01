<script setup lang="ts">
import { computed } from "vue";
import { useRoute } from "vue-router";
import { Check } from "@lucide/vue";
import { markRemoved } from "../../domain/gestures";
import { dayMonth } from "../../domain/home";
import {
  conditionsText,
  imageOf,
  isOldMeasure,
  palierDates,
  palierText,
  repereView,
  sidesText,
} from "../../domain/reperes";
import { releveCurve } from "../../domain/releve-curve";
import PalierPlate from "@/components/PalierPlate.vue";
import ReleveCurve from "@/components/ReleveCurve.vue";
import ReleveSheet from "@/components/ReleveSheet.vue";
import ViewHeader from "@/components/ViewHeader.vue";
import { Button } from "@/components/ui/button";
import { useReleve } from "../composables/useReleve";
import { useAppStore } from "../stores/app";

/** Fiche d'un test (lot 17a) : où j'en suis, ce que ça change, comment faire, historique. */
const store = useAppStore();
const route = useRoute();
const releve = useReleve();

const view = computed(() => {
  const r = store.bundle?.reperes?.find((x) => x.slug === route.params.slug);
  return r ? repereView(r, store.journal, store.today) : undefined;
});
const repere = computed(() => view.value?.repere);

const steps = computed(() => {
  const v = view.value;
  if (!v) return [];
  const dates = palierDates(v.repere, v.releves);
  return v.repere.paliers.map((_, i) => ({
    label: palierText(v.repere, i),
    reached: i < v.reached,
    ...(dates[i] && { date: dates[i] }),
  }));
});

/** Sans paliers, la liste ne dit pas où j'en suis : le dernier résultat le dit en tête. */
const latest = computed(() => {
  const v = view.value;
  if (!v || v.repere.paliers.length) return undefined;
  return v.last && !isOldMeasure(v.repere, v.last)
    ? `${v.last.text} · ${dayMonth(v.last.date)}`
    : "Pas encore fait";
});

/** Image du résultat actuel, sinon la première du test. */
const image = computed(() => {
  const v = view.value;
  if (!v) return undefined;
  const { last } = v;
  const own = last && !isOldMeasure(v.repere, last) ? imageOf(v.repere, last.value) : null;
  return own ?? v.repere.images?.find((i) => i) ?? undefined;
});

const curve = computed(() => view.value && releveCurve(view.value.repere, view.value.releves));
const history = computed(() => [...(view.value?.releves ?? [])].reverse());

function eraseOld(id: string): void {
  const e = view.value?.releves.find((x) => x.id === id);
  if (e) void store.saveEntries([markRemoved(e, new Date().toISOString())]);
}

const sheetOpen = computed({
  get: () => !!releve.view.value,
  set: (o) => {
    if (!o) releve.close();
  },
});
</script>

<template>
  <section class="mx-auto flex min-h-dvh max-w-xl flex-col gap-5 p-4 pb-4">
    <ViewHeader :title="repere?.label ?? 'Test'" :fallback="{ name: 'suivi' }" />

    <p v-if="!view" data-testid="test-unknown" class="text-muted-foreground">
      Ce test n'existe pas ou n'est plus dans les séances importées.
    </p>

    <template v-else>
      <PalierPlate v-if="image" :image="image" text="" class="w-full" />

      <p v-if="view.paused" data-testid="test-paused" class="text-base">
        {{ repere?.statusNote ?? "En pause." }}
      </p>

      <p v-if="latest" data-testid="test-latest" class="text-2xl font-semibold">{{ latest }}</p>

      <ul v-if="steps.length" data-testid="test-paliers" class="flex flex-col">
        <li v-for="(s, i) in steps" :key="i" class="flex min-h-10 items-center gap-3">
          <span
            class="flex size-6 shrink-0 items-center justify-center rounded-full border-2"
            :class="
              s.reached
                ? 'border-foreground bg-foreground text-background'
                : i === view.reached && !view.paused
                  ? 'border-foreground'
                  : 'border-border'
            "
          >
            <Check v-if="s.reached" class="size-4" aria-hidden="true" />
          </span>
          <span class="flex-1 text-base">{{ s.label }}</span>
          <span v-if="s.date" class="text-sm text-muted-foreground"
            >atteint le {{ dayMonth(s.date) }}</span
          >
        </li>
      </ul>

      <section v-if="repere?.decides" data-testid="test-decides" class="flex flex-col gap-1">
        <h2 class="section-label">Ce que ça change</h2>
        <p class="text-base">{{ repere.decides }}</p>
      </section>

      <section v-if="repere?.how.length" data-testid="test-how" class="flex flex-col gap-1">
        <h2 class="section-label">Comment faire</h2>
        <p v-for="(h, i) in repere.how" :key="i" class="text-base">{{ h }}</p>
      </section>

      <section v-if="history.length" data-testid="test-history" class="flex flex-col">
        <h2 class="section-label">Historique</h2>
        <ReleveCurve v-if="curve" :curve="curve" class="my-2" />
        <template v-for="e in history" :key="e.id">
          <div
            v-if="isOldMeasure(view.repere, e)"
            data-testid="history-old"
            class="flex min-h-12 items-center justify-between gap-3"
          >
            <span class="text-base"
              >{{ e.text }}
              <span class="text-sm text-muted-foreground">(ancienne mesure)</span></span
            >
            <span class="text-sm whitespace-nowrap text-muted-foreground">{{
              dayMonth(e.date)
            }}</span>
            <Button type="button" variant="ghost" size="xl" @click="eraseOld(e.id)">Effacer</Button>
          </div>
          <button
            v-else
            type="button"
            data-testid="history-row"
            class="hover-tint flex min-h-12 w-full items-center justify-between gap-3 text-left"
            :disabled="view.paused"
            @click="releve.open(view, e)"
          >
            <span class="text-base"
              >{{ e.text
              }}<template v-if="e.mode === 'declare' && e.value > 0">
                ·
                <span data-testid="history-declared" class="text-sm text-muted-foreground"
                  >déclaré</span
                ></template
              ><span
                v-if="e.sides"
                data-testid="history-sides"
                class="block text-sm text-muted-foreground"
                >{{ sidesText(view.repere, e.sides) }}</span
              ></span
            >
            <span class="text-sm whitespace-nowrap text-muted-foreground">{{
              dayMonth(e.date) + conditionsText(e)
            }}</span>
          </button>
        </template>
      </section>

      <div
        v-if="!view.paused"
        class="sticky bottom-0 -mx-4 mt-auto -mb-4 flex flex-col gap-2 bg-background px-4 pt-2 pb-4"
      >
        <Button
          type="button"
          variant="default"
          size="primary-action"
          data-testid="test-note"
          @click="releve.open(view)"
          >Noter</Button
        >
      </div>
    </template>

    <ReleveSheet
      v-if="releve.view.value"
      v-model:open="sheetOpen"
      :view="releve.view.value"
      :today="store.today"
      v-bind="releve.editing.value ? { editing: releve.editing.value } : {}"
      @save="releve.save"
      @remove="releve.remove"
    />
  </section>
</template>
