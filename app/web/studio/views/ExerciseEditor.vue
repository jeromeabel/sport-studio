<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from "vue";
import { RouterLink, useRouter } from "vue-router";
import { Button } from "@/components/ui/button";
import DoseText from "@/components/DoseText.vue";
import { formatKit, EQUIPMENT_LABELS, PLACE_LABELS } from "../../../domain/kit";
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
import { deepEqual } from "../equal";
import { useStudioStore } from "../store";
import { useNoteEditor } from "../useNoteEditor";
import DoseFields from "../components/DoseFields.vue";
import InvalidNote from "../components/InvalidNote.vue";
import ListEditor from "../components/ListEditor.vue";
import ModifiedBanner from "../components/ModifiedBanner.vue";
import { exercisePath, TYPE_LABELS } from "../catalogue";

/** `slug` nul : création d'un exercice. */
const props = defineProps<{ slug: string | null }>();

const store = useStudioStore();
const router = useRouter();

type Posture = { image: string; label: string; url: string; file?: File };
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

const onDrop = (e: DragEvent) => void addFiles(e.dataTransfer?.files);
const onPick = (e: Event) => {
  const input = e.target as HTMLInputElement;
  void addFiles(input.files).then(() => (input.value = ""));
};
function movePosture(i: number, by: -1 | 1): void {
  const p = form.postures;
  [p[i], p[i + by]] = [p[i + by], p[i]];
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
  await leave(() => router.push({ name: "studio-catalogue" }));
}

async function reload(): Promise<void> {
  await store.load();
  loaded.value = false;
  if (exercise.value) fill(exercise.value);
}

const kit = computed(() => formatKit(form.equipment, form.place || undefined));
</script>

<template>
  <section class="flex flex-col gap-4">
    <RouterLink to="/studio/catalogue" class="text-sm underline underline-offset-4">
      ← Catalogue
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

      <div class="grid grid-cols-[minmax(0,1fr)_20rem] gap-8">
        <form class="flex flex-col gap-4" novalidate @submit.prevent="save">
          <h1 class="text-xl font-semibold">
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

          <fieldset class="flex flex-col gap-2">
            <legend class="mb-1 text-sm text-muted-foreground">Postures</legend>
            <div
              v-for="(p, i) in form.postures"
              :key="`${i}-${p.url}`"
              class="flex items-center gap-3"
              data-testid="posture"
            >
              <img
                :src="p.url"
                :alt="p.label"
                class="size-16 rounded-md bg-surface object-contain"
              />
              <span class="w-40 truncate text-sm text-muted-foreground">
                {{ p.file ? "nommé à l'enregistrement" : p.image }}
              </span>
              <input
                v-model="p.label"
                :aria-label="`Libellé de la posture ${i + 1}`"
                placeholder="Libellé"
                class="min-w-0 flex-1 rounded-md border border-border bg-background px-2 py-1"
              />
              <Button
                type="button"
                variant="ghost"
                size="sm"
                :disabled="i === 0"
                data-action="posture-up"
                @click="movePosture(i, -1)"
              >
                Monter
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                :disabled="i === form.postures.length - 1"
                data-action="posture-down"
                @click="movePosture(i, 1)"
              >
                Descendre
              </Button>
              <Button type="button" variant="ghost" size="sm" @click="form.postures.splice(i, 1)">
                Retirer
              </Button>
            </div>
            <div
              class="flex flex-col items-start gap-2 border border-dashed border-border p-4"
              data-testid="dropzone"
              @dragover.prevent
              @drop.prevent="onDrop"
            >
              <p class="text-sm text-muted-foreground">
                Déposer un PNG ici{{
                  creating ? "" : " (envoyé tout de suite, à enregistrer ensuite)"
                }}
              </p>
              <label class="cursor-pointer text-sm underline underline-offset-4">
                ou choisir un fichier
                <input type="file" accept="image/png" multiple class="sr-only" @change="onPick" />
              </label>
            </div>
            <p v-if="fieldError('postures')" class="text-sm text-destructive">
              {{ fieldError("postures") }}
            </p>
          </fieldset>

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

          <div class="flex flex-wrap gap-3">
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

        <aside class="flex flex-col gap-2">
          <p class="text-sm text-muted-foreground">Aperçu (téléphone)</p>
          <div class="flex items-start gap-3 rounded-md border border-border p-3">
            <img
              v-if="form.postures[0]"
              :src="form.postures[0].url"
              :alt="form.postures[0].label"
              class="size-16 shrink-0 rounded-md bg-surface object-contain"
            />
            <div class="flex min-w-0 flex-col gap-0.5">
              <p class="text-lg font-medium">{{ form.name || "Sans nom" }}</p>
              <p class="text-muted-foreground">
                <DoseText :dose="form.dose" :base="form.dose" />
              </p>
              <p v-if="form.doseNote" class="text-sm text-muted-foreground">{{ form.doseNote }}</p>
              <p v-if="kit" class="text-sm text-muted-foreground">{{ kit }}</p>
            </div>
          </div>
          <ul v-if="form.cues.length" class="list-disc pl-5 text-sm">
            <li v-for="(c, i) in form.cues" :key="i">{{ c }}</li>
          </ul>
        </aside>
      </div>
    </template>
  </section>
</template>
