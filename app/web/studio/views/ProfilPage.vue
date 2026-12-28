<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from "vue";
import { useEventListener, useTimeoutFn } from "@vueuse/core";
import { useRoute, useRouter } from "vue-router";
import { Check, ChevronDown, Copy, Pencil, Plus } from "@lucide/vue";
import { itemLabel, MATERIEL_PATH } from "../../../domain/materiel";
import { noteState, spotNotes, type SpotNote } from "../../../domain/endroit-notes";
import { ageAt, freeId, removeAvis, removeEndroit } from "../../../domain/fiche";
import { frieze, NO_FILTER, type HistoryFilter } from "../../../domain/fiche-history";
import { isLive } from "../../../domain/journal";
import HistoryButtons from "../components/HistoryButtons.vue";
import AvisText from "../components/moi/AvisText.vue";
import BodyMarks from "../components/moi/BodyMarks.vue";
import HistorySection from "../components/moi/HistorySection.vue";
import MaterielForm from "../components/moi/MaterielForm.vue";
import ProfilForm from "../components/moi/ProfilForm.vue";
import ProfilPaneShell from "../components/moi/ProfilPane.vue";
import SpotDetail from "../components/moi/SpotDetail.vue";
import Unreadable from "../components/moi/Unreadable.vue";
import WeightChart from "../components/moi/WeightChart.vue";
import InfoBubble from "../components/plan/InfoBubble.vue";
import { useMoi, type MaterielDraft } from "../moi";
import { paneId, type ProfilPane } from "../profil-pane";
import { nearDate, num, spotWhen, tidy, weekday } from "../profil-text";
import { capital } from "../programme";
import { useSeanceDrafts } from "../seance-drafts";
import { useFiche, type EditFiche, type FicheStatus } from "../useFiche";
import { useJournal } from "../useJournal";
import { useStudioToday } from "../useStudioToday";
import { useWeight } from "../useWeight";
import "../components/moi/profil.css";

/** Ce que le plan doit respecter : lu d'abord, chaque bloc se modifie dans un volet, avec « Enregistrer ». */
const today = useStudioToday();
const desk = useFiche();
const { data: fiche, status } = desk;
const journal = useJournal();
/** Le matériel a sa propre note : c'est elle qui choisit les exercices montrés. */
const moi = useMoi();
const loadMateriel = () => moi.load("materiel");
onMounted(loadMateriel);
useEventListener(window, "focus", loadMateriel);
const materiel = computed(() => {
  const d = moi.materielNote?.data;
  const names = (list: readonly Parameters<typeof itemLabel>[0][]) =>
    capital(list.map(itemLabel).join(", "));
  return [
    { place: "Chez moi", items: names(d?.interieur ?? []) },
    { place: "Dehors", items: names(d?.exterieur ?? []) },
  ].filter((p) => p.items);
});
const {
  points: weights,
  lines: weightMarks,
  ready: weightReady,
} = useWeight(
  () => fiche.value,
  () => journal.entries.value,
);
/** Déjà dans la fiche : elle se corrige là, une seule fois. */
const noted = (date: string) => fiche.value?.pesees.some((p) => p.date === date);
const phone = computed(() =>
  (journal.entries.value ?? []).flatMap((e) =>
    e.kind === "releve" && e.unit === "poids" && isLive(e) && !noted(e.date)
      ? [{ date: e.date, kg: e.value }]
      : [],
  ),
);

/** Annuler, refaire et l'état vivent dans l'en-tête du studio : le volet ne les cache pas. */
const tools = ref<Element | null>(null);
onMounted(() => (tools.value = document.querySelector("#studio-tools")));
const STATUS: Record<FicheStatus, string> = {
  idle: "",
  saving: "",
  saved: "Enregistré",
  error: "Pas enregistré",
  conflict: "La note a changé ailleurs",
};

// ---- Volet
const pane = ref<ProfilPane | null>(null);
/** Ce qui empêche d'enregistrer ou de fermer. */
const notice = ref<string | null>(null);
/** Un avis se lit d'abord : ses boutons viennent avec « Modifier ». */
const writing = ref(false);
/** Un ajout auquel rien n'a encore été écrit : fermer l'enlève sans rien demander. */
let added: string | null = null;
let opener: HTMLElement | null = null;
const form = ref<{ commit: () => void } | null>(null);
const edit: EditFiche = (change) => {
  notice.value = null;
  desk.edit(change);
};

function open(next: ProfilPane, add?: () => void): void {
  if (!close()) return;
  opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  desk.hold();
  add?.();
  added = add ? JSON.stringify(fiche.value) : null;
  writing.value = next.kind !== "avis" || !!next.write;
  pane.value = next;
}
function shut(focus: boolean): void {
  desk.drop();
  if (pane.value?.kind === "materiel") {
    // Changée ailleurs : le brouillon s'en va, la note se relit.
    moi.cancel("materiel");
    void loadMateriel();
  }
  notice.value = null;
  pane.value = null;
  if (focus) void nextTick(() => opener?.isConnected && opener.focus({ preventScroll: true }));
}
/** Faux : une modification attend « Enregistrer » ou « Annuler ». Rien ne se perd ni ne s'écrit seul. */
function close(focus = false): boolean {
  if (!pane.value) return true;
  form.value?.commit();
  const moved =
    pane.value.kind === "materiel"
      ? moi.isDirty("materiel")
      : desk.changed() && JSON.stringify(fiche.value) !== added;
  if (moved) {
    notice.value = "Pas encore enregistré : « Enregistrer » ou « Annuler » ?";
    return false;
  }
  shut(focus);
  return true;
}
const messages = useSeanceDrafts();
const kitOf = (d: MaterielDraft) => JSON.stringify(d);
/** La liste telle qu'écrite dans la note. */
const written = () =>
  kitOf({
    interieur: moi.materielNote?.data?.interieur ?? [],
    exterieur: moi.materielNote?.data?.exterieur ?? [],
    body: moi.materielNote?.body ?? "",
  });
/** Remet la liste `to`, si la note est encore celle qu'on a laissée. */
async function putMateriel(from: string, to: string): Promise<boolean> {
  await loadMateriel();
  if (moi.errors.materiel || written() !== from) {
    messages.notify(
      moi.errors.materiel
        ? "Le matériel ne se lit pas : rien n'a changé."
        : "Le matériel a changé ailleurs : il reste comme il est.",
    );
    return false;
  }
  moi.materiel = JSON.parse(to) as MaterielDraft;
  if (await moi.save("materiel", "Matériel remis.")) return true;
  moi.cancel("materiel");
  messages.notify("Matériel pas enregistré : il reste comme il est.");
  return false;
}
async function saveMateriel(): Promise<void> {
  notice.value = null;
  const was = written();
  if (!moi.isDirty("materiel") && moi.materielNote?.present) return shut(true);
  if (await moi.save("materiel", "Matériel enregistré.")) {
    const now = written();
    desk.record({ back: () => putMateriel(now, was), again: () => putMateriel(was, now) });
    // Coché pendant l'enregistrement : le volet reste ouvert sur ce qui n'est pas écrit.
    if (pane.value?.kind === "materiel" && !moi.isDirty("materiel")) shut(true);
  } else if (moi.conflicts.materiel)
    notice.value = "La note a changé ailleurs. « Annuler » la relit, sans ta modification.";
  else notice.value = moi.errors.materiel?.text ?? null;
}
function save(): void {
  if (pane.value?.kind === "materiel") return void saveMateriel();
  form.value?.commit();
  const missing = desk.keep();
  if (missing) notice.value = `Il manque ${missing}.`;
  else shut(true);
}
function remove(): void {
  const p = pane.value;
  if (!p) return;
  // Seule la suppression compte : le reste du brouillon s'en va avec ce qu'on supprime.
  edit((f) => {
    if (p.kind === "endroit") removeEndroit(f, p.id);
    if (p.kind === "note") f.endroits.find((e) => e.id === p.endroit)?.notes.splice(p.index, 1);
    if (p.kind === "avis") removeAvis(f, p.id);
    if (p.kind === "moment") f.historique.moments.splice(p.index, 1);
    if (p.kind === "rdv") delete f.rendezvous;
  });
  desk.keep();
  shut(true);
}
const stopGuard = useRouter().beforeEach(() => close());
onBeforeUnmount(stopGuard);
const REMOVES: Partial<Record<ProfilPane["kind"], string>> = {
  endroit: "cet endroit",
  note: "cette note",
  avis: "cet avis",
  moment: "ce moment",
  rdv: "ce rendez-vous",
};
const removes = computed(() =>
  pane.value && !(pane.value.kind === "rdv" && !fiche.value?.rendezvous)
    ? REMOVES[pane.value.kind]
    : undefined,
);
const title = computed(() => {
  const p = pane.value;
  if (p?.kind === "toi") return "Toi";
  if (p?.kind === "poids") return "Pesées";
  if (p?.kind === "materiel") return "Matériel";
  if (p?.kind === "rdv") return "Rendez-vous";
  if (p?.kind === "moment") return "Un moment";
  if (p?.kind === "endroit")
    return fiche.value?.endroits.find((e) => e.id === p.id)?.titre || "Nouvel endroit";
  if (p?.kind === "note") return added ? "Noter" : "Modifier la note";
  return "Avis";
});
/** Toucher la page referme le volet, et ce qui est touché agit ; sauf si une modification attend. */
function outside(e: MouseEvent): void {
  if (!pane.value || (e.target as Element).closest(".pane") || close()) return;
  e.preventDefault();
  e.stopPropagation();
}
useEventListener(window, "keydown", (e: KeyboardEvent) => {
  if (e.key === "Escape" && !e.defaultPrevented) return void close(true);
  if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
  const key = e.key.toLowerCase();
  if (key === "s" && pane.value) {
    e.preventDefault();
    if (writing.value) save();
  }
  if (key !== "z" || pane.value) return;
  if ((e.target as Element).closest?.("input:not([type=checkbox]), textarea, select")) return;
  e.preventDefault();
  if (e.shiftKey) desk.redo();
  else desk.undo();
});

function begin(): void {
  desk.begin();
  open({ kind: "toi" });
}

// Venu d'une séance ou du catalogue pour régler le matériel (`?volet=materiel`).
const route = useRoute();
watch(
  () => !!fiche.value && route.query.volet === "materiel",
  (asked) => {
    if (asked && !pane.value) open({ kind: "materiel" });
  },
  { immediate: true },
);

// ---- Toi, poids
const facts = computed(() => {
  const f = fiche.value;
  if (!f) return [];
  const size = f.taille && (f.taille / 100).toFixed(2).replace(".", ",");
  return [
    f.naissance && { name: "Âge", value: `${ageAt(f.naissance, today.value)} ans`, detail: null },
    size && { name: "Taille", value: `${size} m`, detail: null },
    f.quotidien?.valeur && { name: "Tous les jours", ...f.quotidien, value: f.quotidien.valeur },
    f.maintenant?.valeur && { name: "Aujourd'hui", ...f.maintenant, value: f.maintenant.valeur },
  ].filter((x) => !!x);
});
const weight = computed(() => {
  const last = weights.value[0];
  if (!last) return null;
  const first = weights.value.at(-1)!;
  const gap = Math.round((last.kg - first.kg) * 10) / 10;
  const since = `le ${nearDate(first.date, today.value)}`;
  return {
    date: nearDate(last.date, today.value),
    kg: num(last.kg),
    gap:
      first === last
        ? null
        : gap === 0
          ? `Comme ${since}`
          : `${num(Math.abs(gap))} kg de ${gap < 0 ? "moins" : "plus"} que ${since}`,
  };
});

// ---- Endroits surveillés
const spot = ref<string | null>(null);
const list = ref<HTMLElement | null>(null);
const sentences = (t: string): string[] => t.split(/(?<=\.) (?=[A-ZÀÉ])/);
const spots = computed(() =>
  (fiche.value?.endroits ?? []).map((e, i) => ({
    ...e,
    n: i + 1,
    all: spotNotes(e, journal.entries.value ?? []),
    avis: fiche.value!.avis.filter((a) => a.endroits.includes(e.id)),
  })),
);
/** Replié ou non : le choix vaut pour tous les endroits. */
const folds = reactive({ notes: true, avis: true });
/** L'état d'un endroit, en une ligne. */
const lastLine = (n: SpotNote | undefined): string =>
  n
    ? tidy(
        [spotWhen(n, today.value), [noteState(n), n.texte].filter(Boolean).join(" · ")]
          .filter(Boolean)
          .join(" : "),
      )
    : "Rien de noté";
/** La note d'avant celle du volet. */
const previous = computed(() => {
  const p = pane.value;
  if (p?.kind !== "note") return undefined;
  const all = spots.value.find((e) => e.id === p.endroit)?.all ?? [];
  const own = all.find((n) => n.index === p.index);
  return own && all.find((n) => n !== own && !!n.du && n.du <= (own.du || today.value));
});
const rowOf = (id: string) =>
  list.value?.querySelector<HTMLElement>(`[data-spot="${CSS.escape(id)}"]`) ?? null;
/** La ligne touchée reste sous le doigt, même si une autre se replie au-dessus. */
async function toggleSpot(id: string, fromBody = false): Promise<void> {
  const y = rowOf(id)?.getBoundingClientRect().top ?? 0;
  spot.value = spot.value === id ? null : id;
  await nextTick();
  const row = rowOf(id);
  if (!row) return;
  if (!fromBody) row.closest("main")?.scrollBy(0, row.getBoundingClientRect().top - y);
  else if (spot.value) row.scrollIntoView({ behavior: "smooth", block: "nearest" });
}
function addSpot(): void {
  const id = freeId("endroit", fiche.value!.endroits);
  open({ kind: "endroit", id }, () =>
    edit((f) => f.endroits.push({ id, titre: "", points: [], notes: [] })),
  );
  spot.value = id;
}

function addNote(endroit: string): void {
  const index = fiche.value!.endroits.find((e) => e.id === endroit)!.notes.length;
  open({ kind: "note", endroit, index }, () =>
    edit((f) => f.endroits.find((e) => e.id === endroit)?.notes.push({ du: today.value })),
  );
}

// ---- Avis
const month = (): string => {
  const [, ...rest] = nearDate(today.value, "").split(" ");
  return capital(rest.join(" "));
};
function addAvis(endroit: string): void {
  const id = freeId("avis", fiche.value!.avis);
  open({ kind: "avis", id, write: true }, () =>
    edit((f) =>
      f.avis.unshift({ id, titre: "", qui: "", date: month(), endroits: [endroit], extraits: [] }),
    ),
  );
}
const reading = computed(() => {
  const p = pane.value;
  const all = fiche.value?.avis ?? [];
  if (p?.kind !== "avis") return null;
  const i = all.findIndex((a) => a.id === p.id);
  const avis = all[i];
  if (!avis) return null;
  const about = fiche.value!.endroits.filter((e) => avis.endroits.includes(e.id));
  return {
    avis,
    about: about.map((e) => e.titre).join(" ; "),
    older: all[i + 1]?.id,
    newer: all[i - 1]?.id,
  };
});
/** D'un avis à l'autre, fermer rend la main au même endroit. */
function turn(id: string | undefined): void {
  if (!id) return;
  const from = opener;
  open({ kind: "avis", id });
  opener = from;
}

// ---- Rendez-vous
const visit = computed(() => {
  const r = fiche.value?.rendezvous;
  if (!r?.date) return null;
  return {
    past: r.date < today.value,
    title: `${r.titre}, ${weekday(r.date)} ${nearDate(r.date, today.value)}`,
    lists: [
      { name: "Apporter", items: r.apporter },
      { name: "Demander", items: r.demander },
    ],
  };
});
const copied = ref<"Copié" | "Copie impossible" | null>(null);
const { start } = useTimeoutFn(() => (copied.value = null), 2000, { immediate: false });
async function copyVisit(): Promise<void> {
  const v = visit.value;
  if (!v) return;
  const text = [
    v.title,
    ...v.lists
      .filter((l) => l.items.length)
      .map((l) => [l.name, ...l.items.map((i) => `- ${i}`)].join("\n")),
  ].join("\n\n");
  try {
    await navigator.clipboard.writeText(text);
    copied.value = "Copié";
  } catch {
    copied.value = "Copie impossible";
  }
  start();
}

// ---- Historique : ouvert sur le dernier trimestre noté
const filter = ref<HistoryFilter>(NO_FILTER);
function lastQuarter(): HistoryFilter {
  const h = fiche.value?.historique;
  const last = h?.moments.reduce((m, x) => (x.au > m ? x.au : m), "");
  const q = last && frieze(h!, NO_FILTER).quarters.find((x) => x.du <= last && x.au >= last);
  return q ? { ...NO_FILTER, periode: { du: q.du, au: q.au } } : NO_FILTER;
}
watch(desk.loaded, () => (filter.value = lastQuarter()), { once: true });
function addMoment(): void {
  const now = today.value.slice(0, 7);
  const index = fiche.value!.historique.moments.length;
  open({ kind: "moment", index }, () =>
    edit((f) =>
      f.historique.moments.push({
        texte: "",
        quand: month().replace(/ \d+$/, ""),
        du: now,
        au: now,
        sorte: "fait",
        lignes: [],
      }),
    ),
  );
  filter.value = lastQuarter();
}
</script>

<template>
  <div class="profil page" @click.capture="outside">
    <h1>Profil</h1>

    <Teleport v-if="tools && fiche" :to="tools">
      <HistoryButtons
        data-testid="fiche-tools"
        :can-undo="!pane && desk.canUndo.value"
        :can-redo="!pane && desk.canRedo.value"
        @undo="desk.undo"
        @redo="desk.redo"
      >
        <span role="status" class="muted" data-testid="fiche-status">{{ STATUS[status] }}</span>
        <button v-if="status === 'error'" type="button" class="link" @click="desk.flush">
          Réessayer
        </button>
        <button
          v-if="status === 'conflict'"
          type="button"
          class="link"
          @click="(shut(false), desk.read())"
        >
          Recharger
        </button>
      </HistoryButtons>
    </Teleport>

    <div v-if="desk.readError.value" role="alert" class="message">
      <p><b>Ton profil ne se lit pas</b> : {{ desk.readError.value }}</p>
      <button type="button" class="pill" @click="desk.read">Réessayer</button>
    </div>
    <p v-else-if="!desk.loaded.value" class="message muted">Chargement…</p>
    <div v-else-if="desk.noteError.value" role="alert" class="message">
      <p><b>La fiche de ton profil a une erreur.</b> {{ desk.noteError.value }}</p>
      <p class="muted">data/profil/fiche.md</p>
    </div>
    <div v-else-if="!fiche" class="message" data-testid="profil-empty">
      <p><b>Pas encore de fiche.</b></p>
      <button type="button" class="pill" @click="begin">Commencer</button>
    </div>

    <template v-else>
      <p v-if="journal.error.value" role="alert" class="mt-4">
        <b>Le journal ne se lit pas</b> : les dernières pesées peuvent manquer.
        <button type="button" class="link" @click="journal.read">Réessayer</button>
      </p>

      <div class="top">
        <div
          class="card"
          :class="{ on: pane?.kind === 'toi' || pane?.kind === 'materiel' }"
          data-testid="facts"
        >
          <button
            type="button"
            class="round quiet corner"
            aria-label="Modifier : toi"
            title="Modifier"
            data-testid="edit-toi"
            @click="open({ kind: 'toi' })"
          >
            <Pencil aria-hidden="true" />
          </button>
          <dl class="facts">
            <div v-for="f in facts" :key="f.name">
              <dt>{{ f.name }}</dt>
              <dd>
                <b>{{ tidy(f.value) }}</b><span v-if="f.detail" class="muted block">{{
                  f.detail
                }}</span>
              </dd>
            </div>
          </dl>
          <div class="kit" data-testid="materiel">
            <dl>
              <dt>Matériel</dt>
              <dd v-if="moi.materielNote?.error" role="alert">La note ne se lit pas.</dd>
              <dd v-else-if="moi.errors.materiel && !moi.materielNote" role="alert">
                {{ moi.errors.materiel.text }}
              </dd>
              <template v-else-if="moi.materielNote">
                <dd v-for="m in materiel" :key="m.place">
                  <span class="muted">{{ m.place }} :</span> {{ m.items }}
                </dd>
                <dd v-if="!materiel.length" class="muted">Rien de noté.</dd>
              </template>
            </dl>
            <button
              type="button"
              class="round quiet"
              aria-label="Modifier : matériel"
              title="Modifier"
              data-testid="edit-materiel"
              @click="open({ kind: 'materiel' })"
            >
              <Pencil aria-hidden="true" />
            </button>
          </div>
        </div>

        <div class="card weight" :class="{ on: pane?.kind === 'poids' }" data-testid="weights">
          <button
            type="button"
            class="pill corner"
            data-testid="edit-poids"
            @click="open({ kind: 'poids' })"
          >
            <Plus aria-hidden="true" />Ajouter une pesée
          </button>
          <div v-if="weight">
            <p class="muted">Poids, le {{ weight.date }}</p>
            <p class="kg">{{ weight.kg }}{{ "\u00a0" }}kg</p>
            <p class="muted">{{ weight.gap && tidy(weight.gap) }}</p>
          </div>
          <div v-else>
            <p class="muted">Poids</p>
            <p>Pas encore de pesée.</p>
          </div>
          <WeightChart
            v-if="weight"
            :class="{ invisible: !weightReady }"
            :points="weights"
            :lines="weightMarks"
            :today="today"
          />
        </div>
      </div>

      <section>
        <div class="head">
          <h2>
            Endroits surveillés
            <InfoBubble label="Comment lire les endroits surveillés"
              >Touche un endroit, sur le corps ou dans la liste, pour voir tes notes et les avis.
              Touche-le encore pour le refermer. Les choix du plan sont à confirmer avec ton
              soignant.</InfoBubble
            >
          </h2>
          <button type="button" class="pill" data-testid="spot-add" @click="addSpot">
            <Plus aria-hidden="true" />Ajouter un endroit
          </button>
        </div>
        <div class="watched">
          <BodyMarks
            class="stick"
            :endroits="fiche.endroits"
            :selected="spot"
            @select="toggleSpot($event, true)"
          />
          <div class="min-w-0">
            <p v-if="!spots.length" class="muted">Rien de noté.</p>
            <template v-else>
              <div class="spot-head" aria-hidden="true">
                <span>Endroit</span><span>Dans le plan</span>
              </div>
              <ol ref="list" class="spots">
                <li
                  v-for="e in spots"
                  :key="e.id"
                  :data-spot="e.id"
                  class="spot"
                  :class="{ on: pane?.kind === 'endroit' && pane.id === e.id }"
                  data-testid="spot"
                >
                  <button
                    type="button"
                    class="spot-row"
                    :aria-expanded="spot === e.id"
                    data-testid="spot-row"
                    @click="toggleSpot(e.id)"
                  >
                    <span class="number">{{ e.n }}</span>
                    <span class="min-w-0"
                      ><span class="spot-name block">{{ e.titre || "Nouvel endroit" }}</span
                      ><span class="spot-last muted" data-testid="spot-last">{{
                        lastLine(e.all[0])
                      }}</span></span
                    >
                    <span
                      ><span v-for="(s, i) in sentences(e.plan ?? '')" :key="i" class="block">{{
                        tidy(s)
                      }}</span></span
                    >
                    <ChevronDown class="chevron" aria-hidden="true" />
                  </button>
                  <template v-if="spot === e.id">
                    <button
                      type="button"
                      class="round quiet spot-edit"
                      :aria-label="`Modifier : ${e.titre}`"
                      title="Modifier"
                      data-testid="spot-edit"
                      @click="open({ kind: 'endroit', id: e.id })"
                    >
                      <Pencil aria-hidden="true" />
                    </button>
                    <SpotDetail
                      v-model:notes-open="folds.notes"
                      v-model:avis-open="folds.avis"
                      :precision="e.precision"
                      :notes="e.all"
                      :avis="e.avis"
                      :today="today"
                      :current="{
                        note:
                          pane?.kind === 'note' && pane.endroit === e.id ? pane.index : undefined,
                        avis: reading?.avis.id,
                      }"
                      @note="open({ kind: 'note', endroit: e.id, index: $event })"
                      @add-note="addNote(e.id)"
                      @avis="open({ kind: 'avis', id: $event })"
                      @add-avis="addAvis(e.id)"
                    />
                  </template>
                </li>
              </ol>
            </template>
          </div>
        </div>
      </section>

      <section class="card" :class="{ on: pane?.kind === 'rdv' }" data-testid="visit">
        <div v-if="visit" class="visit">
          <div>
            <p class="muted">{{ visit.past ? "Rendez-vous passé" : "Prochain rendez-vous" }}</p>
            <h2>{{ tidy(visit.title) }}</h2>
          </div>
          <div v-for="l in visit.lists" :key="l.name">
            <h3>{{ l.name }}</h3>
            <ul v-if="l.items.length" class="bullets">
              <li v-for="(t, i) in l.items" :key="i">{{ tidy(t) }}</li>
            </ul>
            <p v-else class="muted">Rien de noté.</p>
          </div>
          <div class="tools visit-tools">
            <span role="status" class="muted copied">{{ copied }}</span>
            <button
              type="button"
              class="round"
              aria-label="Copier ce qu'il faut apporter et demander"
              title="Copier ce qu'il faut apporter et demander"
              data-testid="copy"
              @click="copyVisit"
            >
              <Check v-if="copied === 'Copié'" aria-hidden="true" /><Copy
                v-else
                aria-hidden="true"
              />
            </button>
            <button
              type="button"
              class="round quiet"
              aria-label="Modifier : rendez-vous"
              title="Modifier"
              data-testid="edit-rdv"
              @click="open({ kind: 'rdv' })"
            >
              <Pencil aria-hidden="true" />
            </button>
          </div>
        </div>
        <div v-else class="head">
          <p class="muted">Pas de rendez-vous noté.</p>
          <button type="button" class="pill" data-testid="visit-add" @click="open({ kind: 'rdv' })">
            <Plus aria-hidden="true" />Ajouter un rendez-vous
          </button>
        </div>
      </section>

      <HistorySection
        v-model="filter"
        :fiche="fiche"
        :current="pane?.kind === 'moment' ? pane.index : null"
        @add="addMoment"
        @edit="open({ kind: 'moment', index: $event })"
        @read="open({ kind: 'avis', id: $event })"
      />

      <ProfilPaneShell
        v-if="pane && (pane.kind !== 'avis' || reading)"
        :id="paneId(pane)"
        :title="title"
        :writes="
          writing && (pane.kind !== 'materiel' || (!!moi.materiel && !moi.materielNote?.error))
        "
        :notice="notice"
        :removes="removes"
        @close="close(true)"
        @save="save"
        @cancel="shut(true)"
        @remove="remove"
      >
        <template v-if="reading" #bar>
          <button
            type="button"
            class="link"
            :disabled="!reading.older"
            data-testid="avis-older"
            @click="turn(reading.older)"
          >
            ‹ Plus ancien
          </button>
          <button
            type="button"
            class="link"
            :disabled="!reading.newer"
            data-testid="avis-newer"
            @click="turn(reading.newer)"
          >
            Plus récent ›
          </button>
        </template>
        <template v-if="reading">
          <p class="muted">{{ reading.avis.date }}</p>
          <h2>{{ reading.avis.titre || "Nouvel avis" }}</h2>
          <p>{{ reading.avis.qui }}</p>
          <p v-if="reading.about" class="muted">Concerne : {{ reading.about }}</p>
          <div v-if="reading.avis.texte" class="part">
            <AvisText :text="reading.avis.texte" :quotes="reading.avis.extraits" />
            <p v-if="reading.avis.remarque" class="muted">{{ reading.avis.remarque }}</p>
          </div>
          <div v-if="reading.avis.avant" class="part">
            <h3>Le début du texte</h3>
            <AvisText :text="reading.avis.avant" />
          </div>
          <details v-if="reading.avis.entete" class="part">
            <summary>En-tête du document</summary>
            <AvisText :text="reading.avis.entete" />
          </details>
          <button
            v-if="!writing"
            type="button"
            class="pill mt-6"
            data-testid="avis-write"
            @click="writing = true"
          >
            <Pencil aria-hidden="true" />Modifier
          </button>
          <div v-else class="part">
            <ProfilForm :pane="pane" :fiche="fiche" :edit="edit" :today="today" :phone="phone" />
          </div>
        </template>
        <template v-else-if="pane.kind === 'materiel'">
          <Unreadable v-if="moi.materielNote?.error" :path="MATERIEL_PATH" />
          <MaterielForm v-else-if="moi.materiel" />
          <p v-else :role="moi.errors.materiel ? 'alert' : undefined">
            {{ moi.errors.materiel?.text ?? "Chargement…" }}
          </p>
        </template>
        <ProfilForm
          v-else
          ref="form"
          :key="paneId(pane)"
          :pane="pane"
          :fiche="fiche"
          :edit="edit"
          :today="today"
          :phone="phone"
          :previous="previous"
        />
      </ProfilPaneShell>
    </template>
  </div>
</template>
