<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { RouterLink, useRouter } from "vue-router";
import { Button } from "@/components/ui/button";
import { targetWeek } from "../../../domain/apply-point";
import {
  conseilProgress,
  pointProgress,
  type ConseilProposition,
  type Decision,
  type PointProposition,
  type SeanceProposition,
} from "../../../domain/proposition";
import { checkSeance } from "../../../domain/rules";
import type { Dose } from "../../../domain/schema";
import { applyProposition, closeProposition, decideItem } from "../api";
import ModifiedBanner from "../components/ModifiedBanner.vue";
import ConseilItemRow from "../components/ConseilItemRow.vue";
import PointItemRow from "../components/PointItemRow.vue";
import StudioPage from "../components/StudioPage.vue";
import SeancePreview from "../components/SeancePreview.vue";
import { programmePropositionLine } from "../home";
import { studioClock } from "../programme";
import { anchorLabel, conseilPath } from "../conseils";
import { itemErrorsFor, itemView, KIND_LABELS, refText, shortDate } from "../propositions";
import { useStudioStore } from "../store";
import { useNoteEditor } from "../useNoteEditor";

const props = defineProps<{ slug: string }>();
const store = useStudioStore();
const router = useRouter();

const note = computed(() => store.state?.propositions.find((p) => p.slug === props.slug));
const path = computed(() => note.value?.path ?? `data/propositions/${props.slug}.md`);
// Lecture seule seulement si la note est invalide ; une erreur d'item laisse la vue active.
const proposition = computed(() => (note.value?.blocking.length ? null : note.value?.proposition));
const itemErrors = computed(() =>
  (note.value?.errors ?? []).filter((e) => !note.value?.blocking.includes(e)),
);
// Erreurs qu'aucune ligne de conseil ne réclame : elles restent dans le bandeau.
const unclaimed = computed(() =>
  conseil.value
    ? itemErrors.value.filter(
        (e) => !conseil.value!.items.some((it) => itemErrorsFor([e], it.id).length),
      )
    : itemErrors.value,
);
const point = computed(() => (proposition.value?.kind === "point" ? proposition.value : null));
const seance = computed(() => (proposition.value?.kind === "seance" ? proposition.value : null));
const variantTitle = computed(() => {
  const of = seance.value?.variantOf;
  if (!of) return null;
  return store.state?.studio.seances.find((s) => s.slug === of)?.title ?? of;
});
const conseil = computed(() => (proposition.value?.kind === "conseil" ? proposition.value : null));
const done = computed(() => proposition.value?.status === "done");
/**
 * Proposition de programme lisible, même avec des erreurs croisées (début passé…) : elles se
 * corrigent dans l'éditeur, le lien reste donc offert tant qu'elle est ouverte.
 */
const programmeP = computed(() =>
  note.value?.proposition?.kind === "programme" ? note.value.proposition : null,
);

const { busy, conflict, message, errors, showFailure, resetErrors } = useNoteEditor({
  creating: ref(false),
  dirty: ref(false),
  describe: (r) => r.error,
});

// Version de la note à l'ouverture, renvoyée à chaque écriture (409 si elle a changé).
const base = ref<string | null>(store.version(path.value));
watch(
  () => store.version(path.value),
  (v) => {
    if (base.value === null) base.value = v;
  },
);
const reload = (): void => {
  base.value = store.version(path.value);
  conflict.value = false;
};

async function write<T>(
  call: (base: string) => Promise<{ ok: true; data: T } | Parameters<typeof showFailure>[0]>,
  onOk: (data: T) => void | Promise<void>,
  onFail?: (res: Parameters<typeof showFailure>[0]) => boolean,
): Promise<void> {
  if (busy.value || base.value === null) return;
  resetErrors();
  busy.value = true;
  try {
    const res = await call(base.value);
    if (!res.ok) {
      if (!onFail?.(res)) showFailure(res);
      return;
    }
    await onOk(res.data);
  } finally {
    busy.value = false;
  }
}

const adopt = (state: Parameters<typeof store.apply>[0]): void => {
  store.apply(state);
  base.value = store.version(path.value);
};

// --- Point ------------------------------------------------------------------------------------

const programme = computed(() =>
  point.value
    ? store.state?.studio.programmes.find((g) => g.slug === point.value!.programme)
    : null,
);
const progress = computed(() => (point.value ? pointProgress(point.value) : null));
const target = computed(() =>
  programme.value ? targetWeek(programme.value, studioClock.today()) : null,
);
const applyLabel = computed(() =>
  target.value?.ok
    ? `Appliquer — prend effet semaine ${target.value.week} (lundi ${shortDate(target.value.monday)})`
    : "Appliquer",
);
const canApply = computed(() => !!progress.value?.canApply && target.value?.ok === true);

const views = computed(() =>
  (point.value?.items ?? []).map((item) => ({
    item,
    view: itemView(item, store.state!.studio, store.state!.journal),
  })),
);

const decide = (item: string, decision: Decision, final?: Dose) =>
  write(
    (b) => decideItem(props.slug, { base: b, item, decision, ...(final ? { final } : {}) }),
    adopt,
  );

const applied = ref<{ week: number; monday: string } | null>(null);
const apply = () =>
  write(
    (b) =>
      applyProposition(props.slug, {
        base: b,
        programmeBase:
          store.version(`data/programmes/${(point.value as PointProposition).programme}.md`) ?? "",
      }),
    (data) => {
      adopt(data.state);
      applied.value = { week: data.week, monday: data.monday };
    },
  );

const close = () => write((b) => closeProposition(props.slug, { base: b }), adopt);

// --- Séance -----------------------------------------------------------------------------------

const warnings = computed(() =>
  seance.value && store.state ? checkSeance(seance.value.seance, store.state.studio.exercises) : [],
);

/** La relecture fine se fait dans l'éditeur de séance ; l'ouvrir n'écrit rien. */
const openInEditor = () =>
  router.push({ name: "studio-proposition-seance", params: { slug: props.slug } });

// --- Conseil ----------------------------------------------------------------------------------

const conseilProg = computed(() => (conseil.value ? conseilProgress(conseil.value) : null));
const conseilRows = computed(() =>
  (conseil.value?.items ?? []).map((item) => {
    const studio = store.state!.studio;
    return {
      item,
      anchor: item.anchor ? anchorLabel(item.anchor, studio) : "",
      targetText:
        item.action === "deactivate"
          ? (studio.conseils.find((c) => c.slug === item.target)?.text ?? "")
          : "",
      refs: item.refs.map((r) => refText(r, store.state!.journal, studio.seances)),
      errors: itemErrorsFor(itemErrors.value, item.id),
    };
  }),
);

const decideConseil = (
  item: string,
  decision: "accepted" | "modified" | "refused",
  final?: string,
) =>
  write(
    (b) =>
      decideItem(props.slug, {
        base: b,
        item,
        decision,
        ...(final !== undefined ? { final } : {}),
      }),
    adopt,
  );

/** Version de chaque note à désactiver (items acceptés) : le serveur refuse (409) si elle a changé. */
const applyConseil = () =>
  write(
    (b) => {
      const bases: Record<string, string> = {};
      for (const it of (conseil.value as ConseilProposition).items) {
        if (it.action === "deactivate" && it.decision === "accepted" && it.target) {
          const p = conseilPath(it.target);
          bases[p] = store.version(p) ?? "";
        }
      }
      return applyProposition(props.slug, { base: b, bases });
    },
    (data) => adopt(data.state),
  );

const asSeance = (): SeanceProposition => seance.value!;
const crumbs = computed(() => [
  { label: "Propositions", to: "/studio/propositions" },
  { label: proposition.value?.summary ?? props.slug },
]);
const title = computed(() => proposition.value?.summary ?? props.slug);
const summary = computed(() =>
  proposition.value
    ? `${shortDate(proposition.value.date)} · ${KIND_LABELS[proposition.value.kind]} · ${done.value ? "traitée" : "ouverte"}`
    : undefined,
);
</script>

<template>
  <StudioPage :crumbs="crumbs" :title="title" :summary="summary">
    <p v-if="!store.state" class="text-sm text-muted-foreground">Chargement…</p>
    <p v-else-if="!note">Proposition « {{ slug }} » introuvable.</p>
    <div v-else-if="!proposition" role="alert" class="border border-destructive p-3">
      <p class="font-medium">{{ note.path }} — proposition invalide, lecture seule</p>
      <ul class="list-disc pl-5 text-sm text-destructive">
        <li v-for="e in note.errors" :key="e">{{ e }}</li>
      </ul>
      <template v-if="programmeP && programmeP.status === 'open'">
        <p class="mt-2 text-sm">{{ programmePropositionLine(programmeP) }}</p>
        <RouterLink
          :to="{ name: 'studio-proposition-programme', params: { slug } }"
          class="text-sm font-semibold underline underline-offset-4"
          data-action="open-programme"
          >Relire dans l'éditeur</RouterLink
        >
      </template>
    </div>

    <template v-else>
      <ModifiedBanner
        :path="path"
        :base="base"
        :conflict="conflict"
        @reload="reload"
        @keep="conflict = false"
      />
      <div v-if="message || errors.length" role="alert" class="border border-destructive p-3">
        <p v-if="message" class="whitespace-pre-line">{{ message }}</p>
        <ul v-if="errors.length" class="list-disc pl-5 text-sm">
          <li v-for="e in errors" :key="e">{{ e }}</li>
        </ul>
      </div>

      <div v-if="unclaimed.length" role="alert" class="border border-destructive p-3">
        <ul class="list-disc pl-5 text-sm text-destructive" data-testid="item-errors">
          <li v-for="e in unclaimed" :key="e">{{ e }}</li>
        </ul>
      </div>

      <p v-if="note.body.trim()" class="whitespace-pre-line text-sm">{{ note.body.trim() }}</p>

      <template v-if="seance">
        <p v-if="variantTitle" class="text-sm text-muted-foreground" data-testid="variant-of">
          Variante légère de {{ variantTitle }}
        </p>
        <SeancePreview
          :proposition="asSeance()"
          :warnings="warnings"
          :journal="store.state.journal"
          :seances="store.state.studio.seances"
        />
        <div v-if="!done" class="flex flex-wrap gap-2">
          <Button type="button" :disabled="busy" data-action="open-editor" @click="openInEditor">
            Ouvrir dans l'éditeur
          </Button>
          <Button
            type="button"
            variant="outline"
            :disabled="busy"
            data-action="refuse"
            @click="close"
          >
            Refuser
          </Button>
        </div>
      </template>

      <template v-else-if="programmeP">
        <p data-testid="programme-line">{{ programmePropositionLine(programmeP) }}</p>
        <RouterLink
          v-if="!done"
          :to="{ name: 'studio-proposition-programme', params: { slug } }"
          class="self-start font-semibold underline underline-offset-4"
          data-action="open-programme"
          >Relire dans l'éditeur</RouterLink
        >
      </template>

      <template v-else-if="conseil">
        <ul class="flex flex-col divide-y divide-border" data-testid="items">
          <ConseilItemRow
            v-for="r in conseilRows"
            :key="r.item.id"
            :item="r.item"
            :anchor="r.anchor"
            :target-text="r.targetText"
            :refs="r.refs"
            :errors="r.errors"
            :locked="done"
            :busy="busy"
            @decide="(d, f) => decideConseil(r.item.id, d, f)"
          />
        </ul>
        <div v-if="!done && conseilProg" class="flex flex-col gap-2">
          <p class="text-sm text-muted-foreground">
            {{ conseilProg.decided }} / {{ conseilProg.total }} décidé(s)
          </p>
          <div class="flex flex-wrap gap-2">
            <Button
              type="button"
              :disabled="busy || !conseilProg.canApply"
              data-action="apply"
              @click="applyConseil"
            >
              Appliquer
            </Button>
            <Button
              v-if="conseilProg.canClose"
              type="button"
              variant="outline"
              :disabled="busy"
              data-action="close"
              @click="close"
            >
              Clore
            </Button>
          </div>
        </div>
      </template>

      <template v-else-if="point">
        <ul class="flex flex-col divide-y divide-border" data-testid="items">
          <PointItemRow
            v-for="v in views"
            :key="v.item.id"
            :item="v.item"
            :view="v.view"
            :locked="done"
            :busy="busy"
            @decide="(d, f) => decide(v.item.id, d, f)"
          />
        </ul>
        <p v-if="applied" role="status" data-testid="applied" class="text-sm">
          Programme mis à jour : prend effet semaine {{ applied.week }} (lundi
          {{ shortDate(applied.monday) }}).
        </p>
        <div v-if="!done && progress" class="flex flex-col gap-2">
          <p class="text-sm text-muted-foreground">
            {{ progress.decided }} / {{ progress.total }} décidé(s)
          </p>
          <p v-if="target && !target.ok" data-testid="target-reason" class="text-sm">
            {{ target.reason }}
          </p>
          <div class="flex flex-wrap gap-2">
            <Button
              v-if="!target || target.ok"
              type="button"
              :disabled="busy || !canApply"
              data-action="apply"
              @click="apply"
            >
              {{ applyLabel }}
            </Button>
            <Button
              v-if="progress.canClose"
              type="button"
              variant="outline"
              :disabled="busy"
              data-action="close"
              @click="close"
            >
              Clore
            </Button>
          </div>
        </div>
      </template>
    </template>
  </StudioPage>
</template>
