<script setup lang="ts">
import { computed, inject, reactive, ref, toRaw, watch, type Ref } from "vue";
import { RouterLink, useRouter } from "vue-router";
import { Button } from "@/components/ui/button";
import type { Day, DayItem, Programme } from "../../../domain/schema";
import { dayOf, principalItem } from "../../../domain/week";
import { activityIcon, seanceIcon } from "../../lib/seance-icons";
import { importBundle } from "../../db";
import { appDeps } from "../../stores/app";
import { compile, getBundle, saveNote } from "../api";
import ModifiedBanner from "../components/ModifiedBanner.vue";
import SaveBar from "../components/SaveBar.vue";
import StudioDayPanel from "../components/StudioDayPanel.vue";
import StudioPage from "../components/StudioPage.vue";
import { dayPanelModel } from "../day";
import { changedRows, longDateTime, newExerciseRows, reviewRows } from "../home";
import type { PhoneTarget } from "../phone";
import {
  addDayItem,
  formProgramme,
  programmeForm,
  programmePath,
  programmePayload,
  removeDayItem,
  sameProgrammeForm,
  setDayMain,
  setDayNote,
  weekSummary,
  type ProgrammeForm,
} from "../programme";
import { useStudioStore } from "../store";
import { ddmmyyyy } from "../text";
import { newExercises } from "../usage";
import { LEAVE_MESSAGE, useNoteEditor } from "../useNoteEditor";
import { useStudioToday } from "../useStudioToday";

const store = useStudioStore();
const router = useRouter();
const today = useStudioToday();
// Lu au montage (et non au chargement du module) : les tests basculent `DEV`.
const dev = import.meta.env.DEV;

const phoneTarget = inject<Ref<PhoneTarget>>("studioPhoneTarget", ref({ kind: "accueil" }));
const refreshImportedAt = inject<() => void | Promise<void>>("studioRefreshImportedAt", () => {});

// Copie brute : le domaine passe par `structuredClone`, que les proxys Vue refusent.
const studio = computed(() => (store.state ? toRaw(store.state).studio : null));
const seances = computed(() => studio.value?.seances ?? []);

// --- À relire ------------------------------------------------------------------------------

const fresh = computed(() =>
  store.state ? newExercises(studio.value!, toRaw(store.state).propositions) : [],
);
const reviews = computed(() =>
  store.state
    ? reviewRows(
        toRaw(store.state).propositions,
        studio.value!,
        toRaw(store.state).journal,
        new Set(fresh.value.map((f) => f.slug)),
      )
    : [],
);
const exerciseRows = computed(() =>
  store.state ? newExerciseRows(fresh.value, studio.value!, store.state.errors) : [],
);

// --- Cette semaine : programme actif, édité en place ----------------------------------------

const active = computed(() => {
  if (!studio.value) return null;
  const w = weekSummary(studio.value.programmes, studio.value.seances, today.value);
  return w ? (studio.value.programmes.find((p) => p.slug === w.slug) ?? null) : null;
});
const slug = computed(() => active.value?.slug ?? "");
const path = computed(() => programmePath(slug.value));

const form = reactive<ProgrammeForm>({
  name: "",
  start: "",
  goal: "",
  rules: [],
  blocks: [],
  body: "",
});
const saved = ref<ProgrammeForm>({ ...form });
const base = ref<string | null>(null);
const loaded = ref(false);
const current = (): ProgrammeForm => programmeForm(formProgramme(form, slug.value), form.body);
const dirty = computed(() => loaded.value && !sameProgrammeForm(form, saved.value));

const {
  busy,
  conflict,
  message,
  errors: saveErrors,
  resetErrors,
  showFailure,
  confirmComments,
} = useNoteEditor({
  creating: ref(false),
  dirty,
  describe: (res) => (res.errors?.length ? "Enregistrement refusé :" : res.error),
});

function fill(p: Programme): void {
  Object.assign(form, programmeForm(p, p.notes));
  saved.value = current();
  base.value = store.version(path.value);
  conflict.value = false;
  loaded.value = true;
}

// Un formulaire intact suit la note ; modifié, le bandeau décide (comme l'éditeur de programme).
watch(
  () => [active.value, store.version(path.value)] as const,
  ([p, version]) => {
    if (!p) return;
    if (!loaded.value || (version !== base.value && !dirty.value && !conflict.value)) fill(p);
  },
  { immediate: true },
);

const edited = computed<Programme | null>(() =>
  active.value && loaded.value ? formProgramme(form, slug.value) : null,
);

const week = computed(() => {
  if (!studio.value || !edited.value) return null;
  const others = studio.value.programmes.filter((p) => p.slug !== slug.value);
  return weekSummary([edited.value, ...others], seances.value, today.value);
});

const statusLine = computed(() => {
  const w = week.value;
  if (!w) return "";
  const when =
    w.phase === "during"
      ? `semaine ${w.week} sur ${w.of}`
      : w.phase === "before"
        ? `commence le ${ddmmyyyy(w.start)}`
        : "terminé";
  return [w.name, when, w.goal ? `objectif : ${w.goal}` : ""].filter(Boolean).join(" · ");
});

const capitalize = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

const strip = computed(() => {
  const w = week.value;
  const p = edited.value;
  if (!w || !p) return [];
  return w.days.map((d) => {
    const m = dayPanelModel(p, seances.value, d.date, today.value);
    const plan = m ? p.blocks[m.blockIndex]?.days[d.day] : undefined;
    const key = plan ? principalItem(plan) : undefined;
    const icon = m?.main
      ? seanceIcon(m.main.type as Parameters<typeof seanceIcon>[0])
      : key && "activity" in key
        ? activityIcon(key.activity)
        : null;
    return {
      date: d.date,
      label: `${capitalize(d.day)} ${Number(d.date.slice(8, 10))}`,
      title: m?.main?.title ?? m?.mainActivity?.label ?? null,
      optionals: m?.optionals.map((o) => o.label) ?? [],
      icon,
    };
  });
});

// Aujourd'hui ouvert d'office, une fois la semaine connue (adresse tapée : l'état arrive après).
const openDate = ref<string | null>(null);
let defaulted = false;
watch(
  week,
  (w) => {
    if (defaulted || !w) return;
    defaulted = true;
    if (w.days.some((d) => d.date === today.value)) openDate.value = today.value;
  },
  { immediate: true },
);
// Minuit passé : le jour ouvert d'office suit, s'il n'est ni changé à la main ni modifié.
watch(today, (t, old) => {
  if (openDate.value !== old || dirty.value) return;
  openDate.value = week.value?.days.some((d) => d.date === t) ? t : null;
});
watch(
  openDate,
  (date) => (phoneTarget.value = date ? { kind: "jour", date } : { kind: "accueil" }),
  { immediate: true },
);

const panel = computed(() =>
  edited.value && openDate.value
    ? dayPanelModel(edited.value, seances.value, openDate.value, today.value)
    : null,
);

/** Changer de jour ou fermer : un jour modifié demande confirmation, accepter l'abandonne. */
function openDay(date: string | null): void {
  if (date === openDate.value) return;
  if (dirty.value) {
    if (!window.confirm(LEAVE_MESSAGE)) return;
    cancel();
  }
  openDate.value = date;
}

function cancel(): void {
  Object.assign(form, programmeForm(formProgramme(saved.value, slug.value), saved.value.body));
  resetErrors();
}

function editDay(
  f: (days: Programme["blocks"][number]["days"], day: Day) => Programme["blocks"][number]["days"],
): void {
  const m = panel.value;
  const block = m ? form.blocks[m.blockIndex] : undefined;
  if (!m || !block || !openDate.value) return;
  block.days = f(block.days, dayOf(openDate.value));
}

const setMain = (seance: string) => editDay((days, day) => setDayMain(days, day, seance));
const addOptional = (item: DayItem) => editDay((days, day) => addDayItem(days, day, item));
const removeOptional = (index: number) => editDay((days, day) => removeDayItem(days, day, index));
const setNote = (note: string) => editDay((days, day) => setDayNote(days, day, note));
const openSeance = (s: string) => void router.push(`/studio/seances/${s}`);

async function save(): Promise<void> {
  if (!dirty.value || !confirmComments(path.value)) return;
  resetErrors();
  busy.value = true;
  try {
    const res = await saveNote({
      kind: "programme",
      slug: slug.value,
      base: base.value,
      ...programmePayload(form),
    });
    if (!res.ok) return showFailure(res);
    store.apply(res.data);
    base.value = store.version(path.value);
    saved.value = current();
  } finally {
    busy.value = false;
  }
}

async function reload(): Promise<void> {
  await store.load();
  loaded.value = false;
  if (active.value) fill(active.value);
}

// --- Téléphone -----------------------------------------------------------------------------

const changed = computed(() =>
  store.state?.bundle ? changedRows(store.state.bundle, studio.value!) : [],
);
const changedLine = computed(() => {
  const b = store.state?.bundle;
  if (!b) return "Aucun bundle préparé.";
  const n = changed.value.length;
  const what =
    n === 0 ? "Aucun changement" : `${n} ${n > 1 ? "éléments modifiés" : "élément modifié"}`;
  return `${what} depuis le dernier bundle, le ${longDateTime(b.builtAt)}.`;
});

/** Raison lisible d'une exception (réseau, serveur arrêté, base locale). */
const reason = (e: unknown): string => (e instanceof Error ? e.message : String(e));

const compiling = ref(false);
const compiled = ref(false);
const result = ref<{ ok: boolean; lines: string[] } | null>(null);
const size = (bytes: number) =>
  bytes < 1024 ? `${bytes} o` : `${(bytes / 1024).toFixed(1).replace(".", ",")} Ko`;

async function prepare(): Promise<void> {
  compiling.value = true;
  loadResult.value = null;
  try {
    const res = await compile();
    compiled.value = res.ok;
    result.value = res.ok
      ? { ok: true, lines: [`bundle écrit : ${res.data.path} (${size(res.data.bytes)})`] }
      : { ok: false, lines: res.errors?.length ? res.errors : [res.error] };
    // L'état porte la date du bundle et les notes modifiées depuis.
    if (res.ok) await store.load();
  } catch (e) {
    compiled.value = false;
    result.value = { ok: false, lines: [`Préparation impossible : ${reason(e)}`] };
  } finally {
    compiling.value = false;
  }
}

const loading = ref(false);
const loadResult = ref<{ ok: boolean; lines: string[] } | null>(null);

/**
 * Même chemin que « Importer » dans la PWA (`importBundle` : validation, tout ou rien), sans
 * `useAppStore().load()` qui réglerait aussi une séance en cours sur ce navigateur.
 */
async function loadInApp(): Promise<void> {
  loading.value = true;
  loadResult.value = null;
  try {
    const res = await getBundle();
    if (!res.ok) {
      loadResult.value = { ok: false, lines: [res.error] };
      return;
    }
    const bytes = new Uint8Array(await res.data.arrayBuffer());
    const imported = await importBundle(appDeps.db, bytes, appDeps.today());
    if (!imported.ok) {
      loadResult.value = { ok: false, lines: ["Bundle refusé :", ...imported.errors] };
      return;
    }
    const at = (await appDeps.db.bundle.get("current"))?.importedAt;
    loadResult.value = {
      ok: true,
      lines: [at ? `L'appli montre le bundle chargé le ${ddmmyyyy(at)}.` : imported.summary],
    };
    await refreshImportedAt();
  } catch (e) {
    loadResult.value = { ok: false, lines: [`Chargement impossible : ${reason(e)}`] };
  } finally {
    loading.value = false;
  }
}
</script>

<template>
  <StudioPage title="Accueil">
    <p v-if="!store.state" class="text-muted-foreground">Chargement…</p>
    <template v-else>
      <section class="flex flex-col gap-3" data-testid="relire" aria-labelledby="sh-relire">
        <header class="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="sh-relire" class="text-lg font-semibold">À relire</h2>
          <RouterLink to="/studio/propositions" class="text-sm underline underline-offset-4">
            Toutes les propositions
          </RouterLink>
        </header>
        <p class="text-sm text-muted-foreground">
          Produit par le coach, rien n'entre au téléphone avant votre relecture.
        </p>
        <p v-if="!reviews.length && !exerciseRows.length" class="text-muted-foreground">
          Rien à relire.
        </p>
        <ul v-else class="flex flex-col divide-y divide-border border-y border-border">
          <li v-for="r in reviews" :key="r.slug">
            <RouterLink
              :to="r.to"
              :data-proposition="r.slug"
              class="flex min-h-12 items-center gap-3 py-2 hover:bg-muted"
            >
              <span class="flex min-w-0 flex-1 flex-col">
                <span class="font-semibold">{{ r.title }}</span>
                <span class="text-sm text-muted-foreground">{{ r.line }}</span>
              </span>
              <span
                v-if="r.newCount > 0"
                data-mark
                class="rounded-sm border border-border-strong px-1.5 text-sm"
                >{{ r.newCount }} {{ r.newCount > 1 ? "nouveaux" : "nouveau" }}</span
              >
              <span class="text-sm font-semibold underline underline-offset-4">Relire</span>
            </RouterLink>
          </li>
          <li v-for="e in exerciseRows" :key="e.slug">
            <RouterLink
              :to="`/studio/exercices/${e.slug}`"
              :data-exercise="e.slug"
              class="flex min-h-12 items-center gap-3 py-2 hover:bg-muted"
            >
              <img
                v-if="e.image"
                :src="store.imageUrl(e, e.image)"
                alt=""
                class="size-10 shrink-0 rounded-sm border border-border object-contain"
              />
              <span
                v-else
                aria-hidden="true"
                class="size-10 shrink-0 rounded-sm border border-dashed border-border-strong"
              />
              <span class="flex min-w-0 flex-1 flex-col">
                <span class="font-semibold">{{ e.name }}</span>
                <span class="text-sm text-muted-foreground">{{ e.line }}</span>
              </span>
              <span class="rounded-sm border border-border-strong px-1.5 text-sm">Nouveau</span>
              <span
                v-if="e.noImage"
                class="rounded-sm border border-dashed border-border-strong px-1.5 text-sm"
                >Sans image</span
              >
              <span class="text-sm font-semibold underline underline-offset-4">Relire</span>
            </RouterLink>
          </li>
        </ul>
      </section>

      <section class="flex flex-col gap-3" data-testid="this-week" aria-labelledby="sh-week">
        <h2 id="sh-week" class="text-lg font-semibold">Cette semaine</h2>
        <p v-if="!week" class="text-muted-foreground">
          Aucun programme.
          <RouterLink to="/studio/programmes/_nouveau" class="underline underline-offset-4">
            Créer un programme
          </RouterLink>
        </p>
        <template v-else>
          <ModifiedBanner
            :path="path"
            :base="base"
            :conflict="conflict"
            @reload="reload"
            @keep="conflict = false"
          />
          <p class="text-muted-foreground" data-testid="week-status">{{ statusLine }}</p>
          <ol v-if="strip.length" class="grid grid-cols-7 gap-2" data-testid="week-days">
            <li v-for="d in strip" :key="d.date">
              <button
                type="button"
                :data-date="d.date"
                :aria-pressed="openDate === d.date"
                :aria-current="d.date === today ? 'date' : undefined"
                class="flex h-full min-h-24 w-full flex-col items-start gap-1 rounded-md border p-2 text-left text-sm hover:bg-muted"
                :class="openDate === d.date ? 'border-foreground bg-muted' : 'border-border'"
                @click="openDay(openDate === d.date ? null : d.date)"
              >
                <span class="text-muted-foreground">
                  {{ d.label }}<template v-if="d.date === today"> · aujourd'hui</template>
                </span>
                <span v-if="d.title" class="flex items-start gap-1 font-semibold">
                  <component
                    :is="d.icon"
                    v-if="d.icon"
                    aria-hidden="true"
                    class="mt-0.5 size-4 shrink-0"
                  />
                  {{ d.title }}
                </span>
                <span v-else class="text-muted-foreground">Rien de prévu</span>
                <span v-if="d.optionals.length" class="text-muted-foreground">
                  + {{ d.optionals.join(", ") }}
                </span>
              </button>
            </li>
          </ol>
          <p v-else>
            Programme terminé.
            <RouterLink
              :to="`/studio/programmes/_nouveau?suite=${week.slug}`"
              class="underline underline-offset-4"
            >
              Créer la suite
            </RouterLink>
          </p>
          <RouterLink
            :to="`/studio/programmes/${week.slug}`"
            class="self-start text-sm underline underline-offset-4"
          >
            Ouvrir le programme
          </RouterLink>
        </template>
      </section>

      <section class="flex flex-col gap-3" data-testid="phone" aria-labelledby="sh-phone">
        <h2 id="sh-phone" class="text-lg font-semibold">Téléphone</h2>
        <p class="text-sm text-muted-foreground">
          Le téléphone ne voit rien avant le prochain bundle.
        </p>
        <p>{{ changedLine }}</p>
        <ul v-if="changed.length" data-testid="changed" class="flex flex-col text-sm">
          <li v-for="c in changed" :key="c.path">{{ `${c.kind} ${c.name}` }}</li>
        </ul>
        <div
          v-if="store.state.errors.length > 0 || store.state.invalid.length > 0"
          role="alert"
          class="border border-border p-3"
        >
          <p class="font-semibold">Erreurs dans les notes</p>
          <ul class="list-disc pl-5 text-sm">
            <li v-for="e in store.state.errors" :key="e">{{ e }}</li>
            <li v-for="i in store.state.invalid" :key="i.path">
              {{ i.path }} : {{ i.errors.join(" ; ") }}
            </li>
          </ul>
        </div>
        <p v-else class="text-sm text-muted-foreground">Aucune erreur dans les notes.</p>
        <div class="flex flex-wrap items-center gap-3">
          <Button
            :variant="dirty ? 'outline' : 'default'"
            size="xl"
            :disabled="compiling"
            @click="prepare"
            >Préparer pour le téléphone</Button
          >
          <Button
            v-if="dev && compiled"
            variant="outline"
            size="xl"
            :disabled="loading"
            @click="loadInApp"
            >Charger dans l'appli de cet ordinateur</Button
          >
        </div>
        <p class="text-sm text-muted-foreground">
          Puis envoyer par USB ou wifi : <code>pnpm send</code> ou <code>pnpm share</code>.
        </p>
        <div v-if="result" :role="result.ok ? 'status' : 'alert'" class="text-sm">
          <p v-for="l in result.lines" :key="l">{{ l }}</p>
        </div>
        <div
          v-if="loadResult"
          data-testid="load-result"
          :role="loadResult.ok ? 'status' : 'alert'"
          class="text-sm"
        >
          <p v-for="l in loadResult.lines" :key="l">{{ l }}</p>
        </div>
      </section>
    </template>

    <template v-if="week" #aside>
      <StudioDayPanel
        v-if="panel"
        :key="openDate ?? ''"
        :model="panel"
        :seances="seances"
        @close="openDay(null)"
        @set-main="setMain"
        @add-optional="addOptional"
        @remove-optional="removeOptional"
        @set-note="setNote"
        @open-seance="openSeance"
      >
        <template #bar>
          <div v-if="message" role="alert" class="px-4 text-sm">
            <p>{{ message }}</p>
            <ul v-if="saveErrors.length" class="list-disc pl-5">
              <li v-for="e in saveErrors" :key="e">{{ e }}</li>
            </ul>
          </div>
          <SaveBar
            v-if="dirty"
            :dirty="dirty"
            :changes="[]"
            :busy="busy"
            compact
            dirty-label="Jour modifié"
            cancel-label="Annuler"
            @cancel="cancel"
          >
            <template #actions>
              <Button type="button" size="lg" :disabled="busy" @click="save">Enregistrer</Button>
            </template>
          </SaveBar>
        </template>
      </StudioDayPanel>
      <p v-else class="p-6 text-muted-foreground">
        Choisir un jour pour le voir et en changer la clé, les optionnels ou la note.
      </p>
    </template>
  </StudioPage>
</template>
