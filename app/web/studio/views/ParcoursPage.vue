<script setup lang="ts">
import { computed, nextTick, onMounted, ref } from "vue";
import { useEventListener } from "@vueuse/core";
import { Plus, Trash2, Upload, X } from "@lucide/vue";
import { freeId } from "../../../domain/fiche";
import {
  kmText,
  readGpx,
  readKm,
  readPassages,
  SEP,
  type Parcours,
} from "../../../domain/parcours";
import RouteTrace from "../../components/RouteTrace.vue";
import StatusPill from "../../components/StatusPill.vue";
import HistoryButtons from "../components/HistoryButtons.vue";
import InvalidNote from "../components/InvalidNote.vue";
import { useStudioStore } from "../store";
import { useParcours } from "../useParcours";
import "../components/moi/profil.css";

/** Les parcours de footing : on les lit, on en touche un pour le modifier, il s'écrit seul. */
const store = useStudioStore();
const desk = useParcours();
const { list, status } = desk;
const mapUrl = (p: Pick<Parcours, "carte">) =>
  list.value.fond && p.carte ? `/api/studio/image/parcours/${p.carte.image}` : null;
const hasMap = computed(() => list.value.parcours.some((p) => p.carte));

const tools = ref<Element | null>(null);
onMounted(() => (tools.value = document.querySelector("#studio-tools")));

// ---- Volet
type Fresh = Omit<Parcours, "id" | "km"> & { km?: number };
const NEW = "+";
const open = ref<string | null>(null);
/** Un ajout n'entre dans la liste qu'avec un nom et une distance. */
const fresh = ref<Fresh>({ nom: "", passages: [] });
const current = computed<Fresh | undefined>(() =>
  open.value === NEW ? fresh.value : list.value.parcours.find((p) => p.id === open.value),
);
const notice = ref<string | null>(null);
const pane = ref<HTMLElement | null>(null);
let opener: HTMLElement | null = null;
async function show(id: string): Promise<void> {
  opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  if (id === NEW) fresh.value = { nom: "", passages: [] };
  notice.value = null;
  open.value = id;
  await nextTick();
  (id === NEW ? pane.value?.querySelector<HTMLElement>("[data-first]") : pane.value)?.focus({
    preventScroll: true,
  });
}
function close(): void {
  // Un champ encore ouvert s'écrit avant que le volet parte.
  if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  open.value = null;
  void nextTick(() => opener?.isConnected && opener.focus({ preventScroll: true }));
}

function change(edit: (p: Fresh) => void): void {
  notice.value = null;
  if (open.value !== NEW) {
    const id = open.value;
    desk.edit((l) => {
      const p = l.parcours.find((x) => x.id === id);
      if (p) edit(p);
    });
    return;
  }
  const next: Fresh = { ...fresh.value };
  edit(next);
  fresh.value = next;
  const { nom, km } = next;
  if (!nom || km === undefined) return;
  const id = freeId("parcours", list.value.parcours);
  desk.edit((l) => void l.parcours.push({ ...next, id, km }));
  open.value = id;
}
const textOf = (e: Event) => (e.target as HTMLInputElement).value.trim();
/** Refusé : le champ reprend ce qui est écrit dans la note. */
function refuse(e: Event, shown: string, why: string): void {
  (e.target as HTMLInputElement).value = shown;
  notice.value = why;
}
function setName(e: Event): void {
  const nom = textOf(e);
  if (nom) change((p) => (p.nom = nom));
  else if (open.value !== NEW) refuse(e, current.value?.nom ?? "", "Il faut un nom");
}
const kmShown = computed(() =>
  current.value?.km === undefined ? "" : String(current.value.km).replace(".", ","),
);
function setKm(e: Event): void {
  const km = readKm(textOf(e));
  if (typeof km === "number") change((p) => (p.km = km));
  else if (km === undefined || open.value !== NEW)
    refuse(e, kmShown.value, "Distance en km, par exemple 7,15");
}
const isDefault = computed(() => !!open.value && list.value.defaut === open.value);
const setDefault = (on: boolean) =>
  desk.edit((l) => {
    if (on && open.value) l.defaut = open.value;
    else delete l.defaut;
  });
function remove(): void {
  const id = open.value;
  close();
  desk.edit((l) => {
    l.parcours = l.parcours.filter((p) => p.id !== id);
    if (l.defaut === id) delete l.defaut;
  });
}
const file = ref<HTMLInputElement | null>(null);
async function importGpx(e: Event): Promise<void> {
  const input = e.target as HTMLInputElement;
  const text = await input.files?.[0]?.text();
  input.value = "";
  if (text === undefined) return;
  const read = readGpx(text);
  if (!read) {
    notice.value = "Pas de tracé dans ce fichier";
    return;
  }
  change((p) => {
    p.trace = read.trace;
    p.km = read.km;
    // L'ancienne carte et ses noms ne suivent pas le nouveau tracé.
    delete p.carte;
    delete p.lieux;
  });
}

useEventListener(window, "keydown", (e: KeyboardEvent) => {
  if (e.key === "Escape" && !e.defaultPrevented && open.value) return close();
  if (!(e.ctrlKey || e.metaKey) || e.altKey || e.key.toLowerCase() !== "z") return;
  if ((e.target as Element).closest?.("input:not([type=checkbox]), textarea")) return;
  e.preventDefault();
  if (e.shiftKey) desk.redo();
  else desk.undo();
});
</script>

<template>
  <div class="profil page">
    <Teleport v-if="tools" :to="tools">
      <HistoryButtons
        :can-undo="desk.canUndo.value"
        :can-redo="desk.canRedo.value"
        @undo="desk.undo"
        @redo="desk.redo"
      />
    </Teleport>
    <InvalidNote
      v-if="desk.invalid.value && store.state"
      :note="desk.invalid.value"
      :root="store.state.root"
    />
    <div v-else-if="store.state" class="routes">
      <div class="min-w-0">
        <h1>Parcours de footing</h1>
        <div class="state" role="status" data-testid="parcours-status">
          <template v-if="status === 'conflict'">
            <b>La note a changé ailleurs.</b>
            <button type="button" class="link" @click="desk.reload">Recharger</button>
          </template>
          <template v-else-if="status === 'error'">
            <span class="min-w-0 truncate"><b>Pas enregistré</b> : {{ desk.error.value }}</span>
            <button type="button" class="link" @click="desk.retry">Réessayer</button>
          </template>
          <span v-else class="muted">{{
            status === "saving" ? "Enregistrement…" : "Enregistré"
          }}</span>
        </div>
        <label v-if="hasMap" class="check">
          <input
            type="checkbox"
            class="size-5 accent-foreground"
            :checked="!!list.fond"
            data-testid="map-behind"
            @change="desk.edit((l) => (l.fond = ($event.target as HTMLInputElement).checked))"
          />
          Carte derrière le tracé
        </label>
        <ul class="mt-4 grid gap-2">
          <li v-for="p in list.parcours" :key="p.id">
            <button
              type="button"
              class="route"
              :aria-pressed="open === p.id"
              data-testid="route-row"
              @click="open === p.id ? close() : show(p.id)"
            >
              <RouteTrace :parcours="p" :width="240" :height="150" labels :map="mapUrl(p)" />
              <span class="min-w-0">
                <span class="block text-xl font-bold">{{ p.nom }}</span>
                <span class="block"
                  >{{ kmText(p.km)
                  }}<span v-if="p.id === list.defaut" class="muted"> · par défaut</span></span
                >
                <span class="muted block">{{ p.passages.join(SEP) }}</span>
              </span>
            </button>
          </li>
        </ul>
        <button type="button" class="pill mt-4" data-testid="route-add" @click="show(NEW)">
          <Plus aria-hidden="true" />Ajouter un parcours
        </button>
      </div>
      <!-- Largeur gardée : ouvrir le volet ne déplace pas la liste. -->
      <aside
        v-if="current"
        :key="open === NEW ? NEW : 'route'"
        ref="pane"
        tabindex="-1"
        class="side"
        :aria-label="current.nom || 'Nouveau parcours'"
        data-testid="route-pane"
      >
        <div class="head">
          <h2>{{ current.nom || "Nouveau parcours" }}</h2>
          <button type="button" class="round" aria-label="Fermer" @click="close">
            <X aria-hidden="true" />
          </button>
        </div>
        <RouteTrace
          v-if="current.trace"
          :parcours="current"
          :width="380"
          :height="230"
          labels
          :map="mapUrl(current)"
        />
        <button type="button" class="pill justify-center" @click="file?.click()">
          <Upload aria-hidden="true" />Importer un tracé (GPX)
        </button>
        <input
          ref="file"
          type="file"
          accept=".gpx"
          class="hidden!"
          data-testid="gpx-file"
          @change="importGpx"
        />
        <label
          >Nom<input data-first :value="current.nom" data-testid="route-name" @change="setName"
        /></label>
        <label
          >Passages<textarea
            rows="3"
            :value="current.passages.join(SEP)"
            data-testid="route-passages"
            @change="change((p) => (p.passages = readPassages(textOf($event))))"
          />
        </label>
        <label
          >Distance (km)<input
            inputmode="decimal"
            :value="kmShown"
            data-testid="route-km"
            @change="setKm"
        /></label>
        <p role="alert" class="min-h-7">
          <StatusPill v-if="notice" kind="error">{{ notice }}</StatusPill>
        </p>
        <template v-if="open !== NEW">
          <span class="check">
            <input
              id="route-default"
              type="checkbox"
              class="size-5 accent-foreground"
              :checked="isDefault"
              data-testid="route-default"
              @change="setDefault(($event.target as HTMLInputElement).checked)"
            />
            <label for="route-default">Par défaut</label>
          </span>
          <button
            type="button"
            class="pill plain self-start"
            data-testid="route-remove"
            @click="remove"
          >
            <Trash2 aria-hidden="true" />Supprimer
          </button>
        </template>
      </aside>
    </div>
    <p v-else-if="!store.error" class="muted">Chargement…</p>
  </div>
</template>

<style scoped>
.routes {
  display: grid;
  max-width: 78rem;
  grid-template-columns: minmax(0, 1fr) 26rem;
  gap: 2.5rem;
  align-items: start;
}
.state {
  display: flex;
  height: 2.25rem;
  align-items: center;
  gap: 1rem;
  font-size: 0.875rem;
  white-space: nowrap;
}
.check {
  display: flex;
  min-height: 2.75rem;
  align-items: center;
  gap: 0.75rem;
  cursor: pointer;
}
.route {
  display: grid;
  width: 100%;
  grid-template-columns: 15rem minmax(0, 1fr);
  gap: 1.5rem;
  align-items: center;
  border-radius: 1rem;
  padding: 1rem;
  text-align: left;
}
.route:hover {
  background: var(--surface);
}
.route[aria-pressed="true"] {
  background: var(--surface-2);
}
.side {
  position: sticky;
  top: 1.5rem;
  display: flex;
  flex-direction: column;
  gap: 1rem;
  border-radius: 1rem;
  background: var(--surface);
  padding: 1.5rem;
  outline: none;
}
.side > label {
  color: var(--muted-foreground);
  font-size: 0.875rem;
}
.side :is(input:not([type="checkbox"]), textarea) {
  display: block;
  width: 100%;
  min-height: 2.75rem;
  margin-top: 0.25rem;
  border: 1px solid var(--border-strong);
  border-radius: 0.75rem;
  background: var(--background);
  padding: 0.5rem 0.75rem;
  color: var(--foreground);
  font-size: 1rem;
}
</style>
