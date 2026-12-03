<script setup lang="ts">
import { computed, inject, onMounted, reactive, ref, toRaw, watch, type Ref } from "vue";
import { RouterLink, useRoute, useRouter } from "vue-router";
import { Button } from "@/components/ui/button";
import {
  addBlock,
  doseAtBlock,
  nextProgramme,
  removeBlock,
  setMain,
} from "../../../domain/programme-edit";
import type { Day, DayItem, Programme, ProgrammeFrontmatter } from "../../../domain/schema";
import { slugify } from "../../../domain/studio-edit";
import { dayOf, mondayOf } from "../../../domain/week";
import { addWeeks } from "../../../domain/programme";
import { deleteNote, saveNote } from "../api";
import { dayPanelModel } from "../day";
import type { PhoneTarget } from "../phone";
import {
  addDayItem,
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
  removeDayItem,
  rulesLine,
  sameProgrammeForm,
  setDayMain,
  setDayNote,
  splitProgrammeErrors,
  type ProgrammeForm,
} from "../programme";
import { useStudioStore } from "../store";
import { useNoteEditor } from "../useNoteEditor";
import { useStudioToday } from "../useStudioToday";
import CarryDialog from "../components/CarryDialog.vue";
import BlockEditor from "../components/BlockEditor.vue";
import InvalidNote from "../components/InvalidNote.vue";
import ModifiedBanner from "../components/ModifiedBanner.vue";
import ProgrammeGrid from "../components/ProgrammeGrid.vue";
import { checkProgramme } from "../../../domain/rules";
import RulesEditor from "../components/RulesEditor.vue";
import SaveBar from "../components/SaveBar.vue";
import StudioDayPanel from "../components/StudioDayPanel.vue";
import StudioPage from "../components/StudioPage.vue";

/**
 * Page d'un programme : grille en tête (un clic ouvre le jour dans le panneau de droite), blocs et
 * changements, puis Identité, Règles et Niveaux repliés. Une seule barre d'enregistrement, celle de
 * la page : le panneau du jour modifie le formulaire, rien n'est écrit avant « Enregistrer ».
 * `slug` nul : création (de rien, ou à la suite de `?suite=<slug>`).
 */
const props = defineProps<{ slug: string | null }>();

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
const starts = computed(() => mondayOptions(today.value, form.start));

const current = (): ProgrammeForm => programmeForm(programmeFrontmatter(form), form.body);
const frontmatter = (): ProgrammeFrontmatter => programmeFrontmatter(form);
const exercises = computed(() => studio.value?.exercises ?? []);
/** Vérifications sur le formulaire courant (saisies non enregistrées) ; jamais bloquantes. */
const warnings = computed(() => checkProgramme(frontmatter(), seances.value, exercises.value));
const totalWeeks = computed(() => form.blocks.reduce((n, b) => n + b.weeks, 0));
const preview = computed<Programme>(() => formProgramme(form, slug.value));
const summary = computed(() =>
  programmeSummary({ start: form.start, weeks: totalWeeks.value, goal: form.goal }),
);
const identity = computed(() =>
  identityLine({ name: form.name, start: form.start, weeks: totalWeeks.value, goal: form.goal }),
);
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

// --- Panneau du jour -----------------------------------------------------------------------

/**
 * Aujourd'hui ouvert d'office s'il tombe dans le programme, une fois le programme chargé (adresse
 * tapée : l'état arrive après le montage) ; changer de jour garde les saisies.
 */
const openDate = ref<string | null>(null);
let defaulted = false;
watch(
  () => (creating.value || loaded.value ? preview.value : null),
  (p) => {
    if (defaulted || !p) return;
    defaulted = true;
    if (dayPanelModel(p, seances.value, today.value, today.value)) openDate.value = today.value;
  },
  { immediate: true },
);
// Minuit passé : le jour ouvert d'office suit, s'il n'est ni changé à la main ni le programme modifié.
watch(today, (t, old) => {
  if (openDate.value !== old || dirty.value) return;
  openDate.value = dayPanelModel(preview.value, seances.value, t, t) ? t : null;
});
watch(
  openDate,
  (date) => (phoneTarget.value = date ? { kind: "jour", date } : { kind: "accueil" }),
  { immediate: true },
);
const panel = computed(() =>
  openDate.value ? dayPanelModel(preview.value, seances.value, openDate.value, today.value) : null,
);

function editDay(
  f: (days: Programme["blocks"][number]["days"], day: Day) => Programme["blocks"][number]["days"],
): void {
  const m = panel.value;
  const block = m ? form.blocks[m.blockIndex] : undefined;
  if (!block || !openDate.value) return;
  block.days = f(block.days, dayOf(openDate.value));
}
const setDayMainItem = (seance: string) => editDay((days, day) => setDayMain(days, day, seance));
const addOptional = (item: DayItem) => editDay((days, day) => addDayItem(days, day, item));
const removeOptional = (index: number) => editDay((days, day) => removeDayItem(days, day, index));
const setNote = (note: string) => editDay((days, day) => setDayNote(days, day, note));
const openSeance = (s: string) => void router.push(`/studio/seances/${s}`);

function cancel(): void {
  Object.assign(form, structuredClone(toRaw(snapshot.value)));
  invalid.clear();
  gen.value++;
  resetErrors();
}
</script>

<template>
  <StudioPage
    :crumbs="[{ label: 'Programmes', to: { name: 'studio-programmes' } }, { label: heading }]"
    :title="heading"
    :summary="creating || loaded ? summary : undefined"
  >
    <template #head>
      <RouterLink
        :to="{ name: 'studio-programmes' }"
        class="text-sm font-semibold underline underline-offset-4"
      >
        Autres programmes
      </RouterLink>
    </template>

    <InvalidNote v-if="invalidNote && store.state" :note="invalidNote" :root="store.state.root" />
    <p v-else-if="!creating && store.state && !programme">Programme « {{ slug }} » introuvable.</p>
    <p v-else-if="creating && route.query.suite && store.state && !suite">
      Programme « {{ route.query.suite }} » introuvable.
    </p>

    <form
      v-if="creating || loaded"
      id="pr-form"
      class="flex flex-col gap-6"
      novalidate
      @submit.prevent="save"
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
        @open="openDate = $event"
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
        <div class="flex flex-col gap-4 pt-3">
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
          <div class="flex flex-col gap-1">
            <label for="pr-body" class="text-sm text-muted-foreground">Corps de la note</label>
            <textarea
              id="pr-body"
              v-model="form.body"
              rows="4"
              class="rounded-md border border-border bg-background px-2 py-1"
            />
          </div>
          <Button
            v-if="!creating"
            type="button"
            variant="destructive"
            class="self-start"
            :disabled="busy"
            data-testid="delete"
            @click="remove"
          >
            Supprimer le programme
          </Button>
        </div>
      </details>

      <details data-fold class="rounded-md border border-border px-3 py-2">
        <summary class="flex min-h-10 cursor-pointer flex-wrap items-baseline gap-x-3">
          <span class="font-semibold">Règles</span>{{ " " }}
          <span class="text-sm text-muted-foreground">{{ rulesLine(form.rules) }}</span>
        </summary>
        <div class="pt-3"><RulesEditor v-model="form.rules" /></div>
      </details>

      <details data-fold class="rounded-md border border-border px-3 py-2">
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

    <template v-if="creating || loaded" #bar>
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
        <template #actions>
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
