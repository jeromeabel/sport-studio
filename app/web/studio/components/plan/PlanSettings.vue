<script setup lang="ts">
import { computed, onMounted } from "vue";
import { Check, ChevronDown, Minus, Plus } from "@lucide/vue";
import { RouterLink } from "vue-router";
import type { PlanContext, PlanRow } from "../../../../domain/plan-grid";
import { meantAfterResize } from "../../../../domain/meant";
import {
  addWeek,
  MAX_WEEKS,
  MIN_WEEKS,
  removeWeek,
  type WeekType,
} from "../../../../domain/week-type";
import { shortName, useMoi } from "../../moi";
import { addDays, longDay, programmeEnd } from "../../programme";
import { useProgrammeDrafts } from "../../programme-drafts";

/** Ce qui vaut pour tout le plan : son nom, sa durée, ce qu'il vise. */
const props = defineProps<{ context: PlanContext; rows: PlanRow[] }>();
const programme = computed(() => props.context.programme);
const drafts = useProgrammeDrafts();
const moi = useMoi();
onMounted(() => void moi.load("objectifs"));

function rename(e: Event): void {
  const name = (e.target as HTMLInputElement).value;
  drafts.edit((d) => ({ ...d, name }), { merge: "name" });
}

/** La durée et les « C'est voulu » changent d'un même geste : « Annuler » remet les deux. */
function resize(plan: WeekType, lost: string): void {
  drafts.edit(
    (d) => ({
      ...d,
      plan,
      ...(d.voulu && { voulu: meantAfterResize(d.voulu, d.plan.weeks, plan.weeks) }),
    }),
    { toast: `${plan.weeks} semaines${lost}` },
  );
}
function longer(): void {
  resize(addWeek(drafts.entry!.draft.plan), "");
}
function shorter(): void {
  const { plan, lostTests } = removeWeek(drafts.entry!.draft.plan);
  const n = lostTests.length;
  const lost = n ? `. ${n} test${n > 1 ? "s" : ""} retiré${n > 1 ? "s" : ""}` : "";
  resize(plan, lost);
}

const own = computed(() => programme.value.objectifs ?? []);
/** Objectifs de Profil ; un objectif du plan qui n'y est plus reste dans la note, sans se montrer. */
const goals = computed(() =>
  (moi.objectifs?.rows ?? []).flatMap((r) =>
    r.id && r.texte.trim()
      ? { id: r.id, name: shortName(r), plan: own.value.find((o) => o.id === r.id) }
      : [],
  ),
);
/** Compte ce que le plan contient encore : une cible partie ne mène plus à rien. */
function servedText(cibles: string[]): string {
  const n = targets.value.filter((t) => cibles.includes(t.id)).length;
  return n === 0 ? "aucune séance" : `${n} séance${n > 1 ? "s" : ""}`;
}
/** Séances et activités du plan, une fois chacune, dans l'ordre de la semaine. */
const targets = computed(() => {
  const all = props.rows.flatMap((r) =>
    r.bands.flatMap((b) =>
      b.items.map((i) => ("seance" in i ? { id: i.seance, item: i } : { id: i.activity, item: i })),
    ),
  );
  return [...new Map(all.map((t) => [t.id, t.item])).entries()].map(([id, item]) => ({
    id,
    name:
      "seance" in item
        ? (props.context.seances.find((s) => s.slug === item.seance)?.title ?? item.seance)
        : item.label,
  }));
});

function toggleGoal(id: string): void {
  const on = own.value.some((o) => o.id === id);
  drafts.edit(
    (d) => ({
      ...d,
      objectifs: on
        ? (d.objectifs ?? []).filter((o) => o.id !== id)
        : [...(d.objectifs ?? []), { id, cibles: [] }],
    }),
    { toast: on ? "Objectif retiré" : "Objectif ajouté" },
  );
}
function toggleTarget(id: string, target: string): void {
  drafts.edit((d) => ({
    ...d,
    objectifs: (d.objectifs ?? []).map((o) =>
      o.id !== id
        ? o
        : {
            ...o,
            cibles: o.cibles.includes(target)
              ? o.cibles.filter((c) => c !== target)
              : [...o.cibles, target],
          },
    ),
  }));
}
</script>

<template>
  <div>
    <h3 class="mt-6 font-semibold">Nom</h3>
    <input
      class="field mt-2"
      type="text"
      aria-label="Nom du plan"
      :value="programme.name"
      @input="rename"
    />

    <h3 class="mt-7 font-semibold">Durée</h3>
    <div class="mt-2 flex items-center gap-2">
      <button
        type="button"
        class="round"
        aria-label="Moins, une semaine"
        :disabled="programme.weeks <= MIN_WEEKS"
        @click="shorter"
      >
        <Minus class="size-4" aria-hidden="true" />
      </button>
      <span class="min-w-28 text-center" aria-live="polite"
        ><b>{{ programme.weeks }}</b> semaines</span
      >
      <button
        type="button"
        class="round"
        aria-label="Plus, une semaine"
        :disabled="programme.weeks >= MAX_WEEKS"
        @click="longer"
      >
        <Plus class="size-4" aria-hidden="true" />
      </button>
    </div>
    <p class="mt-2 text-sm text-muted-foreground">
      Fin le {{ longDay(addDays(programmeEnd(programme), -1)) }}. La semaine ajoutée se place avant
      la dernière : la semaine légère et le bilan restent à la fin.
    </p>

    <h3 class="mt-7 font-semibold">Objectifs</h3>
    <p v-if="moi.errors.objectifs" class="mt-2" role="alert">{{ moi.errors.objectifs.text }}</p>
    <p v-else-if="!moi.objectifs" class="mt-2 text-muted-foreground">Chargement…</p>
    <p v-else-if="!goals.length" class="mt-2">Aucun objectif écrit dans Moi.</p>
    <div v-for="g in goals" :key="g.id" class="mt-3">
      <button type="button" class="chip" :aria-pressed="!!g.plan" @click="toggleGoal(g.id)">
        <component :is="g.plan ? Check : Plus" class="size-4" aria-hidden="true" />{{ g.name }}
      </button>
      <details v-if="g.plan" class="group mt-1 mb-4 pl-4">
        <summary
          :id="`cibles-${g.id}`"
          class="flex min-h-9 cursor-pointer list-none items-center gap-2 py-1.5 text-sm text-muted-foreground [&::-webkit-details-marker]:hidden"
        >
          Ce qui y mène : {{ servedText(g.plan.cibles) }}
          <ChevronDown class="size-4 shrink-0 group-open:rotate-180" aria-hidden="true" />
        </summary>
        <div
          class="mt-1.5 flex flex-wrap gap-2"
          role="group"
          :aria-labelledby="`cibles-${g.id}`"
          :data-targets="g.id"
        >
          <button
            v-for="t in targets"
            :key="t.id"
            type="button"
            class="chip"
            :aria-pressed="g.plan.cibles.includes(t.id)"
            @click="toggleTarget(g.id, t.id)"
          >
            <component
              :is="g.plan.cibles.includes(t.id) ? Check : Plus"
              class="size-4"
              aria-hidden="true"
            />{{ t.name }}
          </button>
        </div>
      </details>
    </div>

    <RouterLink :to="`/studio/programmes/${programme.slug}`" class="link mt-8"
      >Tous les réglages ›</RouterLink
    >
  </div>
</template>

<style scoped>
.field {
  width: 100%;
  min-height: 2.75rem;
  border: 1px solid var(--border-strong);
  border-radius: 0.75rem;
  background: var(--background);
  padding-inline: 0.9rem;
}
.round {
  display: grid;
  width: 2.75rem;
  height: 2.75rem;
  flex: none;
  place-items: center;
  border: 1px solid var(--border-strong);
  border-radius: 50%;
}
.round:disabled {
  opacity: 0.4;
}
.chip {
  display: inline-flex;
  min-height: 2.5rem;
  align-items: center;
  gap: 0.4rem;
  border: 1px solid var(--border-strong);
  border-radius: 1.25rem;
  padding: 0.3rem 1rem;
  text-align: left;
}
.chip[aria-pressed="true"] {
  border-color: var(--foreground);
  background: var(--foreground);
  color: var(--background);
}
.link {
  display: inline-flex;
  min-height: 2.5rem;
  align-items: center;
  text-decoration: underline;
  text-underline-offset: 4px;
}
</style>
