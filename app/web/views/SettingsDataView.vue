<script setup lang="ts">
import ViewHeader from "@/components/ViewHeader.vue";
import { computed, onMounted, ref, shallowRef } from "vue";
import { useRoute, useRouter } from "vue-router";
import { Button } from "@/components/ui/button";
import { readBundle, summarize, type BundleSummary } from "../../domain/read-bundle";
import { shareDeps, takeSharedBundle } from "../share-target";
import { useAppStore } from "../stores/app";
import { useStorage } from "@vueuse/core";
import { buildJournalExport, toVaultLine, type SeanceEntry } from "../../domain/journal";
import { ddmm } from "../../domain/home";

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

async function exportJournal() {
  exportError.value = null;
  const now = new Date();
  const data = buildJournalExport(store.journal, now.toISOString());
  const name = `journal-${store.today}.json`;
  const file = new File([JSON.stringify(data, null, 2)], name, { type: "application/json" });
  const download = () => {
    const url = URL.createObjectURL(file);
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    a.click();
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
  <section class="mx-auto flex max-w-xl flex-col gap-5 p-4">
    <ViewHeader title="Données" />

    <p v-if="store.status === 'loading'" role="status">Lecture des données…</p>

    <template v-else>
      <!-- En tête : le résultat du dernier geste, puis le fichier reçu à confirmer. -->
      <p v-if="notice" role="status" data-testid="notice">{{ notice }}</p>

      <div v-if="outcome?.ok" role="status" class="flex flex-col gap-2">
        <p class="font-semibold">Séances importées.</p>
        <p>{{ outcome.summary }}</p>
        <p>Journal conservé.</p>
        <p v-if="outcome.droppedAdjustments > 0">
          {{ outcome.droppedAdjustments }}
          {{ outcome.droppedAdjustments > 1 ? "ajustements abandonnés" : "ajustement abandonné" }} :
          la dose a changé.
        </p>
        <Button size="xl" variant="outline" @click="router.push({ name: 'home' })">
          Voir la semaine
        </Button>
      </div>
      <div v-else-if="outcome" role="alert" class="flex flex-col gap-2">
        <p class="font-semibold">Import refusé. Rien n'a été modifié.</p>
        <ul class="list-disc pl-5">
          <li v-for="m in outcome.errors" :key="m">{{ m }}</li>
        </ul>
      </div>

      <div v-if="received" class="flex flex-col gap-2" data-testid="received">
        <h2 class="text-base font-semibold">Fichier reçu</h2>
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

      <section class="flex flex-col gap-2 border-t border-border pt-3">
        <h2 class="text-sm font-semibold">Séances</h2>
        <div v-if="current" data-testid="current-bundle">
          <p>{{ current.text }}</p>
          <p class="text-sm text-muted-foreground">Compilé le {{ fmt(current.compiledAt) }}</p>
          <p v-if="store.importedAt" class="text-sm text-muted-foreground">
            Importé le {{ fmt(store.importedAt) }}
          </p>
        </div>
        <div v-else data-testid="empty">
          <p>Aucune séance pour l'instant.</p>
          <ol class="mt-2 list-decimal space-y-1 pl-5">
            <li>Sur l'ordinateur, lancer <code>pnpm compile</code>.</li>
            <li>Envoyer <code>bundle.zip</code> au téléphone.</li>
            <li>Ici, « Importer les séances », ou depuis Fichiers : Partager, Sport Studio.</li>
          </ol>
        </div>
        <Button
          :size="plainImport ? 'primary-action' : 'xl'"
          :variant="plainImport ? 'default' : 'outline'"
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
      </section>

      <section class="flex flex-col gap-2 border-t border-border pt-3">
        <h2 class="text-sm font-semibold">Journal</h2>
        <Button size="xl" variant="outline" data-testid="export" @click="exportJournal">
          Exporter le journal
        </Button>
        <Button size="xl" variant="outline" data-testid="copy" @click="copyLines">
          Copier pour le tableau
        </Button>
        <p v-if="copied" role="status">Copié</p>
        <p v-if="copyFailed" role="alert">Copie impossible.</p>
        <p v-if="exported !== null" role="status" data-testid="exported">
          Journal exporté ({{ exported }} {{ exported > 1 ? "entrées" : "entrée" }}).
        </p>
        <p v-if="exportError" role="alert">{{ exportError }}</p>
        <p class="text-sm text-muted-foreground" data-testid="export-fact">
          {{ store.journal.length }} {{ store.journal.length > 1 ? "entrées" : "entrée" }} ·
          {{ lastExportText }}
        </p>
        <p class="text-sm text-muted-foreground">Le journal ne vit que sur ce téléphone.</p>
      </section>
    </template>
  </section>
</template>
