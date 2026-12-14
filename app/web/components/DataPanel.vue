<script setup lang="ts">
import { computed, onMounted, ref, shallowRef } from "vue";
import { useRoute, useRouter } from "vue-router";
import { ChevronDown, Copy, FolderInput, FolderSync, FolderX, Share } from "@lucide/vue";
import { Button } from "@/components/ui/button";
import { readBundle, summarize, type BundleSummary } from "../../domain/read-bundle";
import { shareDeps, takeSharedBundle } from "../share-target";
import { useAppStore } from "../stores/app";
import { useStorage } from "@vueuse/core";
import {
  buildJournalExport,
  toVaultLine,
  type JournalEntry,
  type SeanceEntry,
} from "../../domain/journal";
import { ddmm } from "../../domain/home";
import { allowed, writeJournal } from "../sync";
import { useSync } from "../composables/useSync";

/**
 * Groupe « Téléphone » des Paramètres (lot 15) : synchroniser, importer, exporter, sur place.
 * Ce qui sert rarement (dates, copie, dossier) est replié sous « Détails ».
 */
const {
  supported,
  folder,
  message: syncMessage,
  failed: syncFailed,
  busy,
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

const lastExportAt = useStorage<string | null>("lastExportAt", null);
const exported = ref<number | null>(null);
/** Où est parti le fichier ; rien à dire quand c'est la feuille de partage qui l'a pris. */
const exportedTo = ref<string | null>(null);
const exportError = ref<string | null>(null);

const lastExportText = computed(() =>
  lastExportAt.value ? `dernier export le ${ddmm(lastExportAt.value)}` : "jamais exporté",
);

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

/** Dossier déjà choisi : le journal y est écrit, sans passer par un téléchargement. */
async function writeToFolder(now: Date, all: JournalEntry[]): Promise<boolean> {
  const dir = folder.value;
  if (!dir) return false;
  try {
    if (!(await allowed(dir, true))) return false;
    await writeJournal(dir, {
      journal: all,
      today: store.today,
      now: now.toISOString(),
    });
    return true;
  } catch {
    return false;
  }
}

async function exportJournal() {
  exportError.value = null;
  exportedTo.value = null;
  const now = new Date();
  // Fichier complet, effacements compris : sans eux, l'ordinateur garderait une note effacée.
  const all = await store.exportEntries();
  if (await writeToFolder(now, all)) {
    exportedTo.value = `dans le dossier ${folder.value?.name}`;
    lastExportAt.value = store.today;
    exported.value = store.journal.length;
    return;
  }
  const data = buildJournalExport(all, now.toISOString());
  // L'heure dans le nom : un deuxième export du jour ne fait pas demander « télécharger à nouveau ? ».
  const time = [now.getHours(), now.getMinutes(), now.getSeconds()]
    .map((n) => String(n).padStart(2, "0"))
    .join("");
  const name = `journal-${store.today}-${time}.json`;
  const file = new File([JSON.stringify(data, null, 2)], name, { type: "application/json" });
  const download = () => {
    const url = URL.createObjectURL(file);
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    a.click();
    exportedTo.value = "dans Téléchargements";
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  try {
    if (navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ files: [file] });
      } catch (e) {
        if (e instanceof DOMException && e.name === "AbortError") return;
        download();
      }
    } else {
      download();
    }
  } catch {
    exportError.value = "Export impossible.";
    return;
  }
  lastExportAt.value = store.today;
  exported.value = data.entries.length;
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

      <div v-if="outcome?.ok" role="status" :class="[CARD, 'gap-2 p-4']">
        <p class="font-semibold">Séances importées.</p>
        <p>{{ outcome.summary }}</p>
        <p class="text-sm text-muted-foreground">Journal conservé.</p>
        <p v-if="outcome.droppedAdjustments > 0" class="text-sm text-muted-foreground">
          {{ outcome.droppedAdjustments }}
          {{ outcome.droppedAdjustments > 1 ? "ajustements abandonnés" : "ajustement abandonné" }} :
          la dose a changé.
        </p>
        <Button size="xl" variant="outline" @click="router.push({ name: 'home' })">
          Voir la semaine
        </Button>
      </div>
      <div v-else-if="outcome" role="alert" :class="[CARD, 'gap-2 p-4']">
        <p class="font-semibold">Import refusé. Rien n'a été modifié.</p>
        <ul class="list-disc pl-5">
          <li v-for="m in outcome.errors" :key="m">{{ m }}</li>
        </ul>
      </div>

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
          <p>{{ current.text }}</p>
          <p v-if="store.importedAt" class="text-sm text-muted-foreground">
            Importé le {{ fmt(store.importedAt) }}
          </p>
        </div>
        <div v-else data-testid="empty" class="px-4 py-3">
          <p>Aucune séance pour l'instant.</p>
          <ol class="mt-2 list-decimal space-y-1 pl-5 text-sm text-muted-foreground">
            <li>Sur l'ordinateur, lancer <code>pnpm compile</code>.</li>
            <li>Envoyer <code>bundle.zip</code> au téléphone.</li>
            <li>Ici, « Importer les séances », ou depuis Fichiers : Partager, Sport Studio.</li>
          </ol>
        </div>
        <button
          v-if="supported"
          type="button"
          :class="ROW"
          :disabled="busy"
          data-testid="sync"
          @click="sync"
        >
          <span class="min-w-0 flex-1">
            <span class="block font-semibold">{{
              busy ? "Synchronisation…" : "Synchroniser"
            }}</span>
            <span class="block text-sm text-muted-foreground">{{
              folder ? `Dossier ${folder.name}` : "Choisir une fois le dossier SportStudio"
            }}</span>
          </span>
          <FolderSync class="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
        </button>
        <!-- Déjà des séances (ou un fichier à confirmer) : l'import est une rangée de la carte. -->
        <button
          v-if="!plainImport"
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
        <button type="button" :class="ROW" data-testid="export" @click="exportJournal">
          <span class="min-w-0 flex-1">
            <span class="block">Exporter le journal</span>
            <span class="block text-sm text-muted-foreground" data-testid="export-fact">
              {{ store.journal.length }} {{ store.journal.length > 1 ? "entrées" : "entrée" }} ·
              {{ lastExportText }}
            </span>
          </span>
          <Share class="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
        </button>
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
      <p v-if="syncMessage" :role="syncFailed ? 'alert' : 'status'" data-testid="sync-message">
        {{ syncMessage }}
      </p>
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
      <p v-if="exported !== null" role="status" data-testid="exported">
        Journal exporté ({{ exported }} {{ exported > 1 ? "entrées" : "entrée" }}){{
          exportedTo ? ` ${exportedTo}` : ""
        }}.
      </p>
      <p v-if="exportError" role="alert">{{ exportError }}</p>
    </template>
  </section>
</template>
