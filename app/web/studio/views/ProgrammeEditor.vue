<script setup lang="ts">
import { computed, onMounted, reactive, ref, toRaw, watch } from "vue";
import { RouterLink, useRoute, useRouter } from "vue-router";
import { Button } from "@/components/ui/button";
import {
  addBlock,
  doseAtBlock,
  nextProgramme,
  removeBlock,
  setMain,
} from "../../../domain/programme-edit";
import type { Day, Programme, ProgrammeFrontmatter } from "../../../domain/schema";
import { slugify } from "../../../domain/studio-edit";
import { mondayOf } from "../../../domain/week";
import { addWeeks } from "../../../domain/programme";
import { deleteNote, saveNote } from "../api";
import {
  blockRemovalBlocker,
  changeTargets,
  formProgramme,
  mondayOptions,
  programmeForm,
  programmeFrontmatter,
  programmePath,
  programmePayload,
  programmeSlugError,
  sameProgrammeForm,
  splitProgrammeErrors,
  studioClock,
  type ProgrammeForm,
} from "../programme";
import { useStudioStore } from "../store";
import { useNoteEditor } from "../useNoteEditor";
import CarryDialog from "../components/CarryDialog.vue";
import ChangesEditor from "../components/ChangesEditor.vue";
import InvalidNote from "../components/InvalidNote.vue";
import ListEditor from "../components/ListEditor.vue";
import ModifiedBanner from "../components/ModifiedBanner.vue";
import ProgrammeGrid from "../components/ProgrammeGrid.vue";
import { checkProgramme } from "../../../domain/rules";
import WeekTemplate from "../components/WeekTemplate.vue";

/** `slug` nul : création (de rien, ou à la suite de `?suite=<slug>`). */
const props = defineProps<{ slug: string | null }>();

const store = useStudioStore();
const route = useRoute();
const router = useRouter();
const today = studioClock.today();

const empty = (): ProgrammeForm => ({
  name: "",
  start: addWeeks(mondayOf(today), 1),
  goal: "",
  rules: [],
  blocks: [{ weeks: 1, days: {}, changes: [] }],
  body: "",
});
const creating = computed(() => props.slug === null);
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
const seances = computed(() => studio.value?.seances ?? []);
const programme = computed(() => studio.value?.programmes.find((p) => p.slug === props.slug));
const suite = computed(() =>
  creating.value && typeof route.query.suite === "string"
    ? studio.value?.programmes.find((p) => p.slug === route.query.suite)
    : undefined,
);
const path = computed(() => programmePath(slug.value));
const invalidNote = computed(() =>
  props.slug === null ? undefined : store.state?.invalid.find((i) => i.path === path.value),
);
const targets = computed(() => changeTargets(seances.value));
const starts = computed(() => mondayOptions(today, form.start));

const current = (): ProgrammeForm => programmeForm(programmeFrontmatter(form), form.body);
const frontmatter = (): ProgrammeFrontmatter => programmeFrontmatter(form);
const exercises = computed(() => studio.value?.exercises ?? []);
/** Vérifications sur le formulaire courant (saisies non enregistrées) ; jamais bloquantes. */
const warnings = computed(() => checkProgramme(frontmatter(), seances.value, exercises.value));
const totalWeeks = computed(() => form.blocks.reduce((n, b) => n + b.weeks, 0));
const preview = computed<Programme>(() => formProgramme(form, slug.value));
const heading = computed(() => {
  if (!creating.value) return form.name || slug.value;
  return suite.value ? `Nouveau à la suite de ${suite.value.name}` : "Nouveau programme";
});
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
  form.blocks = op(frontmatter()).blocks;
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
  form.blocks[bi]!.weeks = n;
}

function setValid(key: string, valid: boolean): void {
  if (valid) invalid.delete(key);
  else invalid.add(key);
}

const prefill = (bi: number) => (seance: string, step: string) =>
  doseAtBlock(frontmatter(), seances.value, bi - 1, seance, step);

const addRule = () => form.rules.push({ title: "", items: [] });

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
  if (programme.value) fill(programme.value);
}

const setDays = (bi: number, days: ProgrammeForm["blocks"][number]["days"]) =>
  (form.blocks[bi]!.days = days);
const main = (bi: number, day: Day, i: number) => edit((p) => setMain(p, bi, day, i));
</script>

<template>
  <section class="flex flex-col gap-4">
    <RouterLink to="/studio/programmes" class="text-sm underline underline-offset-4">
      ← Programmes
    </RouterLink>

    <InvalidNote v-if="invalidNote && store.state" :note="invalidNote" :root="store.state.root" />
    <p v-else-if="!creating && store.state && !programme">Programme « {{ slug }} » introuvable.</p>
    <p v-else-if="creating && route.query.suite && store.state && !suite">
      Programme « {{ route.query.suite }} » introuvable.
    </p>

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

      <form class="flex flex-col gap-4" novalidate @submit.prevent="save">
        <h1 class="text-xl font-semibold">
          {{ heading }}
        </h1>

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
          <p class="pb-1 text-sm" data-testid="total-weeks">
            Semaines : <strong>{{ totalWeeks }}</strong> (somme des blocs)
          </p>
        </div>
        <p v-if="creating && slug && slugError" class="text-sm text-destructive">
          {{ slugError }}
        </p>
        <ul v-if="Object.keys(split.fields).length" class="list-disc pl-5 text-sm text-destructive">
          <li v-for="(v, k) in split.fields" :key="k">{{ k }} : {{ v }}</li>
        </ul>
        <p v-if="!creating" class="text-sm text-muted-foreground">{{ path }}</p>

        <div class="flex flex-col gap-1">
          <label for="pr-goal" class="text-sm text-muted-foreground">Objectif</label>
          <input
            id="pr-goal"
            v-model="form.goal"
            data-field="goal"
            class="rounded-md border border-border bg-background px-2 py-1"
          />
        </div>

        <fieldset class="flex flex-col gap-3">
          <legend class="mb-1 font-semibold">Règles</legend>
          <div
            v-for="(rule, ri) in form.rules"
            :key="ri"
            class="flex flex-col gap-2 border-l-2 border-border pl-3"
          >
            <div class="flex items-end gap-2">
              <div class="flex flex-1 flex-col gap-1">
                <label :for="`pr-rule-${ri}`" class="text-sm text-muted-foreground">Titre</label>
                <input
                  :id="`pr-rule-${ri}`"
                  v-model="rule.title"
                  class="rounded-md border border-border bg-background px-2 py-1"
                />
              </div>
              <Button type="button" variant="outline" @click="form.rules.splice(ri, 1)">
                Retirer la règle
              </Button>
            </div>
            <ListEditor v-model="rule.items" label="Points" />
          </div>
          <Button type="button" variant="outline" class="self-start" @click="addRule">
            Ajouter une règle
          </Button>
        </fieldset>

        <div
          v-for="(b, bi) in form.blocks"
          :key="`${gen}-${bi}`"
          class="flex flex-col gap-3 border border-border p-3"
          data-testid="block"
        >
          <div class="flex flex-wrap items-end gap-3">
            <h2 class="font-semibold">Bloc {{ bi + 1 }}</h2>
            <div class="flex w-28 flex-col gap-1">
              <label :for="`pr-b${bi}-weeks`" class="text-sm text-muted-foreground">
                Semaines
              </label>
              <input
                :id="`pr-b${bi}-weeks`"
                :value="b.weeks"
                type="number"
                min="1"
                data-field="block-weeks"
                :aria-invalid="invalid.has(`${gen}:weeks:${bi}`) ? 'true' : undefined"
                class="rounded-md border border-border bg-background px-2 py-1"
                @input="setWeeks(bi, ($event.target as HTMLInputElement).value)"
              />
            </div>
            <Button
              type="button"
              variant="outline"
              :disabled="removalBlockers[bi] != null"
              data-action="remove-block"
              @click="dropBlock(bi)"
            >
              Supprimer le bloc
            </Button>
            <span
              v-if="removalBlockers[bi]"
              class="text-sm text-muted-foreground"
              data-testid="remove-block-reason"
            >
              {{ removalBlockers[bi] }}
            </span>
          </div>
          <p v-if="invalid.has(`${gen}:weeks:${bi}`)" class="text-sm text-destructive">
            Semaines : un entier, 1 au moins.
          </p>
          <ul v-if="split.blocks[bi]" class="list-disc pl-5 text-sm text-destructive">
            <li v-for="e in split.blocks[bi]" :key="e">{{ e }}</li>
          </ul>
          <WeekTemplate
            :days="b.days"
            :seances="seances"
            :warnings="warnings"
            :block="bi"
            @update:days="setDays(bi, $event)"
            @main="(day, i) => main(bi, day, i)"
          />
          <ChangesEditor
            v-if="bi > 0"
            v-model:changes="b.changes"
            :targets="targets"
            :prefill="prefill(bi)"
            @valid="setValid(`${gen}:changes:${bi}`, $event)"
          />
        </div>
        <Button
          type="button"
          variant="outline"
          class="self-start"
          data-action="add-block"
          @click="edit(addBlock)"
        >
          Ajouter un bloc
        </Button>

        <div class="flex flex-col gap-1">
          <label for="pr-body" class="text-sm text-muted-foreground">Corps de la note</label>
          <textarea
            id="pr-body"
            v-model="form.body"
            rows="4"
            class="rounded-md border border-border bg-background px-2 py-1"
          />
        </div>

        <div class="flex flex-wrap gap-3">
          <Button type="submit" :disabled="!canSave" data-testid="save">
            {{ creating ? "Créer" : "Enregistrer" }}
          </Button>
          <Button
            v-if="!creating"
            type="button"
            variant="destructive"
            :disabled="busy"
            data-testid="delete"
            @click="remove"
          >
            Supprimer
          </Button>
        </div>
      </form>

      <section class="flex flex-col gap-2">
        <h2 class="font-semibold">Niveaux</h2>
        <CarryDialog
          v-if="!creating && programme"
          :slug="programme.slug"
          :blocked="dirty ? 'Enregistrer d\'abord le programme' : null"
        />
        <CarryDialog v-else-if="suite" :slug="suite.slug" />
        <p v-else class="text-sm text-muted-foreground">Enregistrer d'abord le programme.</p>
      </section>

      <section class="flex flex-col gap-2">
        <h2 class="font-semibold">Grille (formulaire en cours)</h2>
        <ProgrammeGrid :programme="preview" :seances="seances" />
      </section>
    </template>
  </section>
</template>
