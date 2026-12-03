<script setup lang="ts">
import { computed, inject, nextTick, onMounted, reactive, ref, toRaw, watch, type Ref } from "vue";
import { useRouter } from "vue-router";
import { ArrowDown, ArrowUp } from "@lucide/vue";
import { Button } from "@/components/ui/button";
import {
  SEANCE_TYPES,
  type Exercise,
  type Seance,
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
import { checkSeance } from "../../../domain/rules";
import { slugify } from "../../../domain/studio-edit";
import { deleteNote, saveNote } from "../api";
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

/** `slug` nul : création d'une séance. `proposition` : séance proposée par le coach (lot 11g, tâche 8). */
const props = defineProps<{ slug: string | null; proposition?: string }>();

const store = useStudioStore();
const router = useRouter();

let uidCounter = 0;
/** Clé locale par phase (non sérialisée) : l'index ne suit pas la phase quand on la déplace. */
const withUids = (phases: SeanceForm["phases"]): SeanceForm["phases"] =>
  phases.map((p) => (p.uid ? p : { ...p, uid: `phase-${++uidCounter}` }));

const empty = (): SeanceForm => ({ title: "", quick: false, light: false, phases: [], body: "" });
const creating = computed(() => props.slug === null);
const form = reactive<SeanceForm>(empty());
const snapshot = ref<SeanceForm>(empty());
const loaded = ref(false);
const base = ref<string | null>(null);
const slug = ref(props.slug ?? "");
const slugTouched = ref(false);
/** Étapes dont la dose saisie est invalide (elle n'atteint pas `form`). */
const invalidDoses = reactive(new Set<string>());
const picking = ref<number | null>(null);

const seance = computed(() => store.state?.studio.seances.find((s) => s.slug === props.slug));
const path = computed(() => seancePath(slug.value));
const invalid = computed(() =>
  props.slug === null ? undefined : store.state?.invalid.find((i) => i.path === path.value),
);
const exercises = computed(() => store.state?.studio.exercises ?? []);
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
const summary = computed(() => {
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
  { label: "Séances", to: "/studio/seances" },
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

const dirty = computed(() => invalidDoses.size > 0 || !sameSeanceForm(form, snapshot.value));
const changes = computed(() =>
  store.state ? seanceChanges(snapshot.value, form, toRaw(store.state).studio) : [],
);

// --- Aperçu du téléphone -------------------------------------------------------------------

const phoneTarget = inject<Ref<PhoneTarget>>("studioPhoneTarget", ref({ kind: "accueil" }));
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

/** Seul endroit qui mène à la fiche d'un exercice depuis la séance. */
const openExercise = (s: string) => router.push({ name: "studio-exercise", params: { slug: s } });

/** Compteur de remise à zéro : « Annuler les modifications » remonte les lignes (saisies locales). */
const resetCount = ref(0);
function cancel(): void {
  Object.assign(form, structuredClone(toRaw(snapshot.value)));
  form.phases = withUids(form.phases);
  invalidDoses.clear();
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
});

function fill(s: Seance): void {
  Object.assign(form, {
    title: s.title,
    quick: s.quick === true,
    light: s.light === true,
    type: s.type,
    variantOf: s.variantOf,
    phases: withUids(structuredClone(toRaw(s).phases)),
    body: s.notes,
  });
  snapshot.value = current();
  base.value = store.version(path.value);
  conflict.value = false;
  loaded.value = true;
}

// Même règle que le catalogue : un formulaire intact suit la note ; modifié, le bandeau décide.
watch(
  () => [seance.value, store.version(path.value)] as const,
  ([s, version]) => {
    if (!s || creating.value) return;
    if (!loaded.value || (version !== base.value && !dirty.value && !conflict.value)) fill(s);
  },
  { immediate: true },
);

watch(
  () => form.title,
  (title) => {
    if (creating.value && !slugTouched.value) slug.value = slugify(title);
  },
);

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
  if (valid) invalidDoses.delete(id);
  else invalidDoses.add(id);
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
  if (seance.value) fill(seance.value);
}
</script>

<template>
  <form id="se-form" ref="root" novalidate @submit.prevent="save">
    <StudioPage :crumbs="crumbs" :title="title" :summary="creating ? undefined : summary">
      <InvalidNote v-if="invalid && store.state" :note="invalid" :root="store.state.root" />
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
              <option value="">—</option>
              <option v-for="b in bases" :key="b.slug" :value="b.slug">{{ b.title }}</option>
              <option v-if="strayBase" :value="strayBase">{{ strayBase }}</option>
            </select>
          </div>
          <p v-if="baseOf.length" class="pb-1 text-sm text-muted-foreground">
            Base de : {{ baseOf.join(", ") }}
          </p>
        </div>
        <p v-if="creating && slug && slugError" class="text-sm text-destructive">
          {{ slugError }}
        </p>

        <details
          data-testid="plus"
          :open="creating"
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
                  Slug (nom du fichier{{ creating ? ", figé à la création" : "" }})
                </label>
                <input
                  id="se-slug"
                  v-model="slug"
                  data-field="slug"
                  :readonly="!creating"
                  class="rounded-md border border-border bg-background px-2 py-1 read-only:text-muted-foreground"
                  @input="slugTouched = true"
                />
              </div>
              <label class="flex items-center gap-2 pb-1 text-sm">
                <input v-model="form.quick" type="checkbox" data-field="quick" />
                Accès rapide
              </label>
              <label class="flex items-center gap-2 pb-1 text-sm">
                <input v-model="form.light" type="checkbox" data-field="light" />
                Séance légère (remplacement en cas d'imprévu)
              </label>
            </div>
            <p v-if="!creating" class="text-sm text-muted-foreground">
              {{ path }} ·
              {{
                usedIn.length ? `placée dans : ${usedIn.join(", ")}` : "placée dans aucun programme"
              }}
            </p>
            <div class="flex flex-col gap-1">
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
              v-if="!creating"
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
            <span data-testid="dose-columns" class="grid grid-cols-[repeat(6,3.75rem)] gap-1">
              <span>Séries</span><span>Rép.</span><span>Tenue</span><span>Repos</span>
              <span>Durée</span><span>Côté</span>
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
                @update:step="replaceStep(pi, si, $event)"
                @toggle="toggleStep(step.id)"
                @up="edit((s) => moveStep(s, step.id, -1))"
                @down="edit((s) => moveStep(s, step.id, 1))"
                @remove="edit((s) => removeStep(s, step.id))"
                @open-exercise="openExercise"
                @valid="setValid(step.id, $event)"
              />
              <RuleWarnings :warnings="warnings" :path="`step:${step.id}`" />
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

      <template v-if="creating || loaded" #bar>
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
          <template #actions>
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
