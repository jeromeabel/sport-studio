<script setup lang="ts">
import { computed, nextTick, ref, toRaw, watch } from "vue";
import { useRoute } from "vue-router";
import { Plus } from "@lucide/vue";
import { deepEqualDose } from "../../../domain/dose-view";
import { programmeDoses } from "../../../domain/programme-follow";
import type { Ref } from "../../../domain/refs";
import { checkSeance } from "../../../domain/rules";
import { addPhase } from "../../../domain/seance-edit";
import DeskHeader, { type Issue } from "../components/desk/DeskHeader.vue";
import SeanceBalance from "../components/desk/SeanceBalance.vue";
import DeskPhase from "../components/desk/DeskPhase.vue";
import InvalidNote from "../components/InvalidNote.vue";
import RefEditor from "../components/RefEditor.vue";
import { useDesk } from "../desk";
import { isIdea, openIdea } from "../ideas";
import { currentProgrammeSlug } from "../programme";
import { seancePath } from "../seance";
import { useSeanceDrafts } from "../seance-drafts";
import { useStudioStore } from "../store";
import { doseLine } from "../usage";
import { useStudioToday } from "../useStudioToday";

/** Une séance au centre : en-tête fixe, phases qui défilent. */
const props = defineProps<{ slug: string | null }>();
const store = useStudioStore();
const drafts = useSeanceDrafts();
const desk = useDesk();
const route = useRoute();
const today = useStudioToday();
const scroller = ref<HTMLElement | null>(null);

watch(
  [() => props.slug, () => store.state],
  ([slug], [before]) => {
    desk.open(slug);
    if (slug && store.state) drafts.open(slug);
    if (slug !== before && scroller.value) scroller.value.scrollTop = 0;
  },
  { immediate: true },
);
// Lien vers une rangée (`?etape=`), depuis l'envoi au téléphone.
watch(
  [() => props.slug, () => route.query.etape, () => desk.entry !== null],
  ([, step, ready]) => {
    if (ready && typeof step === "string") desk.shownStep = step;
  },
  { immediate: true },
);
watch(
  () => desk.shownStep,
  async (id) => {
    if (!id) return;
    await nextTick();
    const row = scroller.value?.querySelector<HTMLElement>(`[data-step="${CSS.escape(id)}"]`);
    row?.focus({ preventScroll: true });
    row?.scrollIntoView?.({ block: "nearest" });
  },
  { immediate: true, flush: "post" },
);

const entry = computed(() => desk.entry);
/** Nom de la note : pour une idée du coach, celui que la séance portera. */
const noteSlug = computed(() => {
  const key = entry.value?.slug ?? "";
  if (!isIdea(key)) return key;
  const p = openIdea(store.state ? toRaw(store.state) : null, key);
  return p?.kind === "seance" ? p.slug : key;
});
const studio = computed(() => (store.state ? toRaw(store.state).studio : null));
const invalid = computed(() =>
  props.slug ? store.state?.invalid.find((n) => n.path === seancePath(props.slug!)) : undefined,
);

const programme = computed(() => {
  const slug = studio.value ? currentProgrammeSlug(studio.value.programmes, today.value) : null;
  return studio.value?.programmes.find((p) => p.slug === slug) ?? null;
});
/** Doses que le programme fixe plus tard et qui diffèrent de celle de la séance. */
const planned = computed(() => {
  const p = programme.value;
  if (!p || !entry.value) return {};
  const doses = programmeDoses(p, entry.value.slug);
  return Object.fromEntries(
    entry.value.draft.form.phases
      .flatMap((x) => x.steps)
      .flatMap((s) => {
        const d = doses[s.id];
        return d && !deepEqualDose(d.dose, s.dose)
          ? [
              [
                s.id,
                {
                  text: `Programme : ${doseLine(d.dose)} dès la semaine ${d.week}`,
                  to: `/studio/programmes/${p.slug}`,
                },
              ] as const,
            ]
          : [];
      }),
  );
});

const stepErrors = computed<Record<string, string>>(() =>
  Object.fromEntries(
    Object.entries(entry.value?.fields?.steps ?? {}).map(([id, f]) => [
      id,
      Object.values(f).join(" · "),
    ]),
  ),
);
const phaseError = (i: number): string | null =>
  entry.value?.fields?.phases[i]?.join(" · ") ?? null;

const issues = computed<Issue[]>(() => {
  const f = entry.value?.draft.form;
  if (!f || !studio.value) return [];
  const label = (id: string) =>
    f.phases.flatMap((p) => p.steps).find((s) => s.id === id)?.label ?? "";
  return [
    ...Object.entries(desk.missing).map(([step, items]) => ({
      step,
      text: `« ${label(step)} » : il te manque ${items.join(", ")}.`,
    })),
    ...checkSeance(f, studio.value.exercises).map((w): Issue => {
      const [kind, id] = [w.path.slice(0, w.path.indexOf(":")), w.path.split(":")[1]!];
      return kind === "step" ? { step: id, text: w.text } : { phase: Number(id), text: w.text };
    }),
  ];
});
function show(i: Issue): void {
  if (i.step) {
    desk.shownStep = null;
    void nextTick(() => (desk.shownStep = i.step!));
  } else {
    scroller.value
      ?.querySelector(`[data-phase="${i.phase}"]`)
      ?.scrollIntoView?.({ block: "nearest" });
  }
}
const setRefs = (refs: Ref[]) =>
  desk.edit(({ refs: _r, ...f }) => (refs.length ? { ...f, refs } : f), {
    toast: "Références modifiées.",
  });
const newPhase = () =>
  desk.edit((f) => ({ ...f, ...addPhase(f, `Phase ${f.phases.length + 1}`) }), {
    toast: "Phase ajoutée.",
  });
</script>

<template>
  <div class="flex h-full min-h-0 flex-col">
    <template v-if="entry && studio">
      <DeskHeader :entry :issues @show="show" />
      <div
        ref="scroller"
        class="min-h-0 flex-1 overflow-y-auto px-2 pb-24 [scrollbar-gutter:stable]"
        data-testid="desk-scroll"
      >
        <SeanceBalance
          :slug="noteSlug"
          :phases="entry.draft.form.phases"
          :programme
          :seances="studio.seances"
          :exercises="studio.exercises"
          :today
        />
        <DeskPhase
          v-for="(p, i) in entry.draft.form.phases"
          :key="`${entry.slug}:${i}`"
          :phase="p"
          :index="i"
          :count="entry.draft.form.phases.length"
          :planned="planned"
          :errors="stepErrors"
          :phase-error="phaseError(i)"
        />
        <button
          type="button"
          class="hover-tint mx-2.5 mt-4 flex h-11 items-center gap-2 rounded-xl border border-dashed border-border-strong px-4 text-sm font-semibold"
          data-testid="add-phase"
          @click="newPhase"
        >
          <Plus class="size-4" aria-hidden="true" /> Ajouter une phase
        </button>
        <section class="mx-2.5 mt-6" aria-labelledby="seance-refs">
          <h2 id="seance-refs" class="mb-1 text-sm font-bold">Références</h2>
          <RefEditor
            :key="entry.slug"
            :model-value="entry.draft.form.refs ?? []"
            :self="`seance:${noteSlug}`"
            sheet
            @update:model-value="setRefs"
          />
        </section>
      </div>
    </template>
    <div v-else-if="store.state" class="overflow-y-auto p-6">
      <InvalidNote v-if="invalid" :note="invalid" :root="store.state.root" />
      <p v-else-if="slug" role="alert">Aucune séance « {{ slug }} ».</p>
      <p v-else>Aucune séance encore. « Nouvelle séance », à gauche, en crée une.</p>
    </div>
    <p v-else class="p-6 text-muted-foreground">{{ store.error ? "" : "Chargement…" }}</p>
  </div>
</template>
