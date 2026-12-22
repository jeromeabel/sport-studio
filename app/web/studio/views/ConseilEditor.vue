<script setup lang="ts">
import { computed, inject, onMounted, reactive, ref, watch, type Ref } from "vue";
import { useRoute, useRouter } from "vue-router";
import { Button } from "@/components/ui/button";
import {
  CONSEIL_SOURCES,
  ConseilFrontmatter,
  ConseilText,
  type Conseil,
} from "../../../domain/conseil";
import { CONSEIL_MAX } from "../../../domain/conseil";
import { slugify } from "../../../domain/studio-edit";
import { deleteNote, saveNote } from "../api";
import InvalidNote from "../components/InvalidNote.vue";
import ModifiedBanner from "../components/ModifiedBanner.vue";
import PhonePreview from "../components/PhonePreview.vue";
import SaveBar from "../components/SaveBar.vue";
import StudioPage from "../components/StudioPage.vue";
import {
  conseilChanges,
  conseilPath,
  conseilPhoneLine,
  conseilPayload,
  conseilToForm,
  formAnchor,
  sameConseilForm,
  suggestSlug,
  type ConseilForm,
} from "../conseils";
import type { PhoneTarget } from "../phone";
import { studioClock } from "../programme";
import { useStudioStore } from "../store";
import { useNoteEditor } from "../useNoteEditor";

/** `slug` nul : création d'un conseil. */
const props = defineProps<{ slug: string | null }>();

const store = useStudioStore();
const router = useRouter();
const route = useRoute();

const creating = computed(() => props.slug === null);
const fromQuery = (): Pick<ConseilForm, "kind" | "target"> => {
  const { exercice, seance } = route.query;
  if (typeof seance === "string") return { kind: "seance", target: seance };
  return { kind: "exercice", target: typeof exercice === "string" ? exercice : "" };
};
const empty = (): ConseilForm => ({
  text: "",
  source: "moi",
  ...fromQuery(),
  date: studioClock.today(),
  ref: "",
  active: true,
  body: "",
});

const form = reactive<ConseilForm>(empty());
const snapshot = ref<ConseilForm>(empty());
const loaded = ref(false);
const base = ref<string | null>(null);
const slug = ref(props.slug ?? "");
const slugTouched = ref(false);

const conseil = computed(() => store.state?.studio.conseils.find((c) => c.slug === props.slug));
const path = computed(() => conseilPath(slug.value));
const invalid = computed(() =>
  props.slug === null ? undefined : store.state?.invalid.find((i) => i.path === path.value),
);
const exercises = computed(() => store.state?.studio.exercises ?? []);
const seances = computed(() => store.state?.studio.seances ?? []);
const taken = computed(() => (store.state?.studio.conseils ?? []).map((c) => c.slug));

const dirty = computed(() => !sameConseilForm(form, snapshot.value));
const changes = computed(() => (creating.value ? [] : conseilChanges(snapshot.value, form)));
const phoneLine = computed(() => conseilPhoneLine(form));
/** Ce qu'elle vise, en mots ; à défaut (note illisible), le nom de la note. */
const aim = computed(() => {
  const a = conseil.value?.anchor;
  if (!a) return null;
  return "exercice" in a
    ? exercises.value.find((e) => e.slug === a.exercice)?.name
    : seances.value.find((s) => s.slug === a.seance)?.title;
});
const title = computed(() =>
  creating.value ? "Nouvelle consigne" : aim.value ? `Consigne : ${aim.value}` : slug.value,
);
const crumbs = computed(() => [
  { label: "Mes consignes", to: "/studio/conseils" },
  { label: title.value },
]);

const phoneTarget = inject<Ref<PhoneTarget>>("studioPhoneTarget", ref({ kind: "accueil" }));
watch(
  () => [form.kind, form.target] as const,
  ([kind, target]) => {
    if (target)
      phoneTarget.value = { kind: kind === "exercice" ? "exercice" : "seance", slug: target };
    else phoneTarget.value = { kind: "accueil" };
  },
  { immediate: true },
);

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
} = useNoteEditor({ creating, dirty, describe: (res) => res.error });

function fill(c: Conseil): void {
  Object.assign(form, conseilToForm(c));
  snapshot.value = { ...conseilToForm(c) };
  base.value = store.version(path.value);
  conflict.value = false;
  loaded.value = true;
}

// Même règle que les autres éditeurs : un formulaire intact suit la note ; modifié, le bandeau décide.
watch(
  () => [conseil.value, store.version(path.value)] as const,
  ([c, version]) => {
    if (!c || creating.value) return;
    if (!loaded.value || (version !== base.value && !dirty.value && !conflict.value)) fill(c);
  },
  { immediate: true },
);

// Création : le slug suit l'ancre (`<ancre>-<n>`) tant qu'il n'est pas édité à la main.
watch(
  () => [form.kind, form.target, taken.value] as const,
  () => {
    if (creating.value && !slugTouched.value) {
      slug.value = suggestSlug(form.target ? formAnchor(form) : null, taken.value);
    }
  },
  { immediate: true },
);

onMounted(() => {
  if (!store.state) void store.load();
});

const slugError = computed(() => {
  if (!creating.value) return null;
  if (!slug.value) return "Slug requis.";
  if (slugify(slug.value) !== slug.value) return "Slug invalide (a-z, 0-9, -).";
  return taken.value.includes(slug.value) ? "Ce slug existe déjà." : null;
});
const targets = computed(() =>
  form.kind === "exercice"
    ? exercises.value.map((e) => ({ value: e.slug, label: e.name }))
    : seances.value.map((s) => ({ value: s.slug, label: s.title })),
);
const length = computed(() => form.text.length);
const TEXT_MESSAGE = "une seule ligne, 120 caractères au plus";
const pasteRefused = ref(false);
/** Un `<input>` aplatit silencieusement les retours à la ligne collés : on refuse à voix haute. */
function onPaste(e: ClipboardEvent): void {
  if (/[\r\n]/.test(e.clipboardData?.getData("text") ?? "")) {
    e.preventDefault();
    pasteRefused.value = true;
  }
}
const textError = computed(
  () =>
    (pasteRefused.value ? TEXT_MESSAGE : null) ??
    fields.value.text ??
    (form.text !== "" && !ConseilText.safeParse(form.text).success ? TEXT_MESSAGE : null),
);
const dateError = computed(() => {
  const r = ConseilFrontmatter.shape.date.safeParse(form.date);
  return r.success ? null : (r.error.issues[0]?.message ?? "date invalide");
});
const otherFields = computed(() => Object.entries(fields.value).filter(([k]) => k !== "text"));
const canSave = computed(
  () =>
    !busy.value &&
    form.text.trim().length > 0 &&
    textError.value === null &&
    dateError.value === null &&
    form.target !== "" &&
    (!creating.value || slugError.value === null),
);

async function save(): Promise<void> {
  if (!canSave.value) return;
  if (!confirmComments(path.value)) return;
  resetErrors();
  busy.value = true;
  try {
    const res = await saveNote({
      kind: "conseil",
      slug: slug.value,
      base: creating.value ? null : base.value,
      ...conseilPayload({ ...form }),
    });
    if (!res.ok) return showFailure(res);
    store.apply(res.data);
    if (creating.value) {
      await leave(() => router.replace({ name: "studio-conseil", params: { slug: slug.value } }));
      return;
    }
    base.value = store.version(path.value);
    snapshot.value = { ...form };
  } finally {
    busy.value = false;
  }
}

async function remove(): Promise<void> {
  resetErrors();
  if (!window.confirm(`Supprimer le conseil « ${form.text} » ?`)) return;
  busy.value = true;
  const res = await deleteNote({ kind: "conseil", slug: slug.value, base: base.value ?? "" });
  busy.value = false;
  if (!res.ok) return showFailure(res);
  store.apply(res.data);
  await leave(() => router.push({ name: "studio-conseils" }));
}

function cancelEdit(): void {
  Object.assign(form, snapshot.value);
  resetErrors();
}

async function reload(): Promise<void> {
  await store.load();
  loaded.value = false;
  if (conseil.value) fill(conseil.value);
}
</script>

<template>
  <StudioPage :crumbs="crumbs" :title="title">
    <InvalidNote v-if="invalid && store.state" :note="invalid" :root="store.state.root" />
    <p v-else-if="!creating && store.state && !conseil">Conseil « {{ slug }} » introuvable.</p>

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
        <p v-if="message" class="whitespace-pre-line">{{ message }}</p>
        <ul v-if="errors.length || otherFields.length" class="list-disc pl-5 text-sm">
          <li v-for="e in errors" :key="e">{{ e }}</li>
          <li v-for="[k, v] in otherFields" :key="k">{{ k }} : {{ v }}</li>
        </ul>
      </div>

      <form id="co-form" class="flex flex-col gap-4" novalidate @submit.prevent="save">
        <div class="flex flex-col gap-1">
          <label for="co-text" class="text-sm text-muted-foreground">
            Texte (une ligne, affichée telle quelle)
          </label>
          <input
            id="co-text"
            v-model="form.text"
            data-field="text"
            class="rounded-md border border-border bg-background px-2 py-1"
            @paste="onPaste"
            @input="pasteRefused = false"
          />
          <p
            class="text-sm"
            :class="length > CONSEIL_MAX ? 'text-destructive' : 'text-muted-foreground'"
            data-testid="counter"
          >
            {{ length }}/{{ CONSEIL_MAX }}
          </p>
          <p v-if="textError" class="text-sm text-destructive" data-testid="text-error">
            {{ textError }}
          </p>
        </div>

        <div class="flex flex-wrap items-end gap-4">
          <div class="flex flex-col gap-1">
            <label for="co-source" class="text-sm text-muted-foreground">Source</label>
            <select
              id="co-source"
              v-model="form.source"
              data-field="source"
              class="rounded-md border border-border bg-background px-2 py-1"
            >
              <option v-for="s in CONSEIL_SOURCES" :key="s" :value="s">{{ s }}</option>
            </select>
          </div>
          <div class="flex flex-col gap-1">
            <label for="co-kind" class="text-sm text-muted-foreground">Ancre</label>
            <select
              id="co-kind"
              v-model="form.kind"
              data-field="kind"
              class="rounded-md border border-border bg-background px-2 py-1"
              @change="form.target = ''"
            >
              <option value="exercice">exercice</option>
              <option value="seance">séance</option>
            </select>
          </div>
          <div class="flex min-w-64 flex-col gap-1">
            <label for="co-target" class="text-sm text-muted-foreground">
              {{ form.kind === "exercice" ? "Exercice" : "Séance" }}
            </label>
            <select
              id="co-target"
              v-model="form.target"
              data-field="target"
              class="rounded-md border border-border bg-background px-2 py-1"
            >
              <option value="" disabled>—</option>
              <option
                v-if="form.target && !targets.some((t) => t.value === form.target)"
                :value="form.target"
              >
                {{ form.target }} (introuvable)
              </option>
              <option v-for="t in targets" :key="t.value" :value="t.value">{{ t.label }}</option>
            </select>
          </div>
          <label class="flex items-center gap-2 pb-1 text-sm">
            <input v-model="form.active" type="checkbox" data-field="active" />
            Actif
          </label>
        </div>
        <p
          v-if="form.source === 'soignant'"
          class="text-sm text-muted-foreground"
          data-testid="source-help"
        >
          extrait exact de l'avis, cité tel quel, daté
        </p>

        <div class="flex flex-wrap items-end gap-4">
          <div class="flex flex-col gap-1">
            <label for="co-date" class="text-sm text-muted-foreground">Date</label>
            <input
              id="co-date"
              v-model="form.date"
              data-field="date"
              placeholder="AAAA-MM-JJ"
              class="rounded-md border border-border bg-background px-2 py-1"
            />
            <p v-if="dateError" class="text-sm text-destructive" data-testid="date-error">
              {{ dateError }}
            </p>
          </div>
          <div class="flex min-w-64 flex-1 flex-col gap-1">
            <label for="co-ref" class="text-sm text-muted-foreground"
              >Référence (optionnelle)</label
            >
            <input
              id="co-ref"
              v-model="form.ref"
              data-field="ref"
              class="rounded-md border border-border bg-background px-2 py-1"
            />
          </div>
          <div class="flex min-w-64 flex-col gap-1">
            <label for="co-slug" class="text-sm text-muted-foreground">
              Slug (nom du fichier{{ creating ? ", figé à la création" : "" }})
            </label>
            <input
              id="co-slug"
              v-model="slug"
              data-field="slug"
              :readonly="!creating"
              class="rounded-md border border-border bg-background px-2 py-1 read-only:text-muted-foreground"
              @input="slugTouched = true"
            />
          </div>
        </div>
        <p v-if="creating && slug && slugError" class="text-sm text-destructive">{{ slugError }}</p>
        <p v-if="!creating" class="text-sm text-muted-foreground">{{ path }}</p>

        <div class="flex flex-col gap-1">
          <label for="co-body" class="text-sm text-muted-foreground">
            Corps de la note (raisonnement, détail)
          </label>
          <textarea
            id="co-body"
            v-model="form.body"
            rows="4"
            class="rounded-md border border-border bg-background px-2 py-1"
          />
        </div>
      </form>
    </template>

    <template #aside>
      <div class="p-6">
        <PhonePreview :conseil="phoneLine" :target="phoneTarget" />
      </div>
    </template>

    <template v-if="creating || loaded" #bar>
      <SaveBar :dirty="dirty || creating" :changes="changes" :busy="busy" @cancel="cancelEdit">
        <template #actions>
          <Button
            v-if="!creating"
            type="button"
            variant="outline"
            size="xl"
            :disabled="busy"
            data-testid="delete"
            @click="remove"
          >
            Supprimer
          </Button>
          <Button
            type="submit"
            form="co-form"
            :variant="dirty || creating ? 'default' : 'outline'"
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
