<script setup lang="ts">
import {
  computed,
  inject,
  onBeforeUnmount,
  onMounted,
  reactive,
  ref,
  toRaw,
  watch,
  type Ref,
} from "vue";
import { RouterLink, useRouter } from "vue-router";
import { Button } from "@/components/ui/button";
import { JOINT_LABELS, MOVEMENT_LABELS, MUSCLE_LABELS } from "../../../domain/body";
import { EQUIPMENT_LABELS, NEED_LABELS, PLACE_LABELS } from "../../../domain/kit";
import {
  EQUIPMENT,
  EXERCISE_TYPES,
  JOINTS,
  MAX_AIDE,
  MAX_PRINCIPAL,
  MOVEMENTS,
  MUSCLES,
  NEEDS,
  PLACES,
  type Exercise,
} from "../../../domain/schema";
import { nextImageName, slugify } from "../../../domain/studio-edit";
import { createExercise, deleteNote, publish, saveNote, uploadImage } from "../api";
import { deepEqual } from "../equal";
import {
  bodyData,
  checkedSummary,
  exerciseChanges,
  missingImage,
  type ExerciseForm,
} from "../exercise";
import type { PhoneTarget } from "../phone";
import { previewExercise } from "../preview";
import { useStudioStore } from "../store";
import { doseLine, exerciseUsage } from "../usage";
import { useNoteEditor } from "../useNoteEditor";
import DoseFields from "../components/DoseFields.vue";
import PostureList from "../components/PostureList.vue";
import InvalidNote from "../components/InvalidNote.vue";
import ListEditor from "../components/ListEditor.vue";
import RefEditor from "../components/RefEditor.vue";
import ModifiedBanner from "../components/ModifiedBanner.vue";
import PhonePreview from "../components/PhonePreview.vue";
import SaveBar from "../components/SaveBar.vue";
import StudioPage from "../components/StudioPage.vue";
import { exercisePath, TYPE_LABELS } from "../catalogue";

/**
 * `slug` nul : création d'un exercice. `from` : fiche ouverte depuis une étape (détour), à la place
 * de l'éditeur de séance, dont le brouillon reste en mémoire (`seance-drafts.ts`).
 */
const props = defineProps<{
  slug: string | null;
  from?: {
    kind: "seance" | "proposition";
    slug: string;
    title: string;
    phase: string;
  };
}>();

const store = useStudioStore();
const router = useRouter();

const creating = computed(() => props.slug === null);
const form = reactive<ExerciseForm>({
  name: "",
  slug: "",
  type: "renfo",
  zones: [],
  movement: "",
  principal: [],
  aide: [],
  joints: [],
  equipment: [],
  needs: [],
  place: "",
  dose: undefined,
  doseNote: "",
  postures: [],
  cues: [],
  gaps: [],
  refs: [],
  notes: "",
  private: true,
});
const loaded = ref(false);
const base = ref<string | null>(null);
const snapshot = ref<unknown>(null);
/** Formulaire tel qu'enregistré : la barre résume ce qui a changé depuis. */
const before = ref<ExerciseForm>(copyForm());
const slugTouched = ref(false);
const doseValid = ref(true);
/** Incrémenté à chaque remplissage du formulaire : efface une saisie de dose invalide. */
const fillCount = ref(0);
const objectUrls: string[] = [];

const exercise = computed(() => store.state?.studio.exercises.find((e) => e.slug === props.slug));
const invalid = computed(() =>
  props.slug === null
    ? undefined
    : store.state?.invalid.find(
        (i) =>
          i.path === exercisePath(props.slug!, false) || i.path === exercisePath(props.slug!, true),
      ),
);
const path = computed(() => exercisePath(form.slug, form.private));
const zoneSuggestions = computed(() => [
  ...new Set(store.state?.studio.exercises.flatMap((e) => e.zones) ?? []),
]);

function payload() {
  const zones = form.zones.map((z) => z.trim()).filter((z) => z !== "");
  const doseNote = form.doseNote.trim();
  const gaps = form.gaps.map((g) => g.trim()).filter((g) => g !== "");
  return {
    data: {
      name: form.name,
      type: form.type,
      zones,
      ...bodyData(form),
      equipment: EQUIPMENT.filter((e) => form.equipment.includes(e)),
      ...(form.needs.length ? { needs: NEEDS.filter((n) => form.needs.includes(n)) } : {}),
      ...(form.place ? { place: form.place } : {}),
      ...(form.dose ? { dose: form.dose } : {}),
      ...(doseNote ? { doseNote } : {}),
      ...(gaps.length ? { gaps } : {}),
      ...(form.side ? { side: form.side } : {}),
      ...(form.refs.length ? { refs: form.refs } : {}),
      postures: form.postures.map((p) => ({ image: p.image, label: p.label })),
      private: form.private,
    },
    cues: form.cues.map((c) => c.trim()).filter((c) => c !== ""),
    notes: form.notes,
  };
}
function copyForm(): ExerciseForm {
  return JSON.parse(JSON.stringify(form)) as ExerciseForm;
}
/** Le formulaire devient la référence : plus rien de modifié. */
function remember(): void {
  snapshot.value = frozen();
  before.value = copyForm();
}
const changes = computed(() => (creating.value ? [] : exerciseChanges(before.value, form)));

/** Copie figée du payload (le formulaire est un proxy Vue, partagé avec `form.dose`). */
const frozen = () => JSON.parse(JSON.stringify(payload())) as unknown;
// Une dose invalide en saisie n'atteint pas `form.dose` : elle compte quand même comme modifiée.
// Égalité profonde : une dose ressaisie à l'identique, clés dans un autre ordre, n'est pas une
// modification.
// Note absente ou pas encore chargée : rien à perdre, donc rien qui retienne sur la page.
const dirty = computed(
  () =>
    (creating.value || loaded.value) && (!doseValid.value || !deepEqual(payload(), snapshot.value)),
);

// --- Détour depuis une étape -----------------------------------------------------------------

/** Séance (ou proposition) d'où l'on vient : « Revenir à la séance » et le fil y mènent. */
const back = computed(() => {
  const from = props.from;
  if (!from) return null;
  return {
    name: from.kind === "seance" ? "studio-seance" : "studio-proposition",
    params: { slug: from.slug },
  };
});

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
      ? `Suppression refusée : exercice utilisé par les séances ${res.usedBy.join(", ")}.`
      : res.error,
});

const phoneTarget = inject<Ref<PhoneTarget>>("studioPhoneTarget", ref({ kind: "accueil" }));
watch(
  () => props.slug,
  (s) => {
    if (s) phoneTarget.value = { kind: "exercice", slug: s };
  },
  { immediate: true },
);
/** Fiche du téléphone d'après le formulaire en cours. */
const preview = computed(() =>
  store.state
    ? previewExercise(
        toRaw(store.state).studio,
        {
          slug: form.slug,
          ...payload().data,
          cues: payload().cues,
          notes: form.notes,
        },
        toRaw(store.state).errors,
      )
    : undefined,
);
const title = computed(() => (creating.value ? "Nouvel exercice" : form.name || props.slug || ""));
const crumbs = computed(() => {
  if (props.from && back.value)
    return [
      {
        label: props.from.title,
        to: back.value,
        ...(props.from.phase ? { note: `· étape ${props.from.phase}` } : {}),
      },
      { label: title.value },
    ];
  const list = { label: "Exercices", to: "/studio/exercices" };
  if (creating.value) return [list, { label: title.value }];
  return [
    list,
    { label: title.value, to: `/studio/exercices/${props.slug}` },
    { label: "Tous les réglages" },
  ];
});
const summary = computed(() =>
  !creating.value && loaded.value ? (form.private ? "Visible par moi seul" : "Public") : undefined,
);
/** Séances, programme et conseils qui citent l'exercice ; utilisé par une séance = non supprimable. */
const usage = computed(() =>
  store.state && props.slug ? exerciseUsage(toRaw(store.state).studio, props.slug) : undefined,
);
const used = computed(() => (usage.value?.seances.length ?? 0) > 0);
const noImage = computed(
  () =>
    form.postures.length === 0 ||
    (!creating.value &&
      missingImage(store.state?.errors ?? [], { slug: form.slug, private: form.private })),
);
/** Cases à cocher, par groupes repliés ; un muscle n'est que d'un côté, chaque côté a son maximum. */
const GROUPS = [
  {
    key: "principal",
    other: "aide",
    max: MAX_PRINCIPAL,
    title: `Muscles principaux (1 à ${MAX_PRINCIPAL})`,
    values: MUSCLES,
    labels: MUSCLE_LABELS,
    error: "muscles",
  },
  {
    key: "aide",
    other: "principal",
    max: MAX_AIDE,
    title: `Muscles en aide (${MAX_AIDE} au plus)`,
    values: MUSCLES,
    labels: MUSCLE_LABELS,
    error: "muscles",
  },
  { key: "joints", title: "Articulations", values: JOINTS, labels: JOINT_LABELS, error: "joints" },
  {
    key: "equipment",
    title: "Matériel",
    values: EQUIPMENT,
    labels: EQUIPMENT_LABELS,
    error: "equipment",
  },
  { key: "needs", title: "Il faut", values: NEEDS, labels: NEED_LABELS, error: "needs" },
] as const;
type Group = (typeof GROUPS)[number];
/** Une erreur ouvre son groupe ; il ne se referme jamais seul, même l'erreur partie. */
const openGroups = ref<Partial<Record<Group["key"], boolean>>>({});
watch(fields, () => {
  for (const g of GROUPS) if (fieldError(g.error)) openGroups.value[g.key] = true;
});
const onGroup = (g: Group, e: Event) =>
  (openGroups.value[g.key] = (e.target as HTMLDetailsElement).open);
const checked = (g: Group): string[] => form[g.key];
const summaryOf = (g: Group): string =>
  checkedSummary<string>(g.values, checked(g), g.labels as Record<string, string>);
const labelOf = (g: Group, v: string): string => (g.labels as Record<string, string>)[v]!;
const locked = (g: Group, v: string): boolean => {
  if (!("other" in g) || checked(g).includes(v)) return false;
  return (form[g.other] as string[]).includes(v) || checked(g).length >= g.max;
};
/** « Annuler les modifications » de la barre : le formulaire reprend la note. */
function cancel(): void {
  resetErrors();
  if (exercise.value) fill(exercise.value);
}

function fill(e: Exercise): void {
  fillCount.value++;
  Object.assign(form, {
    name: e.name,
    slug: e.slug,
    type: e.type,
    zones: [...e.zones],
    movement: e.movement ?? "",
    principal: [...(e.muscles?.principal ?? [])],
    aide: [...(e.muscles?.aide ?? [])],
    joints: [...(e.joints ?? [])],
    equipment: [...e.equipment],
    needs: [...(e.needs ?? [])],
    place: e.place ?? "",
    dose: e.dose ? { ...e.dose } : undefined,
    doseNote: e.doseNote ?? "",
    postures: e.postures.map((p) => ({ ...p, url: store.imageUrl(e, p.image) })),
    cues: [...e.cues],
    gaps: [...(e.gaps ?? [])],
    side: e.side ? { ...e.side } : undefined,
    refs: (e.refs ?? []).map((r) => ({ ...r })),
    notes: e.notes,
    private: e.private,
  });
  base.value = store.version(exercisePath(e.slug, e.private));
  remember();
  conflict.value = false;
  loaded.value = true;
}

// Édition : remplir dès que l'état arrive ; plus tard, une note changée ailleurs remplace un
// formulaire intact, sinon le bandeau « modifiée ailleurs » laisse le choix.
watch(
  () => [exercise.value, store.version(path.value)] as const,
  ([e, version]) => {
    if (!e || creating.value) return;
    if (!loaded.value || (version !== base.value && !dirty.value && !conflict.value)) fill(e);
  },
  { immediate: true },
);

watch(
  () => form.name,
  (name) => {
    if (creating.value && !slugTouched.value) form.slug = slugify(name);
  },
);

onMounted(() => {
  if (!store.state) void store.load();
  if (creating.value) remember();
});
onBeforeUnmount(() => objectUrls.forEach((u) => URL.revokeObjectURL(u)));

const slugError = computed(() =>
  /^[a-z0-9-]+$/.test(form.slug) ? null : "Nom du fichier : a-z, 0-9 et - seulement.",
);
const fieldError = (key: string) =>
  Object.entries(fields.value).find(([k]) => k === key || k.startsWith(`${key}.`))?.[1];
const KNOWN = [
  "name",
  "slug",
  "type",
  "zones",
  "movement",
  "muscles",
  "joints",
  "equipment",
  "needs",
  "place",
  "dose",
  "doseNote",
  "gaps",
  "refs",
  "postures",
];
const otherFields = computed(() =>
  Object.entries(fields.value).filter(
    ([k]) => !KNOWN.some((p) => k === p || k.startsWith(`${p}.`)),
  ),
);
/** « Avancé » ne se referme jamais seul : il s'ouvre quand le nom du fichier pose un problème. */
const slugProblem = computed(() =>
  creating.value && (form.name || form.slug) && slugError.value
    ? slugError.value
    : fieldError("slug"),
);
const advanced = ref(false);
watch(slugProblem, (problem) => problem && (advanced.value = true));
const onAdvanced = (e: Event) => (advanced.value = (e.target as HTMLDetailsElement).open);

const canSave = computed(
  () => !busy.value && doseValid.value && (!creating.value || slugError.value === null),
);

// --- Postures ------------------------------------------------------------------------------

async function addFiles(files: FileList | File[] | null | undefined): Promise<void> {
  const pngs = [...(files ?? [])].filter((f) => f.type === "image/png");
  if (files && pngs.length < [...files].length) message.value = "Seuls les PNG sont acceptés.";
  for (const file of pngs) {
    if (creating.value) {
      const url = URL.createObjectURL(file);
      objectUrls.push(url);
      form.postures.push({ image: file.name, label: "", url, file });
      continue;
    }
    const res = await uploadImage(form.slug, file);
    if (!res.ok) {
      showFailure(res);
      return;
    }
    form.postures.push({
      image: res.data.name,
      label: "",
      url: store.imageUrl({ private: form.private }, res.data.name),
    });
  }
}

async function toBase64(file: Blob): Promise<string> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(s);
}

// --- Actions -------------------------------------------------------------------------------

async function create(): Promise<void> {
  const dir = form.private ? "data/catalogue" : "catalogue";
  const taken = (store.state?.studio.exercises ?? [])
    .filter((e) => exercisePath(e.slug, e.private).startsWith(`${dir}/`))
    .flatMap((e) => e.postures.map((p) => p.image));
  for (const p of form.postures) {
    p.image = nextImageName(form.slug, taken);
    taken.push(p.image);
  }
  const images = await Promise.all(
    form.postures
      .filter((p) => p.file)
      .map(async (p) => ({ name: p.image, base64: await toBase64(p.file!) })),
  );
  const res = await createExercise({ slug: form.slug, ...payload(), images });
  if (!res.ok) return showFailure(res);
  store.apply(res.data);
  await leave(() =>
    router.replace(back.value ?? { name: "studio-exercise", params: { slug: form.slug } }),
  );
}

async function save(): Promise<void> {
  if (!canSave.value) return;
  if (!confirmComments(path.value)) return;
  resetErrors();
  busy.value = true;
  try {
    if (creating.value) return await create();
    const res = await saveNote({
      kind: "exercise",
      slug: form.slug,
      base: base.value,
      ...payload(),
    });
    if (!res.ok) return showFailure(res);
    store.apply(res.data);
    base.value = store.version(path.value);
    remember();
  } finally {
    busy.value = false;
  }
}

async function publishIt(): Promise<void> {
  const ok = window.confirm(
    `Publier « ${form.name} » ? La note et ses images rejoignent le dépôt public, poussé sur GitHub.`,
  );
  if (!ok) return;
  resetErrors();
  busy.value = true;
  const res = await publish(form.slug);
  busy.value = false;
  if (!res.ok) return showFailure(res);
  store.apply(res.data);
  loaded.value = false; // le chemin change : le formulaire se recharge depuis catalogue/
}

async function remove(): Promise<void> {
  if (!window.confirm(`Supprimer « ${form.name} » et ses PNG ?`)) return;
  resetErrors();
  busy.value = true;
  const res = await deleteNote({ kind: "exercise", slug: form.slug, base: base.value ?? "" });
  busy.value = false;
  if (!res.ok) return showFailure(res);
  store.apply(res.data);
  await leave(() => router.push(back.value ?? { name: "studio-exercises" }));
}

async function reload(): Promise<void> {
  await store.load();
  loaded.value = false;
  if (exercise.value) fill(exercise.value);
}

const h2 = "text-lg font-semibold";
const lab = "text-sm text-muted-foreground";
const field = "rounded-md border border-border bg-background px-2 py-1";
const fold = "hover-tint min-h-9 cursor-pointer rounded-lg py-2 text-sm font-semibold";
</script>

<template>
  <!-- Fiche d'un exercice : sous la liste (route enfant) ou en détour depuis une étape, à la place
       de l'éditeur de séance (fil vers la séance). Aperçu du téléphone à droite. -->
  <StudioPage :crumbs="crumbs" :title="title" :summary="summary">
    <InvalidNote v-if="invalid && store.state" :note="invalid" :root="store.state.root" />
    <p v-else-if="!creating && store.state && !exercise">Exercice introuvable.</p>

    <template v-if="creating || loaded">
      <ModifiedBanner
        v-if="!creating"
        :path="path"
        :base="base"
        :conflict="conflict"
        @reload="reload"
        @keep="conflict = false"
      />
      <div
        v-if="message || errors.length || otherFields.length"
        role="alert"
        class="border border-destructive p-3"
      >
        <p v-if="message">{{ message }}</p>
        <ul v-if="errors.length || otherFields.length" class="list-disc pl-5 text-sm">
          <li v-for="e in errors" :key="e">{{ e }}</li>
          <li v-for="[k, v] in otherFields" :key="k">{{ k }} : {{ v }}</li>
        </ul>
      </div>

      <form id="ex-form" class="flex flex-col gap-8" novalidate @submit.prevent="save">
        <section class="flex flex-col gap-4" aria-labelledby="ex-identite">
          <h2 id="ex-identite" :class="h2">Identité</h2>
          <div class="grid grid-cols-[repeat(2,minmax(0,1fr))] gap-4">
            <div class="flex flex-col gap-1">
              <label for="ex-name" :class="lab">Nom</label>
              <input id="ex-name" v-model="form.name" data-field="name" :class="field" />
              <p v-if="fieldError('name')" data-error="name" class="text-sm text-destructive">
                {{ fieldError("name") }}
              </p>
            </div>
            <div class="flex flex-col gap-1">
              <label for="ex-type" :class="lab">Type</label>
              <select id="ex-type" v-model="form.type" :class="field">
                <option v-for="t in EXERCISE_TYPES" :key="t" :value="t">
                  {{ TYPE_LABELS[t] }}
                </option>
              </select>
              <p v-if="fieldError('type')" class="text-sm text-destructive">
                {{ fieldError("type") }}
              </p>
            </div>
            <div class="flex flex-col items-start gap-1">
              <span :class="lab">Partage</span>
              <label v-if="creating" class="flex min-h-9 items-center gap-2 text-sm">
                <input v-model="form.private" type="checkbox" data-field="private" />
                Visible par moi seul
              </label>
              <template v-else>
                <span class="flex min-h-9 items-center">
                  {{ form.private ? "Visible par moi seul" : "Public" }}
                </span>
                <Button
                  v-if="form.private"
                  type="button"
                  variant="outline"
                  :disabled="busy || dirty"
                  :title="dirty ? 'Enregistrer d\'abord' : undefined"
                  data-testid="publish"
                  @click="publishIt"
                >
                  Publier
                </Button>
              </template>
            </div>
          </div>
          <details :open="advanced" data-testid="advanced" @toggle="onAdvanced">
            <summary :class="fold">Avancé</summary>
            <div class="mt-2 flex max-w-md flex-col gap-1">
              <label for="ex-slug" :class="lab">
                Nom du fichier{{ creating ? " (figé au premier enregistrement)" : "" }}
              </label>
              <input
                id="ex-slug"
                v-model="form.slug"
                data-field="slug"
                :readonly="!creating"
                :class="[field, 'read-only:text-muted-foreground']"
                @input="slugTouched = true"
              />
              <p v-if="slugProblem" data-error="slug" class="text-sm text-destructive">
                {{ slugProblem }}
              </p>
            </div>
          </details>
        </section>

        <section class="flex flex-col gap-4" aria-labelledby="ex-corps">
          <h2 id="ex-corps" :class="h2">Corps</h2>
          <ListEditor v-model="form.zones" label="Zones" :suggestions="zoneSuggestions" />
          <div v-if="form.type === 'renfo'" class="flex flex-col items-start gap-1">
            <label for="ex-movement" :class="lab">Geste</label>
            <select id="ex-movement" v-model="form.movement" data-field="movement" :class="field">
              <option value="">aucun</option>
              <option v-for="m in MOVEMENTS" :key="m" :value="m">{{ MOVEMENT_LABELS[m] }}</option>
            </select>
            <p v-if="fieldError('movement')" class="text-sm text-destructive">
              {{ fieldError("movement") }}
            </p>
          </div>
          <div class="divide-y divide-border border-y border-border">
            <details
              v-for="g in GROUPS"
              :key="g.key"
              :open="openGroups[g.key]"
              data-testid="group"
              @toggle="onGroup(g, $event)"
            >
              <summary :class="[fold, 'truncate']">
                {{ g.title }}
                <span class="font-normal text-muted-foreground">· {{ summaryOf(g) }}</span>
              </summary>
              <fieldset :data-field="g.key" class="flex flex-wrap gap-x-4 pb-2">
                <legend class="sr-only">{{ g.title }}</legend>
                <label
                  v-for="v in g.values"
                  :key="v"
                  class="flex min-h-9 items-center gap-1.5 text-sm has-disabled:text-muted-foreground"
                >
                  <input
                    v-model="form[g.key]"
                    type="checkbox"
                    :value="v"
                    :disabled="locked(g, v)"
                  />
                  {{ labelOf(g, v) }}
                </label>
              </fieldset>
            </details>
          </div>
          <template v-for="key in ['muscles', 'joints', 'equipment', 'needs']" :key="key">
            <p v-if="fieldError(key)" :data-error="key" class="text-sm text-destructive">
              {{ fieldError(key) }}
            </p>
          </template>
          <div class="flex flex-col items-start gap-1">
            <label for="ex-place" :class="lab">Lieu</label>
            <select id="ex-place" v-model="form.place" :class="field">
              <option value="">indifférent</option>
              <option v-for="p in PLACES" :key="p" :value="p">{{ PLACE_LABELS[p] }}</option>
            </select>
          </div>
        </section>

        <section class="flex flex-col gap-4" aria-labelledby="ex-dose">
          <h2 id="ex-dose" :class="h2">Dose par défaut</h2>
          <p class="text-sm text-muted-foreground">
            {{ form.dose ? doseLine(form.dose) : "Aucune dose" }} — la séance peut la changer.
          </p>
          <DoseFields v-model="form.dose" :reset-key="fillCount" @valid="doseValid = $event" />
          <p v-if="fieldError('dose')" class="text-sm text-destructive">
            {{ fieldError("dose") }}
          </p>
          <div class="flex flex-col gap-1">
            <label for="ex-dose-note" :class="lab">Note de dose (texte libre)</label>
            <input id="ex-dose-note" v-model="form.doseNote" :class="field" />
          </div>
        </section>

        <section class="flex flex-col gap-4" aria-labelledby="ex-postures">
          <h2 id="ex-postures" :class="h2">Postures</h2>
          <p v-if="noImage" class="text-sm text-muted-foreground">
            Aucune image. Déposer un PNG, ou <code>pnpm exo:image</code>.
          </p>
          <PostureList
            v-model="form.postures"
            :creating="creating"
            :error="fieldError('postures')"
            @files="addFiles"
          />
        </section>

        <section class="flex flex-col gap-4" aria-labelledby="ex-consignes">
          <h2 id="ex-consignes" :class="h2">Consignes</h2>
          <ListEditor v-model="form.cues" label="Consignes" />
          <ListEditor v-model="form.gaps" label="Écarts de forme" />
          <p class="text-sm text-muted-foreground">
            Ce qui coince souvent, en deux ou trois mots. Au téléphone : un tap dans la note de
            l'exercice.
          </p>
          <p v-if="fieldError('gaps')" class="text-sm text-destructive">{{ fieldError("gaps") }}</p>
          <div class="flex flex-col gap-1">
            <label for="ex-notes" :class="lab">Notes libres</label>
            <textarea id="ex-notes" v-model="form.notes" rows="5" :class="field" />
          </div>
        </section>

        <section class="flex flex-col gap-3" aria-labelledby="ex-refs">
          <h2 id="ex-refs" :class="h2">Références</h2>
          <RefEditor
            :model-value="form.refs"
            :self="creating ? undefined : `exercice:${form.slug}`"
            :web-only="!form.private"
            @update:model-value="form.refs = $event"
          />
          <p v-if="fieldError('refs')" class="text-sm text-destructive">{{ fieldError("refs") }}</p>
        </section>
      </form>

      <section v-if="!creating" class="flex flex-col gap-3" aria-labelledby="ex-usage">
        <h2 id="ex-usage" :class="h2">Utilisé dans</h2>
        <div data-testid="usage" class="flex flex-col gap-3 text-sm">
          <template
            v-if="
              usage && (usage.seances.length || usage.programme.length || usage.conseils.length)
            "
          >
            <div v-if="usage.seances.length" class="flex flex-col gap-1">
              <h3 :class="lab">Séances</h3>
              <ul class="flex flex-col gap-1">
                <li v-for="s in usage.seances" :key="`${s.slug}-${s.stepId}`">
                  <RouterLink
                    :to="`/studio/seances/${s.slug}`"
                    class="font-semibold underline underline-offset-4"
                  >
                    {{ s.title }}
                  </RouterLink>
                  <span class="text-muted-foreground">
                    › {{ s.phase }}{{ s.dose ? ` · ${s.dose}` : "" }}
                  </span>
                </li>
              </ul>
            </div>
            <div v-if="usage.programme.length" class="flex flex-col gap-1">
              <h3 :class="lab">Programme</h3>
              <ul class="flex flex-col gap-1">
                <li v-for="p in usage.programme" :key="`${p.slug}-${p.text}`">
                  {{ p.name }} : {{ p.text }}
                </li>
              </ul>
            </div>
            <div v-if="usage.conseils.length" class="flex flex-col gap-1">
              <h3 :class="lab">Conseil</h3>
              <ul class="flex flex-col gap-1">
                <li v-for="c in usage.conseils" :key="`${c.slug}-${c.text}`">
                  {{ c.text }} <span class="text-muted-foreground">· {{ c.source }}</span>
                </li>
              </ul>
            </div>
          </template>
          <p v-else class="text-muted-foreground">Utilisé nulle part.</p>
        </div>
        <p v-if="used" class="text-sm font-semibold">Utilisé : la suppression est refusée.</p>
      </section>
    </template>

    <template #aside>
      <div class="p-6">
        <PhonePreview :exercise="preview" :target="phoneTarget" />
      </div>
    </template>

    <template v-if="creating || loaded" #bar>
      <SaveBar
        v-if="from"
        :dirty="dirty"
        :changes="changes"
        :busy="busy"
        dirty-label="Exercice modifié"
        hint="Écrit la note de l'exercice tout de suite ; la séance s'enregistre à part."
        @cancel="cancel"
      >
        <template #actions>
          <Button type="button" variant="outline" size="xl" @click="router.push(back!)">
            Revenir à la séance
          </Button>
          <Button
            type="submit"
            form="ex-form"
            variant="default"
            size="xl"
            :disabled="!canSave || !dirty"
            data-testid="save"
          >
            Enregistrer l'exercice
          </Button>
        </template>
      </SaveBar>
      <SaveBar v-else :dirty="dirty" :changes="changes" :busy="busy" @cancel="cancel">
        <template #actions>
          <Button
            v-if="!creating"
            type="button"
            variant="outline"
            size="xl"
            :disabled="busy || used"
            :title="used ? 'Utilisé : la suppression est refusée.' : undefined"
            data-testid="delete"
            @click="remove"
          >
            Supprimer
          </Button>
          <Button
            type="submit"
            form="ex-form"
            :variant="dirty ? 'default' : 'outline'"
            size="xl"
            :disabled="!canSave || !dirty"
            data-testid="save"
          >
            {{ creating ? "Créer" : "Enregistrer" }}
          </Button>
        </template>
      </SaveBar>
    </template>
  </StudioPage>
</template>
