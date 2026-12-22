<script setup lang="ts">
import { computed, inject, nextTick, onMounted, reactive, ref, toRaw, watch, type Ref } from "vue";
import { useRouter, type RouteLocationNormalized } from "vue-router";
import { ArrowDown, ArrowUp } from "@lucide/vue";
import { Button } from "@/components/ui/button";
import {
  SEANCE_TYPES,
  type Exercise,
  type SeanceFrontmatter,
  type SeanceType,
} from "../../../domain/schema";
import {
  addPhase,
  addStep,
  allStepIds,
  movePhase,
  moveStep,
  removePhase,
  removeStep,
  stepFromExercise,
  textStep,
} from "../../../domain/seance-edit";
import { DAILY_LABEL } from "../../../domain/day-extras";
import { checkSeance } from "../../../domain/rules";
import { slugify } from "../../../domain/studio-edit";
import { deleteNote, saveNote, saveSeanceDraft, seanceFromProposition } from "../api";
import { keepSeanceDraft, takeSeanceDraft } from "../draft";
import { DOSE_COL } from "../layout";
import { missingImage } from "../exercise";
import { longDate } from "../home";
import {
  programmesUsing,
  sameSeanceForm,
  seancePath,
  seanceChanges,
  seancePayload,
  seanceSlugError,
  splitFieldErrors,
  variantBases,
  variantsOf,
  type SeanceForm,
  type StepForm,
} from "../seance";
import type { PhoneTarget } from "../phone";
import { previewSeance } from "../preview";
import { studioClock } from "../programme";
import { newExercises, seanceUsage } from "../usage";
import { SEANCE_TYPE_LABEL } from "../../lib/seance-icons";
import { useStudioStore } from "../store";
import { useNoteEditor } from "../useNoteEditor";
import ExercisePicker from "../components/ExercisePicker.vue";
import InvalidNote from "../components/InvalidNote.vue";
import ModifiedBanner from "../components/ModifiedBanner.vue";
import RuleWarnings from "../components/RuleWarnings.vue";
import PhonePreview from "../components/PhonePreview.vue";
import SaveBar from "../components/SaveBar.vue";
import StepRow from "../components/StepRow.vue";
import StudioPage from "../components/StudioPage.vue";

/**
 * `slug` nul : création d'une séance (`from` : « Dupliquer », copie de cette séance).
 * `proposition` : séance proposée par le coach (lot 11g, tâche 8).
 */
const props = defineProps<{ slug: string | null; proposition?: string; from?: string }>();

const store = useStudioStore();
const router = useRouter();

let uidCounter = 0;
/** Clé locale par phase (non sérialisée) : l'index ne suit pas la phase quand on la déplace. */
const withUids = (phases: SeanceForm["phases"]): SeanceForm["phases"] =>
  phases.map((p) => (p.uid ? p : { ...p, uid: `phase-${++uidCounter}` }));

const empty = (): SeanceForm => ({
  title: "",
  quick: false,
  daily: false,
  light: false,
  phases: [],
  body: "",
});
/** Proposition de séance relue ici : « Enregistrer » garde le brouillon, « Accepter » la range. */
const proposing = computed(() => props.proposition !== undefined);
const creating = computed(() => props.slug === null && !proposing.value);
const form = reactive<SeanceForm>(empty());
const snapshot = ref<SeanceForm>(empty());
const loaded = ref(false);
const base = ref<string | null>(null);
const slug = ref(props.slug ?? "");
const snapshotSlug = ref(props.slug ?? "");
const slugTouched = ref(false);
/** Étapes dont la dose saisie est invalide (elle n'atteint pas `form`). */
const invalidDoses = reactive(new Set<string>());
/** Texte tapé des doses invalides, par étape puis champ : le détour le rend aux champs. */
const invalidText = reactive<Record<string, Record<string, string>>>({});
const picking = ref<number | null>(null);

const seance = computed(() => store.state?.studio.seances.find((s) => s.slug === props.slug));
const propositionNote = computed(() =>
  proposing.value ? store.state?.propositions.find((n) => n.slug === props.proposition) : undefined,
);
/** Proposition lisible et de séance ; sinon rien à relire ici. */
const proposed = computed(() => {
  const p = propositionNote.value?.blocking.length ? null : propositionNote.value?.proposition;
  return p?.kind === "seance" ? p : null;
});
const proposedDone = computed(() => proposed.value?.status === "done");
/** Note suivie (version, bandeau) : la proposition en relecture, sinon la séance. */
const path = computed(() =>
  proposing.value
    ? (propositionNote.value?.path ?? `data/propositions/${props.proposition}.md`)
    : seancePath(slug.value),
);
const invalid = computed(() =>
  props.slug === null ? undefined : store.state?.invalid.find((i) => i.path === path.value),
);
const exercises = computed(() => store.state?.studio.exercises ?? []);
/** Une image de posture de l'exercice de l'étape manque sur le disque. */
function imageMissing(slug: string | undefined): boolean {
  const e = slug ? exercises.value.find((x) => x.slug === slug) : undefined;
  return !!e && missingImage(store.state?.errors ?? [], e);
}
const usedIn = computed(() =>
  store.state && props.slug ? programmesUsing(store.state.studio, props.slug) : [],
);

/** Exercices encore jamais placés dans une séance enregistrée : marque « Nouveau ». */
const fresh = computed(
  () =>
    new Set(
      store.state
        ? newExercises(toRaw(store.state).studio, toRaw(store.state).propositions).map(
            (n) => n.slug,
          )
        : [],
    ),
);

const plural = (n: number, word: string) => `${n} ${word}${n > 1 ? "s" : ""}`;
const stepCount = computed(() => form.phases.reduce((n, p) => n + p.steps.length, 0));
/** « Séance proposée par le coach le 2 décembre · 6 exercices, dont 2 nouveaux » (formulaire courant). */
const proposedSummary = (date: string): string => {
  const slugs = form.phases.flatMap((p) => p.steps.flatMap((s) => (s.slug ? [s.slug] : [])));
  const count = new Set(slugs.filter((s) => fresh.value.has(s))).size;
  const dont = count > 0 ? `, dont ${count} ${count > 1 ? "nouveaux" : "nouveau"}` : "";
  return `Séance proposée par le coach le ${longDate(date)} · ${plural(stepCount.value, "exercice")}${dont}`;
};
const summary = computed(() => {
  if (proposed.value) return proposedSummary(proposed.value.date);
  const programmes =
    store.state && props.slug
      ? seanceUsage(toRaw(store.state).studio, props.slug).programme.map((p) => p.name)
      : [];
  return [
    form.type ? SEANCE_TYPE_LABEL[form.type] : null,
    plural(form.phases.length, "phase"),
    plural(stepCount.value, "exercice"),
    programmes.length === 1
      ? `dans le programme ${programmes[0]}`
      : programmes.length > 1
        ? `dans les programmes ${programmes.join(", ")}`
        : null,
  ]
    .filter(Boolean)
    .join(" · ");
});
const title = computed(() => (creating.value ? "Nouvelle séance" : form.title || slug.value));
const crumbs = computed(() => [
  proposing.value
    ? { label: "Propositions", to: "/studio/propositions" }
    : { label: "Séances", to: "/studio/seances" },
  { label: title.value },
]);

const bases = computed(() => (store.state ? variantBases(store.state.studio, props.slug) : []));
/** Titres des versions courtes de cette séance : une base ne peut pas devenir version courte. */
const baseOf = computed(() => {
  if (!store.state || !props.slug) return [];
  const seances = store.state.studio.seances;
  return variantsOf(store.state.studio, props.slug).map(
    (v) => seances.find((s) => s.slug === v)?.title ?? v,
  );
});
/** Base absente des choix (note posée à la main, base introuvable) : gardée, montrée telle quelle. */
const strayBase = computed(() =>
  form.variantOf && !bases.value.some((b) => b.slug === form.variantOf) ? form.variantOf : null,
);
/** Ligne repliée de « Plus » : ce qu'il y a dedans, sans l'ouvrir. */
const plusLine = computed(() =>
  [
    `slug ${slug.value || "—"}`,
    `accès rapide : ${form.quick ? "oui" : "non"}`,
    `${DAILY_LABEL.toLowerCase()} : ${form.daily ? "oui" : "non"}`,
    `séance légère : ${form.light ? "oui" : "non"}`,
    ...(baseOf.value.length
      ? [
          `${baseOf.value.length > 1 ? "versions courtes" : "version courte"} : ${baseOf.value.join(", ")}`,
        ]
      : []),
  ].join(" · "),
);
// Vide au select = absent de la note (jamais `type: ""` ni `variantOf: ""`).
const typeField = computed({
  get: () => form.type ?? "",
  set: (v: string) => (form.type = v ? (v as SeanceType) : undefined),
});
const variantField = computed({
  get: () => form.variantOf ?? "",
  set: (v: string) => (form.variantOf = v || undefined),
});

/** Copie hors proxy : les opérations du domaine passent par `structuredClone`. */
const current = (): SeanceForm => structuredClone({ ...toRaw(form), phases: toRaw(form.phases) });

/** Vérifications sur le formulaire courant (saisies non enregistrées) ; jamais bloquantes. */
const warnings = computed(() => checkSeance(seancePayload(form).data, exercises.value));

const dirty = computed(
  () =>
    invalidDoses.size > 0 ||
    slug.value !== snapshotSlug.value ||
    !sameSeanceForm(form, snapshot.value),
);
const changes = computed(() =>
  store.state ? seanceChanges(snapshot.value, form, toRaw(store.state).studio) : [],
);

// --- Aperçu du téléphone -------------------------------------------------------------------

const phoneTarget = inject<Ref<PhoneTarget>>("studioPhoneTarget", ref({ kind: "accueil" }));
// Une séance proposée n'existe pas au téléphone avant d'être acceptée : la cible reste l'accueil.
watch(
  () => props.slug,
  (s) => {
    if (s) phoneTarget.value = { kind: "seance", slug: s };
  },
  { immediate: true },
);
/** Formulaire en cours, avant enregistrement ; étapes en pause retirées comme au téléphone. */
const preview = computed(() =>
  store.state
    ? previewSeance(
        toRaw(store.state).studio,
        { slug: slug.value, notes: form.body, ...seancePayload(form).data },
        studioClock.today(),
        toRaw(store.state).errors,
      )
    : undefined,
);

/** Étape ouverte (dépli) ; une seule à la fois. */
const openStep = ref<string | null>(null);
const root = ref<HTMLElement | null>(null);
const toggleStep = (id: string) => (openStep.value = openStep.value === id ? null : id);

/** Étape touchée dans l'aperçu : sa ligne s'ouvre et prend le focus. */
async function focusStep(id: string): Promise<void> {
  openStep.value = id;
  await nextTick();
  root.value?.querySelector<HTMLElement>(`[data-step-id="${CSS.escape(id)}"]`)?.focus();
}

// --- Détour vers la fiche d'un exercice ----------------------------------------------------

/**
 * Note relue ici (séance, proposition ou séance en création, chemin « _nouvelle »). En création,
 * la clé du brouillon dépend de la séance de départ (`depuis`) : une création vierge ne reprend
 * pas celui d'une copie.
 */
const detour = computed(() =>
  proposing.value
    ? {
        name: "studio-proposition-exercise",
        slug: props.proposition!,
        key: `proposition:${props.proposition}`,
        query: {},
      }
    : props.slug !== null
      ? {
          name: "studio-seance-exercise",
          slug: props.slug,
          key: `seance:${props.slug}`,
          query: {},
        }
      : // `_` n'entre jamais dans un slug : « _nouvelle » désigne la séance en création.
        {
          name: "studio-seance-exercise",
          slug: "_nouvelle",
          key: props.from ? `seance:_nouvelle:${props.from}` : "seance:_nouvelle",
          query: props.from ? { depuis: props.from } : {},
        },
);
/** Le détour ne perd rien (brouillon gardé) : la garde de sortie le laisse passer. */
const isDetour = (to: RouteLocationNormalized): boolean =>
  !!detour.value && to.name === detour.value.name && to.params.slug === detour.value.slug;

/** Seul endroit qui mène à la fiche d'un exercice depuis la séance. */
function openExercise(exo: string, phase: string): Promise<unknown> {
  const d = detour.value;
  if (!d) return router.push({ name: "studio-exercise", params: { slug: exo } });
  if (dirty.value)
    keepSeanceDraft(d.key, {
      form: current(),
      base: base.value,
      slug: slug.value,
      slugTouched: slugTouched.value,
      invalidDoses: [...invalidDoses],
      invalidText: toRaw(invalidText),
    });
  return router.push({
    name: d.name,
    params: { slug: d.slug, exo },
    query: { titre: title.value, phase, ...d.query },
  });
}

/** Retour du détour : le brouillon remplace le formulaire, sauf si la note a changé entre-temps. */
function restoreDraft(): void {
  const draft = detour.value ? takeSeanceDraft(detour.value.key, base.value) : null;
  if (!draft) return;
  Object.assign(form, { ...draft.form, phases: withUids(draft.form.phases) });
  slug.value = draft.slug;
  // Slug tapé à la main : le titre restauré ne doit pas le réécrire (ancien brouillon sans le
  // champ : déduit du titre).
  if (creating.value)
    slugTouched.value = draft.slugTouched ?? draft.slug !== slugify(draft.form.title);
  invalidDoses.clear();
  for (const id of draft.invalidDoses) invalidDoses.add(id);
  clearInvalidText();
  Object.assign(invalidText, draft.invalidText);
}

function clearInvalidText(): void {
  for (const id of Object.keys(invalidText)) delete invalidText[id];
}

/** Compteur de remise à zéro : « Annuler les modifications » remonte les lignes (saisies locales). */
const resetCount = ref(0);
function cancel(): void {
  // Phases du clone, pas `form.phases` relues par le proxy : des étapes proxifiées rendraient le
  // formulaire impossible à copier (`structuredClone`) au prochain enregistrement.
  const s = structuredClone(toRaw(snapshot.value));
  Object.assign(form, { ...s, phases: withUids(s.phases) });
  slug.value = snapshotSlug.value;
  slugTouched.value = false;
  invalidDoses.clear();
  clearInvalidText();
  resetErrors();
  resetCount.value++;
}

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
    res.usedBy?.length
      ? `Suppression refusée : séance placée dans les programmes ${res.usedBy.join(", ")}.`
      : res.error,
  pass: isDetour,
});

function fill(s: SeanceFrontmatter, body: string): void {
  Object.assign(form, {
    title: s.title,
    quick: s.quick === true,
    daily: s.daily === true,
    light: s.light === true,
    type: s.type,
    variantOf: s.variantOf,
    refs: s.refs,
    phases: withUids(structuredClone(toRaw(s).phases)),
    body,
  });
  snapshot.value = current();
  base.value = store.version(path.value);
  conflict.value = false;
  loaded.value = true;
}

/** Remplit le formulaire depuis la note suivie (proposition en relecture, sinon séance). */
function fillFromNote(): void {
  if (proposing.value) {
    const p = proposed.value ? toRaw(proposed.value) : null;
    if (!p) return;
    // `variantOf` de la proposition (hors séance) : celui que le studio écrit.
    fill({ ...p.seance, variantOf: p.variantOf ?? p.seance.variantOf }, "");
    slug.value = p.slug;
  } else if (seance.value) {
    fill(seance.value, seance.value.notes);
  }
  snapshotSlug.value = slug.value;
}

// Même règle que le catalogue : un formulaire intact suit la note ; modifié, le bandeau décide.
watch(
  () => [proposing.value ? proposed.value : seance.value, store.version(path.value)] as const,
  ([s, version]) => {
    if (!s || creating.value) return;
    const first = !loaded.value;
    if (first || (version !== base.value && !dirty.value && !conflict.value)) {
      fillFromNote();
      if (first && loaded.value) restoreDraft();
    }
  },
  { immediate: true },
);

watch(
  () => form.title,
  (title) => {
    if (creating.value && !slugTouched.value) slug.value = slugify(title);
  },
);

// « Dupliquer » : la création part d'une copie, une fois ; rien d'enregistré, le formulaire reste
// modifié (la garde de sortie le protège comme une saisie).
let copied = false;
watch(
  () =>
    creating.value && props.from
      ? store.state?.studio.seances.find((s) => s.slug === props.from)
      : undefined,
  (s) => {
    if (!s || copied) return;
    copied = true;
    const c = structuredClone(toRaw(s));
    Object.assign(form, {
      title: `${c.title} (copie)`,
      quick: c.quick === true,
      daily: c.daily === true,
      light: c.light === true,
      type: c.type,
      variantOf: c.variantOf,
      refs: c.refs,
      phases: withUids(c.phases),
      body: c.notes,
    });
  },
  { immediate: true },
);

// Retour d'un détour pendant la création : le brouillon (clé « _nouvelle[:<depuis>] », sans base)
// revient.
if (creating.value) restoreDraft();

onMounted(() => {
  if (!store.state) void store.load();
});

// --- Édition (opérations pures du domaine) -------------------------------------------------

function edit(op: (s: SeanceFrontmatter) => SeanceFrontmatter): void {
  form.phases = withUids(op({ title: form.title, phases: toRaw(form.phases) }).phases);
}

const ids = () => allStepIds({ title: form.title, phases: toRaw(form.phases) });

function pick(pi: number, e: Exercise): void {
  const step = stepFromExercise(toRaw(e), ids());
  edit((s) => addStep(s, pi, step));
  picking.value = null;
  openStep.value = step.id;
}
function addText(pi: number): void {
  const step = textStep("", ids());
  edit((s) => addStep(s, pi, step));
  openStep.value = step.id;
}
/** Étape entière remplacée à sa place (champs retirés compris). */
function replaceStep(pi: number, si: number, step: StepForm): void {
  const phase = form.phases[pi];
  if (phase) phase.steps[si] = step;
}

function dropPhase(pi: number): void {
  const phase = form.phases[pi];
  if (
    phase?.steps.length &&
    !window.confirm(`Supprimer la phase « ${phase.title} » et ses ${phase.steps.length} étape(s) ?`)
  ) {
    return;
  }
  edit((s) => removePhase(s, pi));
}

function setValid(id: string, valid: boolean): void {
  if (valid) {
    invalidDoses.delete(id);
    delete invalidText[id];
  } else invalidDoses.add(id);
}

function setInvalidText(id: string, text: Record<string, string>): void {
  if (Object.keys(text).length > 0) invalidText[id] = text;
  else delete invalidText[id];
}

// --- Enregistrement ------------------------------------------------------------------------

const slugError = computed(() =>
  seanceSlugError(
    slug.value,
    (store.state?.studio.seances ?? []).map((s) => s.slug),
  ),
);
const split = computed(() => splitFieldErrors(fields.value, form.phases));
const stepErrors = (id: string) => split.value.steps[id] ?? {};
const canSave = computed(
  () =>
    !busy.value &&
    invalidDoses.size === 0 &&
    form.phases.length > 0 &&
    (!creating.value || slugError.value === null),
);
/** « Accepter » écrit `data/seances/<slug>.md` : le slug doit être libre. */
const canAccept = computed(() => canSave.value && !proposedDone.value && slugError.value === null);
/** 409 « existe déjà » à l'acceptation (note illisible au même chemin) : montré sous le slug. */
const slugTaken = ref<string | null>(null);
const plusOpen = ref(false);

const submit = (): Promise<void> => (proposing.value ? saveDraft() : save());

/** Séance du formulaire pour la proposition ; `variantOf` à part, comme dans la note. */
function proposedPayload(): { seance: SeanceFrontmatter; variantOf?: string } {
  const { variantOf, ...seance } = seancePayload(current()).data;
  return variantOf ? { seance, variantOf } : { seance };
}

/** « Enregistrer » d'une proposition : brouillon dans sa note, sans la trancher. */
async function saveDraft(): Promise<void> {
  if (!canSave.value || !dirty.value || proposedDone.value || !props.proposition) return;
  resetErrors();
  busy.value = true;
  try {
    const res = await saveSeanceDraft(props.proposition, {
      base: base.value ?? "",
      ...proposedPayload(),
    });
    if (!res.ok) return showFailure(res);
    store.apply(res.data);
    base.value = store.version(path.value);
    snapshot.value = current();
  } finally {
    busy.value = false;
  }
}

/** « Accepter » : la séance du formulaire entre dans Séances, la proposition est tranchée. */
async function accept(): Promise<void> {
  if (!canAccept.value || !props.proposition) return;
  resetErrors();
  slugTaken.value = null;
  busy.value = true;
  try {
    const res = await seanceFromProposition(props.proposition, {
      base: base.value ?? "",
      slug: slug.value,
      ...proposedPayload(),
    });
    if (!res.ok) {
      if (res.status === 409 && res.error.endsWith("existe déjà")) {
        slugTaken.value = res.error;
        plusOpen.value = true;
        return;
      }
      return showFailure(res);
    }
    store.apply(res.data.state);
    const created = res.data.slug;
    await leave(() => router.push({ name: "studio-seance", params: { slug: created } }));
  } finally {
    busy.value = false;
  }
}

async function save(): Promise<void> {
  if (!canSave.value) return;
  if (!confirmComments(path.value)) return;
  resetErrors();
  busy.value = true;
  try {
    const res = await saveNote({
      kind: "seance",
      slug: slug.value,
      base: creating.value ? null : base.value,
      ...seancePayload(current()),
    });
    if (!res.ok) return showFailure(res);
    store.apply(res.data);
    if (creating.value) {
      await leave(() => router.replace({ name: "studio-seance", params: { slug: slug.value } }));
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
  if (usedIn.value.length > 0) {
    message.value = `Suppression refusée : séance placée dans les programmes ${usedIn.value.join(", ")}.`;
    return;
  }
  if (!window.confirm(`Supprimer la séance « ${form.title} » ?`)) return;
  busy.value = true;
  const res = await deleteNote({ kind: "seance", slug: slug.value, base: base.value ?? "" });
  busy.value = false;
  if (!res.ok) return showFailure(res);
  store.apply(res.data);
  await leave(() => router.push({ name: "studio-seances" }));
}

async function reload(): Promise<void> {
  await store.load();
  loaded.value = false;
  fillFromNote();
}

/** Phase en tours (lot 20) : « Tours » vide = une phase ordinaire. */
const ROUND_FIELDS = [
  { key: "count", label: "Tours" },
  { key: "between", label: "Entre deux exercices (s)" },
  { key: "rest", label: "Entre deux tours (s)" },
] as const;
function setRounds(
  phase: SeanceForm["phases"][number],
  key: (typeof ROUND_FIELDS)[number]["key"],
  value: string,
): void {
  const n = Math.max(0, Math.round(Number(value)) || 0);
  if (key === "count" && n === 0) phase.rounds = undefined;
  else phase.rounds = { ...(phase.rounds ?? { count: 1, between: 15, rest: 60 }), [key]: n };
}
</script>

<template>
  <form id="se-form" ref="root" novalidate @submit.prevent="submit">
    <StudioPage :crumbs="crumbs" :title="title" :summary="creating ? undefined : summary">
      <InvalidNote v-if="invalid && store.state" :note="invalid" :root="store.state.root" />
      <template v-else-if="proposing">
        <p v-if="store.state && !proposed">Proposition « {{ proposition }} » introuvable.</p>
        <p v-else-if="proposedDone">Proposition déjà traitée.</p>
        <p v-else-if="proposed" data-testid="proposition-help">
          « Accepter » enregistre la séance et la range dans Séances ; « Enregistrer » la garde en
          proposition, à finir plus tard.
        </p>
      </template>
      <p v-else-if="!creating && store.state && !seance">Séance « {{ slug }} » introuvable.</p>

      <template v-if="creating || loaded">
        <ModifiedBanner
          v-if="!creating"
          :path="path"
          :base="base"
          :conflict="conflict"
          @reload="reload"
          @keep="conflict = false"
        />

        <div data-testid="identity" class="flex flex-wrap items-end gap-4">
          <div class="flex min-w-64 flex-1 flex-col gap-1">
            <label for="se-title" class="text-sm text-muted-foreground">Nom</label>
            <input
              id="se-title"
              v-model="form.title"
              data-field="title"
              class="rounded-md border border-border bg-background px-2 py-1"
            />
          </div>
          <div class="flex flex-col gap-1">
            <label for="se-type" class="text-sm text-muted-foreground">Type</label>
            <select
              id="se-type"
              v-model="typeField"
              data-field="type"
              class="rounded-md border border-border bg-background px-2 py-1"
            >
              <option value="">—</option>
              <option v-for="t in SEANCE_TYPES" :key="t" :value="t">
                {{ SEANCE_TYPE_LABEL[t] }}
              </option>
            </select>
          </div>
          <div class="flex min-w-56 flex-col gap-1">
            <label for="se-variant" class="text-sm text-muted-foreground">Version courte de</label>
            <select
              id="se-variant"
              v-model="variantField"
              data-field="variantOf"
              :disabled="baseOf.length > 0"
              class="rounded-md border border-border bg-background px-2 py-1 disabled:text-muted-foreground"
            >
              <option value="">Aucune (séance de base)</option>
              <option v-for="b in bases" :key="b.slug" :value="b.slug">{{ b.title }}</option>
              <option v-if="strayBase" :value="strayBase">{{ strayBase }}</option>
            </select>
          </div>
          <p v-if="baseOf.length" class="pb-1 text-sm text-muted-foreground">
            Base de : {{ baseOf.join(", ") }}
          </p>
        </div>
        <p v-if="(creating || proposing) && slug && slugError" class="text-sm text-destructive">
          {{ slugError }}
        </p>

        <details
          data-testid="plus"
          :open="creating || plusOpen"
          class="group rounded-md border border-border px-3 py-2"
        >
          <summary
            class="flex cursor-pointer list-none flex-wrap items-baseline gap-x-3 [&::-webkit-details-marker]:hidden"
          >
            <span class="font-semibold">Plus</span>
            <span class="text-sm text-muted-foreground">{{ plusLine }}</span>
          </summary>
          <div class="flex flex-col gap-4 pt-3">
            <div class="flex flex-wrap items-end gap-4">
              <div class="flex min-w-64 flex-col gap-1">
                <label for="se-slug" class="text-sm text-muted-foreground">
                  Slug (nom du fichier{{
                    creating ? ", figé à la création" : proposing ? ", figé à l'acceptation" : ""
                  }})
                </label>
                <input
                  id="se-slug"
                  v-model="slug"
                  data-field="slug"
                  :readonly="!creating && !proposing"
                  class="rounded-md border border-border bg-background px-2 py-1 read-only:text-muted-foreground"
                  @input="slugTouched = true"
                />
                <p v-if="slugTaken" data-testid="slug-taken" class="text-sm text-destructive">
                  {{ slugTaken }}
                </p>
              </div>
              <label class="flex items-center gap-2 pb-1 text-sm">
                <input
                  v-model="form.quick"
                  type="checkbox"
                  data-field="quick"
                  @change="form.quick && (form.daily = false)"
                />
                Accès rapide
              </label>
              <label class="flex items-center gap-2 pb-1 text-sm">
                <input
                  v-model="form.daily"
                  type="checkbox"
                  data-field="daily"
                  @change="form.daily && (form.quick = false)"
                />
                {{ DAILY_LABEL }} (montrée chaque jour)
              </label>
              <label class="flex items-center gap-2 pb-1 text-sm">
                <input v-model="form.light" type="checkbox" data-field="light" />
                Séance légère (remplacement en cas d'imprévu)
              </label>
            </div>
            <p v-if="!creating && !proposing" class="text-sm text-muted-foreground">
              {{ path }} ·
              {{
                usedIn.length ? `placée dans : ${usedIn.join(", ")}` : "placée dans aucun programme"
              }}
            </p>
            <div v-if="!proposing" class="flex flex-col gap-1">
              <label for="se-body" class="text-sm text-muted-foreground">
                Corps de la note (intention, remarques)
              </label>
              <textarea
                id="se-body"
                v-model="form.body"
                rows="4"
                class="rounded-md border border-border bg-background px-2 py-1"
              />
            </div>
            <Button
              v-if="!creating && !proposing"
              type="button"
              variant="outline"
              class="self-start"
              :disabled="busy"
              data-testid="delete"
              @click="remove"
            >
              Supprimer la séance
            </Button>
          </div>
        </details>

        <section
          v-for="(phase, pi) in form.phases"
          :key="phase.uid"
          class="flex flex-col gap-2"
          data-testid="phase"
        >
          <div class="flex flex-wrap items-center gap-2">
            <input
              :id="`se-phase-${pi}`"
              v-model="phase.title"
              :aria-label="`Phase ${pi + 1}`"
              data-field="phase-title"
              class="min-w-40 rounded-md border border-transparent bg-transparent px-2 py-1 text-lg font-semibold hover:border-border focus:border-border"
            />
            <span data-testid="phase-count" class="text-sm text-muted-foreground">
              {{ plural(phase.steps.length, "exercice") }}
            </span>
            <input
              :value="phase.subtitle ?? ''"
              aria-label="Sous-titre"
              placeholder="Sous-titre"
              data-field="phase-subtitle"
              class="min-w-40 flex-1 rounded-md border border-transparent bg-transparent px-2 py-1 text-sm hover:border-border focus:border-border"
              @input="phase.subtitle = ($event.target as HTMLInputElement).value || undefined"
            />
            <label
              v-for="f in ROUND_FIELDS.filter((x) => x.key === 'count' || phase.rounds)"
              :key="f.key"
              class="flex items-center gap-1 text-sm text-muted-foreground"
            >
              {{ f.label }}
              <input
                type="number"
                :min="f.key === 'count' ? 1 : 0"
                :value="phase.rounds?.[f.key] ?? ''"
                :data-field="`phase-rounds-${f.key}`"
                class="w-16 rounded-md border border-border bg-transparent px-2 py-1 text-foreground"
                @change="setRounds(phase, f.key, ($event.target as HTMLInputElement).value)"
              />
            </label>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              :disabled="pi === 0"
              aria-label="Monter la phase"
              data-action="phase-up"
              @click="edit((s) => movePhase(s, pi, -1))"
            >
              <ArrowUp />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              :disabled="pi === form.phases.length - 1"
              aria-label="Descendre la phase"
              data-action="phase-down"
              @click="edit((s) => movePhase(s, pi, 1))"
            >
              <ArrowDown />
            </Button>
            <Button type="button" variant="ghost" data-action="remove-phase" @click="dropPhase(pi)">
              Supprimer la phase
            </Button>
          </div>
          <ul v-if="split.phases[pi]" class="list-disc pl-5 text-sm text-destructive">
            <li v-for="e in split.phases[pi]" :key="e">{{ e }}</li>
          </ul>
          <RuleWarnings :warnings="warnings" :path="`phase:${pi}`" />

          <div
            v-if="phase.steps.length"
            aria-hidden="true"
            class="grid grid-cols-[2.5rem_minmax(0,1fr)_auto_2.5rem] gap-3 border-b border-border pb-1 text-xs text-muted-foreground"
          >
            <span />
            <span />
            <span
              data-testid="dose-columns"
              class="grid grid-cols-[repeat(6,3.75rem)] gap-1 text-center"
              :class="DOSE_COL"
            >
              <span>Séries</span><span>Rép.</span><span>Tenue (s)</span><span>Repos (s)</span>
              <span>Durée (s)</span><span>Côté</span>
            </span>
            <span />
          </div>
          <p v-else class="text-sm text-muted-foreground">Aucune étape.</p>

          <ol class="flex flex-col">
            <template v-for="(step, si) in phase.steps" :key="`${resetCount}-${step.id}`">
              <StepRow
                :step="step"
                :exercises="exercises"
                :is-new="!!step.slug && fresh.has(step.slug)"
                :open="openStep === step.id"
                :errors="stepErrors(step.id)"
                :image-missing="imageMissing(step.slug)"
                :raw-text="invalidText[step.id]"
                @update:step="replaceStep(pi, si, $event)"
                @toggle="toggleStep(step.id)"
                @up="edit((s) => moveStep(s, step.id, -1))"
                @down="edit((s) => moveStep(s, step.id, 1))"
                @remove="edit((s) => removeStep(s, step.id))"
                @open-exercise="openExercise($event, phase.title)"
                @valid="setValid(step.id, $event)"
                @update:raw-text="setInvalidText(step.id, $event)"
              >
                <RuleWarnings :warnings="warnings" :path="`step:${step.id}`" />
              </StepRow>
            </template>
          </ol>

          <ExercisePicker
            v-if="picking === pi"
            :exercises="exercises"
            @pick="pick(pi, $event)"
            @close="picking = null"
          />
          <div class="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="outline"
              data-action="add-from-catalogue"
              @click="picking = pi"
            >
              Ajouter un exercice
            </Button>
            <Button type="button" variant="ghost" data-action="add-text" @click="addText(pi)">
              Ajouter une étape texte
            </Button>
          </div>
        </section>

        <Button
          type="button"
          variant="outline"
          class="self-start"
          data-action="add-phase"
          @click="edit((s) => addPhase(s, 'Nouvelle phase'))"
        >
          Ajouter une phase
        </Button>
        <p v-if="form.phases.length === 0" class="text-sm text-muted-foreground">
          Une séance a au moins une phase.
        </p>
      </template>

      <template #aside>
        <aside class="sticky top-0 p-6">
          <PhonePreview :seance="preview" :target="phoneTarget" @step="focusStep" />
        </aside>
      </template>

      <template v-if="(creating || loaded) && !proposedDone" #bar>
        <div
          v-if="message || errors.length || split.other.length"
          role="alert"
          class="border border-destructive p-3"
        >
          <p v-if="message" class="whitespace-pre-line">{{ message }}</p>
          <ul v-if="errors.length || split.other.length" class="list-disc pl-5 text-sm">
            <li v-for="e in errors" :key="e">{{ e }}</li>
            <li v-for="[k, v] in split.other" :key="k">{{ k }} : {{ v }}</li>
          </ul>
        </div>
        <SaveBar :dirty="dirty" :changes="changes" :busy="busy" @cancel="cancel">
          <template v-if="proposing" #actions>
            <Button
              type="submit"
              form="se-form"
              variant="outline"
              size="xl"
              :disabled="!canSave || !dirty"
              data-testid="save"
            >
              Enregistrer
            </Button>
            <Button
              type="button"
              variant="default"
              size="xl"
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
              form="se-form"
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
  </form>
</template>
