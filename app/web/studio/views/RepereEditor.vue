<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import { Button } from "@/components/ui/button";
import { MOVEMENTS } from "../../../domain/schema";
import { MOVEMENT_LABELS } from "../../../domain/body";
import { slugify } from "../../../domain/studio-edit";
import { deleteNote, saveNote } from "../api";
import BilanPreview from "../components/BilanPreview.vue";
import InvalidNote from "../components/InvalidNote.vue";
import ListEditor from "../components/ListEditor.vue";
import PalierList from "../components/PalierList.vue";
import ModifiedBanner from "../components/ModifiedBanner.vue";
import SaveBar from "../components/SaveBar.vue";
import StudioPage from "../components/StudioPage.vue";
import {
  emptyRepereForm,
  hasPaliers,
  isValued,
  paliersChange,
  referencePath,
  repereDirty,
  repereErrors,
  repereForm,
  repereFrontmatter,
  repereSlug,
  type RepereForm,
} from "../repere";
import { useStudioStore } from "../store";
import { useNoteEditor } from "../useNoteEditor";

/** `slug` nul : création d'un test (repère). */
const props = defineProps<{ slug: string | null }>();

const store = useStudioStore();
const router = useRouter();
const route = useRoute();

const PARTS = [
  { value: "force", label: "Force" },
  { value: "geste", label: "Gestes" },
  { value: "souplesse", label: "Souplesse" },
  { value: "mesure", label: "Mesures" },
] as const;
const KINDS = [
  { value: "nombre", label: "Nombre (répétitions)" },
  { value: "temps", label: "Temps (secondes)" },
  { value: "distance", label: "Distance (km)" },
  { value: "poids", label: "Poids (kilos)" },
  { value: "longueur", label: "Longueur (cm)" },
  { value: "palier", label: "Palier (marches en mots)" },
] as const;

const creating = computed(() => props.slug === null);
const form = reactive<RepereForm>(emptyRepereForm());
const snapshot = ref<RepereForm>(emptyRepereForm());
const loaded = ref(false);
const base = ref<string | null>(null);
const slug = ref(props.slug ?? "");
const slugTouched = ref(false);

const repere = computed(() => store.state?.studio.reperes?.find((r) => r.slug === props.slug));
const path = computed(() => referencePath(slug.value));
const invalid = computed(() =>
  props.slug === null ? undefined : store.state?.invalid.find((i) => i.path === path.value),
);
const taken = computed(() => (store.state?.studio.reperes ?? []).map((r) => r.slug));

const dirty = computed(() => repereDirty(form, snapshot.value));
const title = computed(() =>
  creating.value ? "Nouveau test" : (repere.value?.label ?? slug.value),
);
const crumbs = computed(() => [{ label: "Tests", to: "/studio/tests" }, { label: title.value }]);
const changes = computed(() => {
  if (creating.value) return [];
  const a = repereFrontmatter(snapshot.value);
  const b = repereFrontmatter(form);
  return [...new Set([...Object.keys(a), ...Object.keys(b)])]
    .filter((k) => JSON.stringify(a[k]) !== JSON.stringify(b[k]))
    .map((k) => FIELD_LABELS[k] ?? k);
});
const FIELD_LABELS: Record<string, string> = {
  label: "Libellé",
  question: "Question",
  part: "Partie",
  how: "Comment faire",
  every: "Rythme",
  order: "Ordre",
  status: "En pause",
  statusNote: "Note de pause",
  decides: "Ce que ça change",
  movements: "Gestes",
  depart: "Bilan de départ",
  amount: "Quantité",
  debut: "Première marche",
  paliers: "Paliers",
  images: "Images",
};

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
      ? `Suppression refusée : test cité par ${res.usedBy.join(", ")}.`
      : res.error,
});

function fill(r: NonNullable<typeof repere.value>): void {
  Object.assign(form, repereForm(r));
  snapshot.value = repereForm(r);
  base.value = store.version(path.value);
  conflict.value = false;
  loaded.value = true;
}

// Route réutilisée d'un test à l'autre : repartir de zéro (slug, base, formulaire).
watch(
  () => props.slug,
  (next, prev) => {
    if (next === prev) return;
    slug.value = next ?? "";
    loaded.value = false;
    base.value = null;
    conflict.value = false;
  },
);

// Même règle que les autres éditeurs : un formulaire intact suit la note ; modifié, le bandeau décide.
watch(
  () => [repere.value, store.version(path.value)] as const,
  ([r, version]) => {
    if (!r || creating.value) return;
    if (!loaded.value || (version !== base.value && !dirty.value && !conflict.value)) fill(r);
  },
  { immediate: true },
);

// Création : le slug suit le libellé tant qu'il n'est pas édité à la main.
watch(
  () => form.label,
  (label) => {
    if (creating.value && !slugTouched.value) slug.value = repereSlug(label);
  },
);

/** Création `?depuis=<slug>` : le formulaire part d'une copie (sans le slug ni l'ordre de départ). */
const copyOf = computed(() => (creating.value ? String(route.query.depuis ?? "") : ""));
function fillCopy(): void {
  const src = store.state?.studio.reperes?.find((r) => r.slug === copyOf.value);
  if (!src || form.label) return;
  const f = repereForm(src);
  Object.assign(form, { ...f, label: `${f.label} (copie)`, depart: false, objectifs: [] });
}
watch(() => [copyOf.value, store.state] as const, fillCopy, { immediate: true });

onMounted(() => {
  if (!store.state) void store.load();
});

function duplicate(): void {
  void router.push({ name: "studio-test-new", query: { depuis: slug.value } });
}

const slugError = computed(() => {
  if (!creating.value) return null;
  if (!slug.value) return "Slug requis.";
  if (slugify(slug.value) !== slug.value) return "Slug invalide (a-z, 0-9, -).";
  return taken.value.includes(slug.value) ? "Ce slug existe déjà." : null;
});
const formErrors = computed(() => repereErrors(form));
const errorOf = (field: string) =>
  fields.value[field] ?? formErrors.value.find((e) => e.field === field)?.message ?? null;
const otherFields = computed(() =>
  Object.entries(fields.value).filter(([k]) => !["label", "question", "every"].includes(k)),
);
const UNITS: Partial<Record<string, string>> = {
  nombre: "répétitions",
  temps: "secondes",
  distance: "km",
  poids: "kg",
  longueur: "cm",
};
const renumbering = computed(
  () => !creating.value && paliersChange(snapshot.value.paliers, form.paliers) === "renumerote",
);
const canSave = computed(
  () =>
    !busy.value &&
    !renumbering.value &&
    formErrors.value.length === 0 &&
    (!creating.value || slugError.value === null),
);

async function save(): Promise<void> {
  if (!canSave.value) return;
  if (!confirmComments(path.value)) return;
  resetErrors();
  busy.value = true;
  try {
    const res = await saveNote({
      kind: "repere",
      slug: slug.value,
      base: creating.value ? null : base.value,
      data: repereFrontmatter(form),
    });
    if (!res.ok) return showFailure(res);
    store.apply(res.data);
    if (creating.value) {
      await leave(() => router.replace({ name: "studio-test", params: { slug: slug.value } }));
      return;
    }
    snapshot.value = {
      ...form,
      how: [...form.how],
      movements: [...form.movements],
      paliers: [...form.paliers],
      images: [...form.images],
    };
    base.value = store.version(path.value);
  } finally {
    busy.value = false;
  }
}

async function remove(): Promise<void> {
  resetErrors();
  if (!window.confirm(`Supprimer le test « ${form.label} » ?`)) return;
  busy.value = true;
  const res = await deleteNote({ kind: "repere", slug: slug.value, base: base.value ?? "" });
  busy.value = false;
  if (!res.ok) return showFailure(res);
  store.apply(res.data);
  await leave(() => router.push({ name: "studio-tests" }));
}

function cancelEdit(): void {
  const s = snapshot.value;
  Object.assign(form, {
    ...s,
    how: [...s.how],
    movements: [...s.movements],
    paliers: [...s.paliers],
    images: [...s.images],
  });
  resetErrors();
}

async function reload(): Promise<void> {
  await store.load();
  loaded.value = false;
  if (repere.value) fill(repere.value);
}

const toggleMovement = (m: (typeof MOVEMENTS)[number]) => {
  form.movements = form.movements.includes(m)
    ? form.movements.filter((x) => x !== m)
    : [...form.movements, m];
};
const ligneText = (l: RepereForm["lignes"][number]) =>
  `${l.libelle} (${String(l.valeur).replace(".", ",")})`;
const input = "rounded-md border border-border bg-background px-2 py-1";
</script>

<template>
  <StudioPage :crumbs="crumbs" :title="title">
    <InvalidNote v-if="invalid && store.state" :note="invalid" :root="store.state.root" />
    <p v-else-if="!creating && store.state && !repere">Test « {{ slug }} » introuvable.</p>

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

      <form id="re-form" class="flex flex-col gap-4" novalidate @submit.prevent="save">
        <div class="flex flex-col gap-1">
          <label for="re-label" class="text-sm text-muted-foreground">Libellé</label>
          <input id="re-label" v-model="form.label" data-field="label" :class="input" />
          <p v-if="errorOf('label')" class="text-sm text-destructive" data-testid="label-error">
            {{ errorOf("label") }}
          </p>
        </div>
        <div class="flex flex-col gap-1">
          <label for="re-question" class="text-sm text-muted-foreground">
            Question (titre de l'écran du bilan ; vide : le libellé)
          </label>
          <input id="re-question" v-model="form.question" data-field="question" :class="input" />
        </div>

        <div class="flex flex-wrap items-end gap-4">
          <div class="flex flex-col gap-1">
            <label for="re-part" class="text-sm text-muted-foreground">Partie</label>
            <select id="re-part" v-model="form.part" data-field="part" :class="input">
              <option value="">Mesures (par défaut)</option>
              <option v-for="p in PARTS" :key="p.value" :value="p.value">{{ p.label }}</option>
            </select>
          </div>
          <div class="flex flex-col gap-1">
            <label for="re-kind" class="text-sm text-muted-foreground">
              Type{{
                creating
                  ? ""
                  : ` (figé : il change le sens des ${hasPaliers(form.kind) ? "paliers" : "résultats"})`
              }}
            </label>
            <select
              id="re-kind"
              v-model="form.kind"
              data-field="kind"
              :disabled="!creating"
              :class="input"
            >
              <option v-for="k in KINDS" :key="k.value" :value="k.value">{{ k.label }}</option>
            </select>
          </div>
          <div v-if="form.kind === 'palier'" class="flex flex-col gap-1">
            <label for="re-amount" class="text-sm text-muted-foreground">Quantité</label>
            <select id="re-amount" v-model="form.amount" data-field="amount" :class="input">
              <option value="">Aucune</option>
              <option value="fois">Nombre de fois</option>
              <option value="secondes">Secondes</option>
            </select>
          </div>
          <div v-if="form.kind === 'palier'" class="flex flex-col gap-1">
            <label for="re-debut" class="text-sm text-muted-foreground">
              Commencer par (0 : rien de proposé)
            </label>
            <input
              id="re-debut"
              v-model.number="form.debut"
              data-field="debut"
              type="number"
              min="0"
              class="w-24"
              :class="input"
            />
            <p v-if="errorOf('debut')" class="text-sm text-destructive" data-testid="debut-error">
              {{ errorOf("debut") }}
            </p>
          </div>
        </div>

        <ListEditor v-model="form.how" label="Comment faire" />

        <div class="flex flex-col gap-1">
          <label for="re-decides" class="text-sm text-muted-foreground">
            Ce que ça change (une phrase, montrée après un relevé)
          </label>
          <input id="re-decides" v-model="form.decides" data-field="decides" :class="input" />
        </div>

        <!-- Sans paliers, aucun geste à cocher ; un choix déjà fait reste visible, donc jamais gardé en silence. -->
        <fieldset
          v-if="hasPaliers(form.kind) || form.movements.length"
          class="flex flex-wrap gap-x-4 gap-y-1"
        >
          <legend class="mb-1 text-sm text-muted-foreground">Gestes mesurés</legend>
          <label v-for="m in MOVEMENTS" :key="m" class="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              :checked="form.movements.includes(m)"
              :data-movement="m"
              @change="toggleMovement(m)"
            />
            {{ MOVEMENT_LABELS[m] }}
          </label>
        </fieldset>

        <div class="flex flex-wrap items-end gap-4">
          <div class="flex flex-col gap-1">
            <label for="re-every" class="text-sm text-muted-foreground"
              >Toutes les n semaines</label
            >
            <input
              id="re-every"
              v-model.number="form.every"
              data-field="every"
              type="number"
              min="1"
              class="w-24"
              :class="input"
            />
            <p v-if="errorOf('every')" class="text-sm text-destructive" data-testid="every-error">
              {{ errorOf("every") }}
            </p>
          </div>
          <div class="flex flex-col gap-1">
            <label for="re-order" class="text-sm text-muted-foreground">Ordre</label>
            <input
              id="re-order"
              v-model.number="form.order"
              data-field="order"
              type="number"
              min="0"
              class="w-24"
              :class="input"
            />
          </div>
          <label v-if="form.kind === 'palier'" class="flex items-center gap-2 pb-1 text-sm">
            <input v-model="form.sides" type="checkbox" data-field="sides" />
            Un côté puis l'autre
          </label>
          <label v-if="hasPaliers(form.kind)" class="flex items-center gap-2 pb-1 text-sm">
            <input v-model="form.depart" type="checkbox" data-field="depart" />
            Bilan de départ
          </label>
          <label class="flex items-center gap-2 pb-1 text-sm">
            <input v-model="form.paused" type="checkbox" data-field="paused" />
            En pause
          </label>
        </div>
        <div v-if="form.paused" class="flex flex-col gap-1">
          <label for="re-status" class="text-sm text-muted-foreground">Note de pause</label>
          <input id="re-status" v-model="form.statusNote" data-field="statusNote" :class="input" />
        </div>

        <div v-if="form.objectifs.length" class="text-sm text-muted-foreground">
          Objectifs servis (lecture seule, pour le coach) : {{ form.objectifs.join(", ") }}
        </div>

        <div v-if="form.lignes.length" data-testid="lignes" class="text-sm text-muted-foreground">
          Lignes sur la courbe (lecture seule, à changer dans la note) :
          {{ form.lignes.map(ligneText).join(", ") }}
        </div>

        <PalierList
          v-if="hasPaliers(form.kind)"
          v-model:paliers="form.paliers"
          v-model:images="form.images"
          :exercises="store.state?.studio.exercises ?? []"
          :numeric="isValued(form.kind)"
          :unit="UNITS[form.kind]"
          :locked="creating ? 0 : snapshot.paliers.length"
        />
        <p v-if="errorOf('paliers')" class="text-sm text-destructive" data-testid="paliers-error">
          {{ errorOf("paliers") }}
        </p>
        <p v-if="errorOf('images')" class="text-sm text-destructive" data-testid="images-error">
          {{ errorOf("images") }}
        </p>
        <p v-if="renumbering" class="text-sm text-destructive" data-testid="renumber-error">
          Des relevés existent : retirer, insérer ou échanger des paliers les fausserait. Ajoute à
          la fin ou retouche seulement un texte.
        </p>

        <div class="flex min-w-64 flex-col gap-1">
          <label for="re-slug" class="text-sm text-muted-foreground">
            Slug (nom du fichier{{ creating ? ", figé à la création" : "" }})
          </label>
          <input
            id="re-slug"
            v-model="slug"
            data-field="slug"
            :readonly="!creating"
            class="read-only:text-muted-foreground"
            :class="input"
            @input="slugTouched = true"
          />
        </div>
        <p v-if="creating && slug && slugError" class="text-sm text-destructive">{{ slugError }}</p>
        <p v-if="!creating" class="text-sm text-muted-foreground">{{ path }}</p>
      </form>
    </template>

    <template #aside>
      <div class="p-6">
        <BilanPreview
          :question="form.question.trim() || form.label"
          :kind="form.kind"
          :paliers="form.paliers"
          :images="form.images"
          :exercises="store.state?.studio.exercises ?? []"
          :unit="UNITS[form.kind]"
        />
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
            data-testid="duplicate"
            @click="duplicate"
          >
            Dupliquer
          </Button>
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
            form="re-form"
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
