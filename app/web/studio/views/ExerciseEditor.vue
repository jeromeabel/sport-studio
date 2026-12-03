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
import {
  matchedRouteKey,
  onBeforeRouteLeave,
  RouterLink,
  useRouter,
  type RouteLocationNormalized,
} from "vue-router";
import { Button } from "@/components/ui/button";
import { EQUIPMENT_LABELS, PLACE_LABELS } from "../../../domain/kit";
import {
  EQUIPMENT,
  EXERCISE_TYPES,
  PLACES,
  type Dose,
  type Equipment,
  type Exercise,
  type Place,
} from "../../../domain/schema";
import { nextImageName, slugify } from "../../../domain/studio-edit";
import { createExercise, deleteNote, publish, saveNote, uploadImage } from "../api";
import { dropSeanceDraft, hasSeanceDraft } from "../draft";
import { deepEqual } from "../equal";
import type { PhoneTarget } from "../phone";
import { previewExercise } from "../preview";
import { useStudioStore } from "../store";
import { useNoteEditor } from "../useNoteEditor";
import DoseFields from "../components/DoseFields.vue";
import ExercisePreview from "../components/ExercisePreview.vue";
import PostureList, { type PostureRow } from "../components/PostureList.vue";
import InvalidNote from "../components/InvalidNote.vue";
import ListEditor from "../components/ListEditor.vue";
import ModifiedBanner from "../components/ModifiedBanner.vue";
import PhonePreview from "../components/PhonePreview.vue";
import SaveBar from "../components/SaveBar.vue";
import StudioPage from "../components/StudioPage.vue";
import { exercisePath, TYPE_LABELS } from "../catalogue";

/**
 * `slug` nul : création d'un exercice. `from` : fiche ouverte depuis une étape (détour), à la place
 * de l'éditeur de séance, dont le brouillon reste en mémoire (`draft.ts`).
 */
const props = defineProps<{
  slug: string | null;
  from?: { kind: "seance" | "proposition"; slug: string; title: string; phase: string };
}>();

const store = useStudioStore();
const router = useRouter();

type Posture = PostureRow;
type Form = {
  name: string;
  slug: string;
  type: (typeof EXERCISE_TYPES)[number];
  zones: string[];
  equipment: Equipment[];
  place: Place | "";
  dose: Dose | undefined;
  doseNote: string;
  postures: Posture[];
  cues: string[];
  notes: string;
  private: boolean;
};

const creating = computed(() => props.slug === null);
const form = reactive<Form>({
  name: "",
  slug: "",
  type: "renfo",
  zones: [],
  equipment: [],
  place: "",
  dose: undefined,
  doseNote: "",
  postures: [],
  cues: [],
  notes: "",
  private: true,
});
const loaded = ref(false);
const base = ref<string | null>(null);
const snapshot = ref<unknown>(null);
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
  return {
    data: {
      name: form.name,
      type: form.type,
      zones,
      equipment: EQUIPMENT.filter((e) => form.equipment.includes(e)),
      ...(form.place ? { place: form.place } : {}),
      ...(form.dose ? { dose: form.dose } : {}),
      ...(doseNote ? { doseNote } : {}),
      postures: form.postures.map((p) => ({ image: p.image, label: p.label })),
      private: form.private,
    },
    cues: form.cues.map((c) => c.trim()).filter((c) => c !== ""),
    notes: form.notes,
  };
}
/** Copie figée du payload (le formulaire est un proxy Vue, partagé avec `form.dose`). */
const frozen = () => JSON.parse(JSON.stringify(payload())) as unknown;
// Une dose invalide en saisie n'atteint pas `form.dose` : elle compte quand même comme modifiée.
// Égalité profonde : une dose ressaisie à l'identique, clés dans un autre ordre, n'est pas une
// modification.
const dirty = computed(() => !doseValid.value || !deepEqual(payload(), snapshot.value));

// --- Détour depuis une étape -----------------------------------------------------------------

/** Séance (ou proposition) d'où l'on vient : « Revenir à la séance » et le fil y mènent. */
const back = computed(() =>
  props.from
    ? {
        name: props.from.kind === "seance" ? "studio-seance" : "studio-proposition-seance",
        params: { slug: props.from.slug },
      }
    : null,
);
const isBack = (to: RouteLocationNormalized): boolean =>
  !!back.value && to.name === back.value.name && to.params.slug === back.value.params.slug;
const draftKey = props.from ? `${props.from.kind}:${props.from.slug}` : null;
/** Brouillon de la séance gardé pendant le détour : le quitter ailleurs qu'à la séance le perd. */
const draftHeld = draftKey !== null && hasSeanceDraft(draftKey);
const leaveDirty = computed(() => dirty.value || draftHeld);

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
  dirty: leaveDirty,
  // Retour à la séance, exercice intact : rien ne se perd, le brouillon y revient.
  pass: (to) => !dirty.value && isBack(to),
  describe: (res) =>
    res.usedBy?.length
      ? `Suppression refusée : exercice utilisé par les séances ${res.usedBy.join(", ")}.`
      : res.error,
});

// Garde passée (sinon la navigation s'arrête avant) : partir ailleurs oublie le brouillon.
if (draftKey && inject(matchedRouteKey, null)) {
  onBeforeRouteLeave((to) => {
    if (!isBack(to)) dropSeanceDraft(draftKey);
  });
}

const phoneTarget = inject<Ref<PhoneTarget>>("studioPhoneTarget", ref({ kind: "accueil" }));
watch(
  () => props.slug,
  (s) => {
    if (props.from && s) phoneTarget.value = { kind: "exercice", slug: s };
  },
  { immediate: true },
);
/** Fiche du téléphone d'après le formulaire en cours. */
const preview = computed(() =>
  store.state
    ? previewExercise(toRaw(store.state).studio, {
        slug: form.slug,
        ...payload().data,
        cues: payload().cues,
        notes: form.notes,
      })
    : undefined,
);
const crumbs = computed(() =>
  props.from && back.value
    ? [
        {
          label: props.from.title,
          to: back.value,
          ...(props.from.phase ? { note: `· étape ${props.from.phase}` } : {}),
        },
        { label: form.name || props.slug || "" },
      ]
    : [],
);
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
    equipment: [...e.equipment],
    place: e.place ?? "",
    dose: e.dose ? { ...e.dose } : undefined,
    doseNote: e.doseNote ?? "",
    postures: e.postures.map((p) => ({ ...p, url: store.imageUrl(e, p.image) })),
    cues: [...e.cues],
    notes: e.notes,
    private: e.private,
  });
  base.value = store.version(exercisePath(e.slug, e.private));
  snapshot.value = frozen();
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
  if (creating.value) snapshot.value = frozen();
});
onBeforeUnmount(() => objectUrls.forEach((u) => URL.revokeObjectURL(u)));

const slugError = computed(() =>
  /^[a-z0-9-]+$/.test(form.slug) ? null : "Slug : a-z, 0-9 et - seulement.",
);
const fieldError = (key: string) =>
  Object.entries(fields.value).find(([k]) => k === key || k.startsWith(`${key}.`))?.[1];
const KNOWN = ["name", "type", "zones", "equipment", "place", "dose", "doseNote", "postures"];
const otherFields = computed(() =>
  Object.entries(fields.value).filter(
    ([k]) => !KNOWN.some((p) => k === p || k.startsWith(`${p}.`)),
  ),
);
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
  await leave(() => router.replace({ name: "studio-exercise", params: { slug: form.slug } }));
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
    snapshot.value = frozen();
  } finally {
    busy.value = false;
  }
}

async function publishIt(): Promise<void> {
  const ok = window.confirm(
    `Publier « ${form.name} » ? La note et ses PNG passent dans catalogue/ : dépôt public, poussé sur GitHub.`,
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
  await leave(() => router.push({ name: "studio-exercises" }));
}

async function reload(): Promise<void> {
  await store.load();
  loaded.value = false;
  if (exercise.value) fill(exercise.value);
}
</script>

<template>
  <!-- Détour : la fiche prend la place de l'éditeur de séance (fil, barre, aperçu à droite) ;
       sinon l'éditeur seul. Un élément natif ne rend que le contenu par défaut. -->
  <component
    :is="from ? StudioPage : 'section'"
    v-bind="from ? { crumbs, title: form.name || slug || '' } : { class: 'flex flex-col gap-4' }"
  >
    <RouterLink v-if="!from" to="/studio/exercices" class="text-sm underline underline-offset-4">
      ← Exercices
    </RouterLink>

    <InvalidNote v-if="invalid && store.state" :note="invalid" :root="store.state.root" />
    <p v-else-if="!creating && store.state && !exercise">Exercice « {{ slug }} » introuvable.</p>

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

      <div :class="from ? 'contents' : 'grid grid-cols-[minmax(0,1fr)_20rem] gap-8'">
        <form id="ex-form" class="flex flex-col gap-4" novalidate @submit.prevent="save">
          <h1 v-if="!from" class="text-xl font-semibold">
            {{ creating ? "Nouvel exercice" : form.name || slug }}
          </h1>

          <div class="flex flex-col gap-1">
            <label for="ex-name" class="text-sm text-muted-foreground">Nom</label>
            <input
              id="ex-name"
              v-model="form.name"
              data-field="name"
              class="rounded-md border border-border bg-background px-2 py-1"
            />
            <p v-if="fieldError('name')" data-error="name" class="text-sm text-destructive">
              {{ fieldError("name") }}
            </p>
          </div>

          <div class="flex flex-col gap-1">
            <label for="ex-slug" class="text-sm text-muted-foreground">
              Slug (nom du fichier{{ creating ? ", figé au premier enregistrement" : "" }})
            </label>
            <input
              id="ex-slug"
              v-model="form.slug"
              data-field="slug"
              :readonly="!creating"
              class="rounded-md border border-border bg-background px-2 py-1 read-only:text-muted-foreground"
              @input="slugTouched = true"
            />
            <p v-if="creating && form.slug && slugError" class="text-sm text-destructive">
              {{ slugError }}
            </p>
          </div>

          <label v-if="creating" class="flex items-center gap-2 text-sm">
            <input v-model="form.private" type="checkbox" data-field="private" />
            Privé (data/catalogue/) — à publier ensuite
          </label>
          <p v-else class="text-sm text-muted-foreground">
            {{ form.private ? "Privé" : "Public" }} · {{ path }}
          </p>

          <div class="flex gap-4">
            <div class="flex flex-col gap-1">
              <label for="ex-type" class="text-sm text-muted-foreground">Type</label>
              <select
                id="ex-type"
                v-model="form.type"
                class="rounded-md border border-border bg-background px-2 py-1"
              >
                <option v-for="t in EXERCISE_TYPES" :key="t" :value="t">
                  {{ TYPE_LABELS[t] }}
                </option>
              </select>
              <p v-if="fieldError('type')" class="text-sm text-destructive">
                {{ fieldError("type") }}
              </p>
            </div>
            <div class="flex flex-col gap-1">
              <label for="ex-place" class="text-sm text-muted-foreground">Lieu</label>
              <select
                id="ex-place"
                v-model="form.place"
                class="rounded-md border border-border bg-background px-2 py-1"
              >
                <option value="">indifférent</option>
                <option v-for="p in PLACES" :key="p" :value="p">{{ PLACE_LABELS[p] }}</option>
              </select>
            </div>
          </div>

          <ListEditor v-model="form.zones" label="Zones" :suggestions="zoneSuggestions" />

          <fieldset class="flex flex-wrap gap-x-4 gap-y-1">
            <legend class="mb-1 text-sm text-muted-foreground">Matériel</legend>
            <label v-for="e in EQUIPMENT" :key="e" class="flex items-center gap-1 text-sm">
              <input v-model="form.equipment" type="checkbox" :value="e" />
              {{ EQUIPMENT_LABELS[e] }}
            </label>
          </fieldset>

          <div class="flex flex-col gap-1">
            <span class="text-sm text-muted-foreground">Dose par défaut</span>
            <DoseFields v-model="form.dose" :reset-key="fillCount" @valid="doseValid = $event" />
            <p v-if="fieldError('dose')" class="text-sm text-destructive">
              {{ fieldError("dose") }}
            </p>
          </div>

          <div class="flex flex-col gap-1">
            <label for="ex-dose-note" class="text-sm text-muted-foreground">
              Note de dose (texte libre)
            </label>
            <input
              id="ex-dose-note"
              v-model="form.doseNote"
              class="rounded-md border border-border bg-background px-2 py-1"
            />
          </div>

          <PostureList
            v-model="form.postures"
            :creating="creating"
            :error="fieldError('postures')"
            @files="addFiles"
          />

          <ListEditor v-model="form.cues" label="Consignes" />

          <div class="flex flex-col gap-1">
            <label for="ex-notes" class="text-sm text-muted-foreground">Notes libres</label>
            <textarea
              id="ex-notes"
              v-model="form.notes"
              rows="5"
              class="rounded-md border border-border bg-background px-2 py-1"
            />
          </div>

          <div v-if="!from" class="flex flex-wrap gap-3">
            <Button type="submit" :disabled="!canSave" data-testid="save">
              {{ creating ? "Créer" : "Enregistrer" }}
            </Button>
            <template v-if="!creating">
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
              <Button
                type="button"
                variant="destructive"
                :disabled="busy"
                data-testid="delete"
                @click="remove"
              >
                Supprimer
              </Button>
            </template>
          </div>
        </form>

        <ExercisePreview
          v-if="!from"
          :name="form.name"
          :dose="form.dose"
          :dose-note="form.doseNote"
          :equipment="form.equipment"
          :place="form.place"
          :cues="form.cues"
          :posture="form.postures[0]"
        />
      </div>
    </template>

    <template v-if="from" #aside>
      <aside class="sticky top-0 p-6">
        <PhonePreview :exercise="preview" :target="phoneTarget" />
      </aside>
    </template>
    <template v-if="from && loaded" #bar>
      <SaveBar
        :dirty="dirty"
        :changes="[]"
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
    </template>
  </component>
</template>
