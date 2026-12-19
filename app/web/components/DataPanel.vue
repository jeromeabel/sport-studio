<script setup lang="ts">
import { computed, onMounted, ref, shallowRef } from "vue";
import { useRoute, useRouter } from "vue-router";
import { Check, ChevronDown, Copy, FolderInput, FolderSync, FolderX, Share } from "@lucide/vue";
import { Button } from "@/components/ui/button";
import StatusCard from "./StatusCard.vue";
import { readBundle, summarize, type BundleSummary } from "../../domain/read-bundle";
import { shareDeps, takeSharedBundle } from "../share-target";
import { useAppStore } from "../stores/app";
import { ddmm } from "../../domain/home";
import { toVaultLine, type SeanceEntry } from "../../domain/journal";
import { useSync } from "../composables/useSync";
import { useJournalExport } from "../composables/useJournalExport";

/**
 * Groupe « Téléphone » des Paramètres (lots 15, 20) : deux faits datés (séances, journal), puis
 * deux vrais boutons, Synchroniser et Exporter. Ce qui sert rarement (import à la main, copie,
 * dossier) est replié sous « Détails ».
 */
const {
  supported,
  folder,
  message: syncMessage,
  failed: syncFailed,
  busy,
  checked,
  sync,
  forget,
} = useSync();

const store = useAppStore();
const router = useRouter();
const route = useRoute();
const input = ref<HTMLInputElement | null>(null);
type Outcome =
  { ok: true; summary: string; droppedAdjustments: number } | { ok: false; errors: string[] };
const outcome = ref<Outcome | null>(null);
const notice = ref<string | null>(null);
/** Fichier partagé en attente de confirmation : jamais importé sans un geste de l'utilisateur. */
const received = shallowRef<{ blob: Blob; summary: BundleSummary } | null>(null);

const current = computed(() => (store.bundle ? summarize(store.bundle, store.today) : null));

const fmt = (iso: string) => {
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(d.getDate())}/${p(d.getMonth() + 1)} à ${p(d.getHours())}:${p(d.getMinutes())}`;
};

/** Bouton plein : « Importer les séances » seulement s'il n'y a aucun fichier et rien en attente. */
const plainImport = computed(() => !current.value && !received.value);

/** Pastille d'état (lot 20) : fond pastel et texte, jamais une couleur seule. */
const PILL = "shrink-0 rounded-full px-2.5 py-1 text-sm font-semibold leading-tight";
const PILL_TONE = {
  ok: "bg-status-success/12 text-status-success",
  todo: "bg-status-warning/12 text-status-warning",
  error: "bg-status-error/12 text-status-error",
};
type Pill = { text: string; tone: keyof typeof PILL_TONE };

const NO_FILE = "Aucun fichier reçu.";

/** Mêmes cartes et rangées que l'écran Paramètres (une action = une rangée, icône à droite). */
const CARD = "flex flex-col overflow-hidden rounded-2xl bg-surface";
const ROW =
  "hover-tint flex min-h-14 w-full cursor-pointer items-center gap-3 px-4 py-2 text-left disabled:cursor-default disabled:text-muted-foreground";

/** Réception du « Partager → Sport Studio » : la requête n'est traitée qu'une fois. */
let receiving = false;
async function receiveShared() {
  const shared = route.query.shared;
  if (shared === undefined || receiving) return;
  receiving = true;
  await router.replace({ query: {} });
  if (shared !== "1") {
    notice.value = NO_FILE;
    return;
  }
  try {
    const caches = shareDeps.caches();
    const blob = caches ? await takeSharedBundle(caches) : null;
    if (!blob) {
      notice.value = NO_FILE;
      return;
    }
    const read = readBundle(new Uint8Array(await blob.arrayBuffer()));
    if (!read.ok) {
      outcome.value = { ok: false, errors: read.errors };
      return;
    }
    received.value = { blob, summary: summarize(read.bundle, store.today) };
  } catch {
    outcome.value = { ok: false, errors: ["Le fichier reçu n'a pas pu être lu."] };
  }
}
onMounted(receiveShared);

async function confirmImport() {
  const r = received.value;
  if (!r) return;
  received.value = null;
  outcome.value = await store.importFile(r.blob);
}

function cancelImport() {
  received.value = null;
  notice.value = "Import annulé.";
}

const { exported, exportedTo, exportError, lastExportAt, pending, exportJournal } =
  useJournalExport();

/** « Synchroniser » plein quand tout est réglé : des séances, un dossier choisi, pas d'échec. */
const syncReady = computed(() => !!current.value && !!folder.value && !syncFailed.value);
/** Vient d'aboutir : le bouton le dit lui-même. */
const synced = computed(() => checked.value && !!syncMessage.value && !busy.value);

/**
 * Séances : « À jour » seulement après comparaison avec le fichier du dossier (le téléphone ne
 * peut pas interroger l'ordinateur). Sans dossier, la date suffit : pas de pastille.
 */
const bundlePill = computed((): Pill | null => {
  if (!current.value) return { text: "Pas encore", tone: "todo" };
  if (!folder.value) return null;
  if (syncFailed.value) return { text: "À vérifier", tone: "error" };
  return checked.value ? { text: "À jour", tone: "ok" } : { text: "À synchroniser", tone: "todo" };
});
const journalPill = computed((): Pill | null => {
  if (store.journal.length === 0) return null;
  return pending.value > 0
    ? { text: `${pending.value} à envoyer`, tone: "todo" }
    : { text: "À jour", tone: "ok" };
});
const plural = (n: number, one: string) => `${n} ${one}${n > 1 ? "s" : ""}`;
const contents = computed(() => {
  const c = current.value;
  if (!c) return "";
  return [plural(c.seances, "séance"), plural(c.exos, "exercice"), c.programme?.name]
    .filter(Boolean)
    .join(" · ");
});
/** Date seule avant le lot 20 : pas d'heure inventée. */
const exportDate = computed(() => {
  const at = lastExportAt.value;
  if (!at) return "Jamais envoyé";
  return `Envoyé le ${at.length > 10 ? fmt(at) : ddmm(at)}`;
});

const copied = ref(false);
const copyFailed = ref(false);
const titleOf = (slug: string) => store.bundle?.seances.find((s) => s.slug === slug)?.title ?? slug;

async function copyLines() {
  const lines = store.journal
    .filter((e): e is SeanceEntry => e.kind === "seance")
    .sort((a, b) => a.date.localeCompare(b.date) || a.startedAt.localeCompare(b.startedAt))
    .map((e) => toVaultLine(e, titleOf(e.seance)));
  copied.value = false;
  copyFailed.value = false;
  try {
    await navigator.clipboard.writeText(lines.join("\n"));
    copied.value = true;
  } catch {
    copyFailed.value = true;
  }
}

async function onPick(e: Event) {
  const el = e.target as HTMLInputElement;
  const file = el.files?.[0];
  if (!file) return;
  outcome.value = await store.importFile(file);
  el.value = "";
}
</script>

<template>
  <section class="flex flex-col gap-3" data-testid="group-phone">
    <h2 class="section-label">Téléphone</h2>

    <p v-if="store.status === 'loading'" role="status">Lecture des données…</p>

    <template v-else>
      <!-- En tête : le résultat du dernier geste, puis le fichier reçu à confirmer. -->
      <p v-if="notice" role="status" data-testid="notice" :class="[CARD, 'px-4 py-3']">
        {{ notice }}
      </p>

      <StatusCard v-if="outcome?.ok" kind="success" title="Séances importées.">
        <p class="text-muted-foreground">Journal conservé.</p>
        <p v-if="outcome.droppedAdjustments > 0" class="text-muted-foreground">
          {{ outcome.droppedAdjustments }}
          {{ outcome.droppedAdjustments > 1 ? "ajustements abandonnés" : "ajustement abandonné" }} :
          la dose a changé.
        </p>
      </StatusCard>
      <StatusCard v-else-if="outcome" kind="error" title="Import refusé. Rien n'a été modifié.">
        <ul class="list-disc pl-5">
          <li v-for="m in outcome.errors" :key="m">{{ m }}</li>
        </ul>
      </StatusCard>

      <section v-if="received" class="flex flex-col gap-2" data-testid="received">
        <h2 class="section-label">Fichier reçu</h2>
        <div :class="[CARD, 'gap-2 p-4']">
          <p>{{ received.summary.text }}</p>
          <p class="text-sm text-muted-foreground">
            Compilé le {{ fmt(received.summary.compiledAt) }}
          </p>
          <Button size="primary-action" data-testid="confirm-import" @click="confirmImport">
            Confirmer
          </Button>
          <Button size="xl" variant="outline" data-testid="cancel-import" @click="cancelImport">
            Annuler
          </Button>
        </div>
      </section>

      <div :class="[CARD, 'divide-y divide-border']">
        <div v-if="current" data-testid="current-bundle" class="px-4 py-3">
          <div class="flex items-center gap-2">
            <p class="min-w-0 flex-1 text-lg font-semibold">Séances</p>
            <span
              v-if="bundlePill"
              :class="[PILL, PILL_TONE[bundlePill.tone]]"
              data-testid="pill-bundle"
              >{{ bundlePill.text }}</span
            >
          </div>
          <p v-if="store.importedAt">Importées le {{ fmt(store.importedAt) }}</p>
          <p class="text-sm text-muted-foreground">{{ contents }}</p>
        </div>
        <div v-else data-testid="empty" class="px-4 py-3">
          <div class="flex items-center gap-2">
            <p class="min-w-0 flex-1">Aucune séance pour l'instant.</p>
            <span
              v-if="bundlePill"
              :class="[PILL, PILL_TONE[bundlePill.tone]]"
              data-testid="pill-bundle"
              >{{ bundlePill.text }}</span
            >
          </div>
          <ol class="mt-2 list-decimal space-y-1 pl-5 text-sm text-muted-foreground">
            <li>Sur l'ordinateur, lancer <code>pnpm compile</code>.</li>
            <li>Envoyer <code>bundle.zip</code> au téléphone.</li>
            <li>Ici, « Importer les séances », ou depuis Fichiers : Partager, Sport Studio.</li>
          </ol>
        </div>
        <div data-testid="journal-state" class="px-4 py-3">
          <div class="flex items-center gap-2">
            <p class="min-w-0 flex-1 text-lg font-semibold">Journal</p>
            <span
              v-if="journalPill"
              :class="[PILL, PILL_TONE[journalPill.tone]]"
              data-testid="pill-export"
              >{{ journalPill.text }}</span
            >
          </div>
          <p data-testid="export-fact">{{ exportDate }}</p>
          <p class="text-sm text-muted-foreground">
            {{ store.journal.length }} {{ store.journal.length > 1 ? "entrées" : "entrée" }}
          </p>
        </div>
      </div>

      <div v-if="supported" class="flex flex-col gap-1">
        <Button
          :size="syncReady ? 'primary-action' : 'xl'"
          :variant="syncReady ? 'default' : 'outline'"
          :disabled="busy"
          data-testid="sync"
          @click="sync"
        >
          <component :is="synced ? Check : FolderSync" class="size-5" aria-hidden="true" />
          {{ busy ? "Synchronisation…" : synced ? "Synchronisé" : "Synchroniser" }}
        </Button>
        <p class="text-center text-sm text-muted-foreground" data-testid="sync-folder">
          {{ folder ? `Dossier ${folder.name}` : "Choisir une fois le dossier SportStudio" }}
        </p>
      </div>
      <p v-if="syncMessage" :role="syncFailed ? 'alert' : 'status'" data-testid="sync-message">
        {{ syncMessage }}
      </p>
      <Button size="xl" variant="outline" data-testid="export" @click="exportJournal">
        <Share class="size-5" aria-hidden="true" />
        Exporter le journal
      </Button>
      <p v-if="exported !== null" role="status" data-testid="exported">
        Journal exporté ({{ exported }} {{ exported > 1 ? "entrées" : "entrée" }}){{
          exportedTo ? ` ${exportedTo}` : ""
        }}.
      </p>
      <p v-if="exportError" role="alert">{{ exportError }}</p>
      <!-- Sans accès aux dossiers, l'import à la main est le seul chemin : il reste visible. -->
      <Button
        v-if="!plainImport && !supported"
        size="xl"
        variant="outline"
        :disabled="store.importing"
        data-testid="import"
        @click="input?.click()"
      >
        <FolderInput class="size-5" aria-hidden="true" />
        {{ store.importing ? "Import en cours…" : "Importer les séances" }}
      </Button>

      <div :class="CARD">
        <details class="group" data-testid="data-more">
          <summary :class="[ROW, 'list-none [&::-webkit-details-marker]:hidden']">
            <span class="min-w-0 flex-1">Détails</span>
            <ChevronDown
              class="size-5 shrink-0 text-muted-foreground transition-transform group-open:rotate-180"
              aria-hidden="true"
            />
          </summary>
          <div class="divide-y divide-border border-t border-border">
            <p v-if="current" class="px-4 py-3 text-sm text-muted-foreground">
              Séances compilées le {{ fmt(current.compiledAt) }}. Le journal ne vit que sur ce
              téléphone.
            </p>
            <button
              v-if="!plainImport && supported"
              type="button"
              :class="ROW"
              :disabled="store.importing"
              data-testid="import"
              @click="input?.click()"
            >
              <span class="min-w-0 flex-1">{{
                store.importing ? "Import en cours…" : "Importer les séances"
              }}</span>
              <FolderInput class="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
            </button>
            <button type="button" :class="ROW" data-testid="copy" @click="copyLines">
              <span class="min-w-0 flex-1">Copier pour le tableau</span>
              <Copy class="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
            </button>
            <button
              v-if="folder"
              type="button"
              :class="ROW"
              data-testid="forget-folder"
              @click="forget"
            >
              <span class="min-w-0 flex-1">Oublier le dossier</span>
              <FolderX class="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
            </button>
          </div>
        </details>
      </div>
      <!-- Rien encore : c'est le seul geste utile, donc le bouton plein de l'écran. -->
      <Button
        v-if="plainImport"
        size="primary-action"
        :disabled="store.importing"
        data-testid="import"
        @click="input?.click()"
      >
        {{ store.importing ? "Import en cours…" : "Importer les séances" }}
      </Button>
      <input
        ref="input"
        type="file"
        accept=".zip,application/zip"
        class="hidden"
        data-testid="file-input"
        @change="onPick"
      />
      <p v-if="copied" role="status">Copié</p>
      <p v-if="copyFailed" role="alert">Copie impossible.</p>
    </template>
  </section>
</template>
