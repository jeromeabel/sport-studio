<script setup lang="ts">
import { computed, inject, onMounted, reactive, ref, toRaw, watch, type Ref } from "vue";
import { RouterLink, useRoute, useRouter } from "vue-router";
import { Button } from "@/components/ui/button";
import {
  addBlock,
  doseAtBlock,
  nextProgramme,
  removeBlock,
  setBlockWeeks,
  setMain,
} from "../../../domain/programme-edit";
import type { Day, Programme, ProgrammeFrontmatter } from "../../../domain/schema";
import { slugify } from "../../../domain/studio-edit";
import { mondayOf } from "../../../domain/week";
import { addWeeks } from "../../../domain/programme";
import {
  pendingSeances,
  proposedProgramme,
  type SuiteResult,
} from "../../../domain/programme-proposition";
import type { ProgrammeProposition } from "../../../domain/proposition";
import type { Seance } from "../../../domain/schema";
import {
  acceptProgramme,
  closeProposition,
  deleteNote,
  saveNote,
  saveProgrammeDraft,
  type ApiResult,
} from "../api";
import { dayPanelModel } from "../day";
import { programmePropositionLine } from "../home";
import type { PhoneTarget } from "../phone";
import {
  blockRemovalBlocker,
  blockSummary,
  changeTargets,
  formProgramme,
  identityLine,
  mondayOptions,
  programmeForm,
  programmeFrontmatter,
  programmePath,
  programmePayload,
  programmeSlugError,
  programmeSummary,
  rulesLine,
  sameProgrammeForm,
  splitProgrammeErrors,
  type ProgrammeForm,
} from "../programme";
import { useStudioStore } from "../store";
import { useNoteEditor } from "../useNoteEditor";
import { useDayEdit } from "../useDayEdit";
import { useStudioToday } from "../useStudioToday";
import CarryDialog from "../components/CarryDialog.vue";
import BlockEditor from "../components/BlockEditor.vue";
import InvalidNote from "../components/InvalidNote.vue";
import ModifiedBanner from "../components/ModifiedBanner.vue";
import ProgrammeGrid from "../components/ProgrammeGrid.vue";
import ProgrammeReview from "../components/ProgrammeReview.vue";
import { checkProgramme } from "../../../domain/rules";
import RulesEditor from "../components/RulesEditor.vue";
import SaveBar from "../components/SaveBar.vue";
import StudioDayPanel from "../components/StudioDayPanel.vue";
import StudioPage from "../components/StudioPage.vue";
import WeekCoverage from "../components/WeekCoverage.vue";

/**
 * Page d'un programme : grille en tête (un clic ouvre le jour dans le panneau de droite), blocs et
 * changements, puis Identité, Règles et Niveaux repliés. Une seule barre d'enregistrement, celle de
 * la page : le panneau du jour modifie le formulaire, rien n'est écrit avant « Enregistrer ».
 * `slug` nul : création (de rien, ou à la suite de `?suite=<slug>`).
 * `proposition` : relecture d'une proposition de programme du coach (lot 12b) ; le formulaire est le
 * programme tel qu'il serait écrit, « Enregistrer » garde le brouillon, « Accepter » l'écrit.
 */
const props = defineProps<{ slug: string | null; proposition?: string }>();

const store = useStudioStore();
const route = useRoute();
const router = useRouter();
const phoneTarget = inject<Ref<PhoneTarget>>("studioPhoneTarget", ref({ kind: "accueil" }));
const today = useStudioToday();

const empty = (): ProgrammeForm => ({
  name: "",
  start: addWeeks(mondayOf(today.value), 1),
  goal: "",
  rules: [],
  blocks: [{ weeks: 1, days: {}, changes: [] }],
  tests: [],
  body: "",
});
/** Relecture d'une proposition : ni création, ni programme existant ouvert. */
const proposing = computed(() => props.proposition !== undefined);
const creating = computed(() => props.slug === null && !proposing.value);
const form = reactive<ProgrammeForm>(empty());
const snapshot = ref<ProgrammeForm>(empty());
const loaded = ref(false);
const base = ref<string | null>(null);
const slug = ref(props.slug ?? "");
const slugTouched = ref(false);
/** Remonte les éditeurs de bloc quand les index bougent (suppression d'un bloc). */
const gen = ref(0);
/** Saisies invalides (semaines d'un bloc, doses de changes) : elles n'atteignent pas `form`. */
const invalid = reactive(new Set<string>());

// Copie brute : le domaine passe par `structuredClone`, que les proxys Vue refusent.
const studio = computed(() => (store.state ? toRaw(store.state).studio : null));
const propositionNote = computed(() =>
  proposing.value ? store.state?.propositions.find((n) => n.slug === props.proposition) : undefined,
);
/**
 * Proposition de programme lisible. Ses erreurs croisées (bloquantes) ne ferment pas la relecture :
 * certaines se corrigent ici (début passé) ; le serveur refait les contrôles sur le brouillon.
 */
const proposed = computed((): ProgrammeProposition | null => {
  const p = propositionNote.value?.proposition;
  return p?.kind === "programme" ? toRaw(p) : null;
});
const proposedDone = computed(() => proposed.value?.status === "done");
/** Suite : seuls les blocs proposés s'éditent et partent au serveur ; complet : tout le programme. */
const isSuite = computed(() => !!proposed.value && !proposed.value.complet);
const review = computed((): SuiteResult | null =>
  proposed.value && studio.value
    ? proposedProgramme(proposed.value, studio.value, today.value)
    : null,
);
/**
 * Relevé au remplissage du formulaire : blocs gardés, première semaine proposée, version du
 * programme visé (suite). Ni le rechargement du studio ni le passage d'une semaine ne les bougent
 * tant que le formulaire n'est pas rempli à nouveau : le serveur refuse (409) un programme changé.
 */
const filled = ref<{ kept: number; fromWeek: number; programmeBase: string | null } | null>(null);
/** Blocs gardés (semaines commencées) en tête du formulaire : lecture seule. */
const kept = computed(() => filled.value?.kept ?? 0);
/** Version du programme visé par une suite (rien pour un programme complet). */
const targetVersion = computed(() =>
  proposed.value && !proposed.value.complet
    ? store.version(programmePath(proposed.value.programme))
    : null,
);
const pending = computed(() =>
  proposed.value && store.state && studio.value
    ? pendingSeances(proposed.value, toRaw(store.state).propositions, studio.value)
    : [],
);
/** Erreurs croisées de la note enregistrée, sans le chemin en tête. */
const reviewErrors = computed(() => {
  const n = propositionNote.value;
  return n ? n.blocking.map((e) => e.replace(`${n.path} : `, "")) : [];
});
/** Séances du studio, plus les séances citées par la proposition pas encore acceptées. */
const seances = computed((): Seance[] => {
  const own = studio.value?.seances ?? [];
  if (!proposed.value || !store.state) return own;
  const cited = proposed.value.seances.flatMap((id): Seance[] => {
    const p = toRaw(store.state!).propositions.find((n) => n.slug === id)?.proposition;
    if (p?.kind !== "seance" || own.some((s) => s.slug === p.slug)) return [];
    return [{ ...p.seance, slug: p.slug, notes: "" }];
  });
  return [...own, ...cited];
});
const programme = computed(() => studio.value?.programmes.find((p) => p.slug === props.slug));
const suite = computed(() =>
  creating.value && typeof route.query.suite === "string"
    ? studio.value?.programmes.find((p) => p.slug === route.query.suite)
    : undefined,
);
/** Note suivie (version, bandeau) : la proposition en relecture, sinon le programme. */
const path = computed(() =>
  proposing.value
    ? (propositionNote.value?.path ?? `data/propositions/${props.proposition}.md`)
    : programmePath(slug.value),
);
const invalidNote = computed(() =>
  props.slug === null ? undefined : store.state?.invalid.find((i) => i.path === path.value),
);
const targets = computed(() => changeTargets(seances.value));
const starts = computed(() => mondayOptions(today.value, form.start));

const current = (): ProgrammeForm => programmeForm(programmeFrontmatter(form), form.body);
const frontmatter = (): ProgrammeFrontmatter => programmeFrontmatter(form);
const exercises = computed(() => studio.value?.exercises ?? []);
/** Vérifications sur le formulaire courant (saisies non enregistrées) ; jamais bloquantes. */
const warnings = computed(() => checkProgramme(frontmatter(), seances.value, exercises.value));
const totalWeeks = computed(() => form.blocks.reduce((n, b) => n + b.weeks, 0));
const preview = computed<Programme>(() => formProgramme(form, slug.value));
const summary = computed(() =>
  proposed.value
    ? programmePropositionLine(proposed.value)
    : programmeSummary({ start: form.start, weeks: totalWeeks.value, goal: form.goal }),
);
const identity = computed(() =>
  identityLine({ name: form.name, start: form.start, weeks: totalWeeks.value, goal: form.goal }),
);
const heading = computed(() => {
  if (proposing.value) return form.name || proposed.value?.programme || props.proposition!;
  if (!creating.value) return form.name || slug.value;
  return suite.value ? `Nouveau à la suite de ${suite.value.name}` : "Nouveau programme";
});
const crumbs = computed(() => [
  proposing.value
    ? { label: "Propositions", to: "/studio/propositions" }
    : { label: "Programmes", to: { name: "studio-programmes" } },
  { label: heading.value },
]);
/** Formulaire visible : création, programme chargé, ou relecture d'une proposition ouverte. */
const shown = computed(
  () => creating.value || loaded.value || (!!proposed.value && !proposedDone.value),
);
/** Suite d'un programme en relecture : identité et règles restent celles du programme visé. */
const lockedIdentity = computed(() => proposing.value && isSuite.value);
const dirty = computed(() => invalid.size > 0 || !sameProgrammeForm(form, snapshot.value));

const {
  busy,
  conflict,
  message,
  errors,
  fields,
  resetErrors,
  showFailure,
  confirmComments,
  leave,
} = useNoteEditor({
  creating,
  dirty,
  describe: (res) =>
    // `error` = `errors.join("\n")` : une liste non vide suffit, sous un titre court.
    res.errors?.length ? "Enregistrement refusé :" : res.error,
});

function fill(p: Programme): void {
  Object.assign(form, programmeForm(p, p.notes));
  snapshot.value = current();
  base.value = store.version(path.value);
  conflict.value = false;
  loaded.value = true;
}

// Même règle que le catalogue : un formulaire intact suit la note ; modifié, le bandeau décide.
watch(
  () => [programme.value, store.version(path.value)] as const,
  ([p, version]) => {
    if (!p || creating.value) return;
    if (!loaded.value || (version !== base.value && !dirty.value && !conflict.value)) fill(p);
  },
  { immediate: true },
);

/** Remplit le formulaire avec le programme tel qu'il serait écrit à l'acceptation. */
function fillReview(): void {
  const p = proposed.value;
  const r = review.value;
  if (!p || !r?.ok) return;
  const body = p.complet
    ? ""
    : (studio.value?.programmes.find((g) => g.slug === p.programme)?.notes ?? "");
  Object.assign(form, programmeForm(r.programme, body));
  slug.value = p.programme;
  filled.value = {
    kept: r.kept,
    fromWeek: r.fromWeek,
    programmeBase: p.complet ? null : (targetVersion.value ?? null),
  };
  snapshot.value = current();
  base.value = store.version(path.value);
  conflict.value = false;
  loaded.value = true;
}

// Un formulaire intact suit aussi le programme visé (suite) ; modifié, l'ancienne version part et
// le serveur répond 409.
watch(
  () => [proposed.value, review.value?.ok, store.version(path.value), targetVersion.value] as const,
  ([p, ok, version, target]) => {
    if (!p || !ok) return;
    const moved = version !== base.value || target !== (filled.value?.programmeBase ?? null);
    if (!loaded.value || (moved && !dirty.value && !conflict.value)) fillReview();
  },
  { immediate: true },
);

// Création à la suite de X : lundi qui suit la fin de X, un bloc = dernier bloc de X.
watch(
  suite,
  (from) => {
    if (!from || loaded.value) return;
    Object.assign(form, programmeForm(nextProgramme(from, `${from.name}, suite`), ""));
    loaded.value = true;
  },
  { immediate: true },
);

watch(
  () => form.name,
  (name) => {
    if (creating.value && !slugTouched.value) slug.value = slugify(name);
  },
  { immediate: true },
);

onMounted(() => {
  if (!store.state) void store.load();
});

// --- Édition -------------------------------------------------------------------------------

function edit(op: (p: ProgrammeFrontmatter) => ProgrammeFrontmatter): void {
  const next = op(frontmatter());
  form.blocks = next.blocks;
  form.tests = next.tests ?? [];
}

/** Raison de refuser la suppression, par bloc : calculée une fois par bloc, pas par usage. */
const removalBlockers = computed(() =>
  form.blocks.map((_, bi) => blockRemovalBlocker(form.blocks, bi)),
);

function dropBlock(bi: number): void {
  if (removalBlockers.value[bi]) return;
  const b = form.blocks[bi]!;
  const filled = Object.keys(b.days).length > 0 || b.changes.length > 0;
  if (filled && !window.confirm(`Supprimer le bloc ${bi + 1} ?`)) return;
  edit((p) => removeBlock(p, bi));
  invalid.clear();
  gen.value++;
}

function setWeeks(bi: number, raw: string): void {
  const n = Number(raw);
  const key = `${gen.value}:weeks:${bi}`;
  if (!Number.isInteger(n) || n < 1) {
    invalid.add(key);
    return;
  }
  invalid.delete(key);
  // Les blocs restent en place (la saisie garde le focus) ; seuls les tests suivent leurs blocs.
  form.tests = setBlockWeeks(frontmatter(), bi, n).tests ?? [];
  form.blocks[bi]!.weeks = n;
}

function setValid(key: string, valid: boolean): void {
  if (valid) invalid.delete(key);
  else invalid.add(key);
}

const prefill = (bi: number) => (seance: string, step: string) =>
  doseAtBlock(frontmatter(), seances.value, bi - 1, seance, step);

// --- Enregistrement ------------------------------------------------------------------------

const slugError = computed(() =>
  programmeSlugError(
    slug.value,
    (studio.value?.programmes ?? []).map((p) => p.slug),
  ),
);
const split = computed(() => splitProgrammeErrors(fields.value));
const canSave = computed(
  () =>
    !busy.value &&
    invalid.size === 0 &&
    form.name.trim() !== "" &&
    (!creating.value || slugError.value === null),
);

/** « Accepter » : séances citées toutes au studio, programme calculable, proposition ouverte. */
const canAccept = computed(
  () =>
    canSave.value &&
    loaded.value &&
    !proposedDone.value &&
    pending.value.length === 0 &&
    review.value?.ok === true,
);

const submit = (): Promise<void> => (proposing.value ? saveDraft() : save());

/** Ce que la proposition reçoit : le programme entier (complet) ou les blocs proposés (suite). */
function draftPayload() {
  const fm = frontmatter();
  if (!isSuite.value) return { complet: fm };
  const from = (filled.value?.fromWeek ?? 1) - 1;
  const tests = (fm.tests ?? []).filter((t) => t.week > from);
  return { blocks: fm.blocks.slice(kept.value), ...(tests.length > 0 && { tests }) };
}

/** Écriture sur la proposition : 409 du programme visé → message (le bandeau suit la proposition). */
async function write<T>(
  call: (base: string) => Promise<ApiResult<T>>,
  onOk: (data: T) => Promise<void> | void,
): Promise<void> {
  resetErrors();
  busy.value = true;
  try {
    const res = await call(base.value ?? store.version(path.value) ?? "");
    if (!res.ok) {
      if (res.status === 409 && res.error.startsWith("data/programmes/")) {
        message.value = res.error;
        // Bandeau « Recharger » : le formulaire relève alors la nouvelle version du programme.
        conflict.value = true;
        void store.load();
        return;
      }
      return showFailure(res);
    }
    await onOk(res.data);
  } finally {
    busy.value = false;
  }
}

/** « Enregistrer » d'une proposition : brouillon dans sa note, sans la trancher. */
async function saveDraft(): Promise<void> {
  if (!canSave.value || !dirty.value || proposedDone.value || !props.proposition) return;
  const id = props.proposition;
  await write(
    (b) => saveProgrammeDraft(id, { base: b, ...draftPayload() }),
    (state) => {
      store.apply(state);
      base.value = store.version(path.value);
      snapshot.value = current();
    },
  );
}

/** « Accepter » : le programme est écrit, la proposition tranchée. */
async function accept(): Promise<void> {
  if (!canAccept.value || !props.proposition || !proposed.value) return;
  const id = props.proposition;
  const programmeBase = isSuite.value ? { programmeBase: filled.value?.programmeBase ?? "" } : {};
  await write(
    (b) => acceptProgramme(id, { base: b, ...programmeBase, ...draftPayload() }),
    async (data) => {
      store.apply(data.state);
      await leave(() => router.push({ name: "studio-programme", params: { slug: data.slug } }));
    },
  );
}

/** « Refuser » : la proposition est close, rien n'est écrit au programme. */
async function refuse(): Promise<void> {
  if (busy.value || !props.proposition) return;
  const id = props.proposition;
  await write(
    (b) => closeProposition(id, { base: b }),
    async (state) => {
      store.apply(state);
      await leave(() => router.push({ name: "studio-propositions" }));
    },
  );
}

async function save(): Promise<void> {
  if (!canSave.value) return;
  if (!confirmComments(path.value)) return;
  resetErrors();
  busy.value = true;
  try {
    const res = await saveNote({
      kind: "programme",
      slug: slug.value,
      base: creating.value ? null : base.value,
      ...programmePayload(form),
    });
    if (!res.ok) return showFailure(res);
    store.apply(res.data);
    if (creating.value) {
      await leave(() => router.replace({ name: "studio-programme", params: { slug: slug.value } }));
      return;
    }
    base.value = store.version(path.value);
    snapshot.value = current();
  } finally {
    busy.value = false;
  }
}

async function remove(): Promise<void> {
  resetErrors();
  if (!window.confirm(`Supprimer le programme « ${form.name} » ?`)) return;
  busy.value = true;
  const res = await deleteNote({ kind: "programme", slug: slug.value, base: base.value ?? "" });
  busy.value = false;
  if (!res.ok) return showFailure(res);
  store.apply(res.data);
  await leave(() => router.push({ name: "studio-programmes" }));
}

async function reload(): Promise<void> {
  await store.load();
  loaded.value = false;
  invalid.clear();
  gen.value++;
  if (proposing.value) fillReview();
  else if (programme.value) fill(programme.value);
}

const setDays = (bi: number, days: ProgrammeForm["blocks"][number]["days"]) =>
  (form.blocks[bi]!.days = days);
const main = (bi: number, day: Day, i: number) => edit((p) => setMain(p, bi, day, i));

// --- Panneau du jour -----------------------------------------------------------------------

/**
 * Aujourd'hui ouvert d'office s'il tombe dans le programme, une fois le programme chargé (adresse
 * tapée : l'état arrive après le montage) ; changer de jour garde les saisies.
 */
const {
  openDate,
  panel,
  setMain: setDayMainItem,
  addOptional,
  removeOptional,
  setNote,
} = useDayEdit({
  programme: () => preview.value,
  seances: () => seances.value,
  blocks: () => form.blocks,
  today,
  dirty,
  phoneTarget,
  ready: () => (creating.value || loaded.value ? preview.value : null),
  canOpen: (date) => dayPanelModel(preview.value, seances.value, date, date) !== null,
});
const openSeance = (s: string) => void router.push(`/studio/seances/${s}`);

function cancel(): void {
  Object.assign(form, structuredClone(toRaw(snapshot.value)));
  invalid.clear();
  gen.value++;
  resetErrors();
}
</script>

<template>
  <StudioPage :crumbs="crumbs" :title="heading" :summary="shown ? summary : undefined">
    <template v-if="!proposing" #head>
      <RouterLink
        :to="{ name: 'studio-programmes' }"
        class="text-sm font-semibold underline underline-offset-4"
      >
        Autres programmes
      </RouterLink>
    </template>

    <template v-if="proposing">
      <p v-if="store.state && !proposed">Proposition « {{ proposition }} » introuvable.</p>
      <p v-else-if="proposedDone">Proposition déjà traitée.</p>
      <ProgrammeReview
        v-else-if="proposed"
        :proposition="proposed"
        :pending="pending"
        :failure="review && !review.ok ? review.reason : null"
        :errors="reviewErrors"
        :busy="busy"
        @refuse="refuse"
      />
    </template>
    <InvalidNote
      v-else-if="invalidNote && store.state"
      :note="invalidNote"
      :root="store.state.root"
    />
    <p v-else-if="!creating && store.state && !programme">Programme « {{ slug }} » introuvable.</p>
    <p v-else-if="creating && route.query.suite && store.state && !suite">
      Programme « {{ route.query.suite }} » introuvable.
    </p>

    <form
      v-if="creating || loaded"
      id="pr-form"
      class="flex flex-col gap-6"
      novalidate
      @submit.prevent="submit"
    >
      <ModifiedBanner
        v-if="!creating"
        :path="path"
        :base="base"
        :conflict="conflict"
        @reload="reload"
        @keep="conflict = false"
      />

      <ProgrammeGrid
        :programme="preview"
        :seances="seances"
        :today="today"
        :open="openDate ?? undefined"
        :from-week="filled?.fromWeek"
        @open="openDate = $event"
      />

      <WeekCoverage
        :programme="preview"
        :seances="seances"
        :exercises="exercises"
        :today="today"
        :block="panel?.blockIndex"
      />

      <section class="flex flex-col gap-3" data-testid="blocks" aria-labelledby="pr-blocks">
        <div class="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="pr-blocks" class="text-lg font-semibold">Blocs et changements</h2>
          <p class="text-sm" data-testid="total-weeks">
            Semaines : <strong>{{ totalWeeks }}</strong> (somme des blocs)
          </p>
        </div>
        <p class="text-sm text-muted-foreground">
          La séance est la base ; chaque bloc s'ajoute au précédent.
        </p>
        <BlockEditor
          v-for="(b, bi) in form.blocks"
          :key="`${gen}-${bi}`"
          :block="b"
          :index="bi"
          :summary="blockSummary(form.blocks, bi)"
          :open="creating || panel?.blockIndex === bi"
          :seances="seances"
          :warnings="warnings"
          :targets="targets"
          :prefill="prefill(bi)"
          :weeks-invalid="invalid.has(`${gen}:weeks:${bi}`)"
          :removal-blocker="removalBlockers[bi] ?? null"
          :errors="split.blocks[bi]"
          :readonly="proposing && bi < kept"
          @weeks="setWeeks(bi, $event)"
          @remove="dropBlock(bi)"
          @update:days="setDays(bi, $event)"
          @update:changes="b.changes = $event"
          @main="(day, i) => main(bi, day, i)"
          @valid="setValid(`${gen}:changes:${bi}`, $event)"
        />
        <Button
          type="button"
          variant="outline"
          class="self-start"
          data-action="add-block"
          @click="edit(addBlock)"
        >
          Ajouter un bloc
        </Button>
      </section>

      <details
        data-fold
        :open="creating || Object.keys(split.fields).length > 0"
        class="rounded-md border border-border px-3 py-2"
      >
        <summary class="flex min-h-10 cursor-pointer flex-wrap items-baseline gap-x-3">
          <span class="font-semibold">Identité</span>{{ " " }}
          <span class="text-sm text-muted-foreground">{{ identity }}</span>
        </summary>
        <fieldset :disabled="lockedIdentity" class="flex min-w-0 flex-col gap-4 pt-3">
          <p v-if="lockedIdentity" class="text-sm text-muted-foreground">
            Suite d'un programme : identité gardée, seuls les blocs proposés changent.
          </p>
          <div class="flex flex-wrap items-end gap-4">
            <div class="flex min-w-64 flex-1 flex-col gap-1">
              <label for="pr-name" class="text-sm text-muted-foreground">Nom</label>
              <input
                id="pr-name"
                v-model="form.name"
                data-field="name"
                class="rounded-md border border-border bg-background px-2 py-1"
              />
            </div>
            <div class="flex min-w-64 flex-col gap-1">
              <label for="pr-slug" class="text-sm text-muted-foreground">
                Slug (nom du fichier{{ creating ? ", figé à la création" : "" }})
              </label>
              <input
                id="pr-slug"
                v-model="slug"
                data-field="slug"
                :readonly="!creating"
                class="rounded-md border border-border bg-background px-2 py-1 read-only:text-muted-foreground"
                @input="slugTouched = true"
              />
            </div>
            <div class="flex flex-col gap-1">
              <label for="pr-start" class="text-sm text-muted-foreground">Début (un lundi)</label>
              <select
                id="pr-start"
                v-model="form.start"
                data-field="start"
                class="rounded-md border border-border bg-background px-2 py-1"
              >
                <option v-for="o in starts" :key="o.value" :value="o.value">{{ o.label }}</option>
              </select>
            </div>
          </div>
          <p v-if="creating && slug && slugError" class="text-sm text-destructive">
            {{ slugError }}
          </p>
          <ul
            v-if="Object.keys(split.fields).length"
            class="list-disc pl-5 text-sm text-destructive"
          >
            <li v-for="(v, k) in split.fields" :key="k">{{ k }} : {{ v }}</li>
          </ul>
          <p v-if="!creating && !proposing" class="text-sm text-muted-foreground">{{ path }}</p>
          <div class="flex flex-col gap-1">
            <label for="pr-goal" class="text-sm text-muted-foreground">Objectif</label>
            <input
              id="pr-goal"
              v-model="form.goal"
              data-field="goal"
              class="rounded-md border border-border bg-background px-2 py-1"
            />
          </div>
          <div class="flex flex-col gap-1">
            <label for="pr-body" class="text-sm text-muted-foreground">Corps de la note</label>
            <textarea
              id="pr-body"
              v-model="form.body"
              rows="4"
              :disabled="proposing"
              class="rounded-md border border-border bg-background px-2 py-1"
            />
          </div>
          <Button
            v-if="!creating && !proposing"
            type="button"
            variant="destructive"
            class="self-start"
            :disabled="busy"
            data-testid="delete"
            @click="remove"
          >
            Supprimer le programme
          </Button>
        </fieldset>
      </details>

      <details data-fold class="rounded-md border border-border px-3 py-2">
        <summary class="flex min-h-10 cursor-pointer flex-wrap items-baseline gap-x-3">
          <span class="font-semibold">Règles</span>{{ " " }}
          <span class="text-sm text-muted-foreground">{{ rulesLine(form.rules) }}</span>
        </summary>
        <fieldset :disabled="lockedIdentity" class="min-w-0 pt-3">
          <RulesEditor v-model="form.rules" />
        </fieldset>
      </details>

      <details v-if="!proposing" data-fold class="rounded-md border border-border px-3 py-2">
        <summary class="flex min-h-10 cursor-pointer flex-wrap items-baseline gap-x-3">
          <span class="font-semibold">Niveaux</span>{{ " " }}
          <span class="text-sm text-muted-foreground">
            report des niveaux d'un programme à l'autre
          </span>
        </summary>
        <div class="pt-3">
          <CarryDialog
            v-if="!creating && programme"
            :slug="programme.slug"
            :blocked="dirty ? 'Enregistrer d\'abord le programme' : null"
          />
          <CarryDialog v-else-if="suite" :slug="suite.slug" />
          <p v-else class="text-sm text-muted-foreground">Enregistrer d'abord le programme.</p>
        </div>
      </details>
    </form>

    <template v-if="creating || loaded" #aside>
      <StudioDayPanel
        v-if="panel"
        :key="openDate ?? ''"
        :model="panel"
        :seances="seances"
        :readonly="proposing && panel.blockIndex < kept"
        @close="openDate = null"
        @set-main="setDayMainItem"
        @add-optional="addOptional"
        @remove-optional="removeOptional"
        @set-note="setNote"
        @open-seance="openSeance"
      />
      <p v-else class="p-4 text-sm text-muted-foreground">
        Cliquer un jour de la grille pour l'ouvrir ici.
      </p>
    </template>

    <template v-if="shown" #bar>
      <div
        v-if="message || errors.length || split.other.length"
        role="alert"
        data-testid="save-errors"
        class="border border-destructive p-3"
      >
        <p v-if="message" class="whitespace-pre-line">{{ message }}</p>
        <ul v-if="errors.length || split.other.length" class="list-disc pl-5 text-sm">
          <li v-for="e in errors" :key="e">{{ e }}</li>
          <li v-for="[k, v] in split.other" :key="k">{{ k }} : {{ v }}</li>
        </ul>
      </div>
      <SaveBar
        :dirty="!creating && dirty"
        :changes="[]"
        :busy="busy"
        :clean-label="creating ? 'Nouveau programme' : 'Aucune modification'"
        @cancel="cancel"
      >
        <template v-if="proposing" #actions>
          <Button
            type="submit"
            form="pr-form"
            size="xl"
            variant="outline"
            :disabled="!canSave || !dirty || !loaded || proposedDone"
            data-testid="save"
          >
            Enregistrer
          </Button>
          <Button
            type="button"
            size="xl"
            variant="default"
            :disabled="!canAccept"
            data-testid="accept"
            @click="accept"
          >
            Accepter
          </Button>
        </template>
        <template v-else #actions>
          <Button
            type="submit"
            form="pr-form"
            size="xl"
            :disabled="!canSave || (!creating && !dirty)"
            data-testid="save"
          >
            {{ creating ? "Créer" : "Enregistrer" }}
          </Button>
        </template>
      </SaveBar>
    </template>
  </StudioPage>
</template>
