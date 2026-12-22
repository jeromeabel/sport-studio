<script setup lang="ts">
import { computed, toRaw } from "vue";
import type { PropositionNote } from "../../../../domain/proposition";
import { renderNote } from "../../../../domain/note-parts";
import { refText } from "../../propositions";
import { useStudioStore } from "../../store";
import NoteBlocks from "../moi/NoteBlocks.vue";

/** « Pourquoi » : les raisons et les sources du coach, telles qu'il les a écrites. */
const props = defineProps<{ note: PropositionNote }>();
const store = useStudioStore();
const state = computed(() => toRaw(store.state!));
const body = computed(() => renderNote(props.note.body));
const p = computed(() => props.note.proposition);

type Source = { text: string; ref?: string; step?: string };
const cite = (s: Source): string =>
  s.ref ? `${s.text} (${refText(s.ref, state.value.journal, state.value.studio.seances)})` : s.text;
const sources = computed<Source[]>(() =>
  p.value?.kind === "seance" || p.value?.kind === "programme" ? p.value.sources : [],
);
const general = computed(() => sources.value.filter((s) => s.step === undefined));
/** Sources d'un exercice, sous son nom dans la proposition. */
const bySteps = computed(() =>
  p.value?.kind === "seance"
    ? p.value.seance.phases
        .flatMap((x) => x.steps)
        .map((s) => ({
          id: s.id,
          label: s.label,
          sources: sources.value.filter((x) => x.step === s.id),
        }))
        .filter((x) => x.sources.length > 0)
    : [],
);
const base = computed(() => {
  const slug = p.value?.kind === "seance" ? p.value.variantOf : undefined;
  return slug ? (state.value.studio.seances.find((s) => s.slug === slug)?.title ?? slug) : null;
});
const spread = computed(() =>
  p.value?.kind === "programme"
    ? p.value.repartition.map((r) => ({
        id: r.objectif,
        text: state.value.objectifs.find((o) => o.id === r.objectif)?.texte ?? r.objectif,
        ou: r.ou.join(", "),
      }))
    : [],
);
const what = computed(() => {
  if (p.value?.kind !== "programme") return null;
  const name =
    state.value.studio.programmes.find(
      (g) => g.slug === (p.value as { programme: string }).programme,
    )?.name ?? null;
  return p.value.complet
    ? "Un programme complet, à ajouter aux tiens."
    : `La suite de ${name ? `« ${name} »` : "ton programme"} : seules les semaines pas encore commencées changent.`;
});
</script>

<template>
  <div class="flex flex-col gap-5 px-1 text-[15px]" data-testid="idea-why">
    <p v-if="p" class="text-base font-bold">{{ p.summary }}</p>
    <p v-if="what">{{ what }}</p>
    <p v-if="base" data-testid="variant-of">Version courte de « {{ base }} ».</p>
    <NoteBlocks v-if="body.length" :blocks="body" />
    <section v-if="spread.length">
      <h3 class="mb-1 font-bold">Pour tes objectifs</h3>
      <ul class="flex flex-col gap-2">
        <li v-for="r in spread" :key="r.id">
          {{ r.text }}
          <span class="block text-sm text-muted-foreground">{{ r.ou }}</span>
        </li>
      </ul>
    </section>
    <section v-for="s in bySteps" :key="s.id" data-testid="step-source">
      <h3 class="font-bold">{{ s.label }}</h3>
      <p v-for="x in s.sources" :key="x.text">{{ cite(x) }}</p>
    </section>
    <section v-if="general.length">
      <h3 class="mb-1 font-bold">Ce qui l'appuie</h3>
      <ul class="flex flex-col gap-1">
        <li v-for="s in general" :key="s.text">{{ cite(s) }}</li>
      </ul>
    </section>
  </div>
</template>
