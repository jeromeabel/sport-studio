<script setup lang="ts">
import { computed, onMounted, ref, shallowRef } from "vue";
import { useRoute, useRouter } from "vue-router";
import { Button } from "@/components/ui/button";
import { readBundle, summarize, type BundleSummary } from "../../domain/read-bundle";
import { shareDeps, takeSharedBundle } from "../share-target";
import { useAppStore } from "../stores/app";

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

async function onPick(e: Event) {
  const el = e.target as HTMLInputElement;
  const file = el.files?.[0];
  if (!file) return;
  outcome.value = await store.importFile(file);
  el.value = "";
}
</script>

<template>
  <section class="flex flex-col gap-4 p-4">
    <h1 class="text-xl font-semibold">Données</h1>

    <p v-if="store.status === 'loading'" role="status">Lecture des données…</p>

    <template v-else>
      <div v-if="current" class="rounded-lg border border-border p-4" data-testid="current-bundle">
        <h2 class="text-base font-semibold">Bundle actuel</h2>
        <p class="mt-1">{{ current.text }}</p>
        <p class="text-sm text-muted-foreground">Compilé le {{ fmt(current.compiledAt) }}</p>
        <p v-if="store.importedAt" class="text-sm text-muted-foreground">
          Importé le {{ fmt(store.importedAt) }}
        </p>
      </div>
      <div v-else class="rounded-lg border border-border p-4" data-testid="empty">
        <h2 class="text-base font-semibold">Aucun bundle</h2>
        <ol class="mt-2 list-decimal space-y-1 pl-5">
          <li>Sur l'ordinateur, lancer <code>pnpm compile</code>.</li>
          <li>Envoyer <code>bundle.zip</code> au téléphone.</li>
          <li>Ici, « Importer un bundle », ou depuis Fichiers : Partager, Sport Studio.</li>
        </ol>
      </div>

      <Button size="primary-action" :disabled="store.importing" @click="input?.click()">
        {{ store.importing ? "Import en cours…" : "Importer un bundle" }}
      </Button>
      <input
        ref="input"
        type="file"
        accept=".zip,application/zip"
        class="hidden"
        data-testid="file-input"
        @change="onPick"
      />

      <p v-if="notice" role="status" data-testid="notice">{{ notice }}</p>

      <div
        v-if="received"
        class="flex flex-col gap-2 rounded-lg border border-border p-4"
        data-testid="received"
      >
        <h2 class="text-base font-semibold">Fichier reçu</h2>
        <p>{{ received.summary.text }}</p>
        <p class="text-sm text-muted-foreground">
          Compilé le {{ fmt(received.summary.compiledAt) }}
        </p>
        <Button size="primary-action" data-testid="confirm-import" @click="confirmImport">
          Importer
        </Button>
        <Button size="xl" variant="outline" data-testid="cancel-import" @click="cancelImport">
          Annuler
        </Button>
      </div>

      <div
        v-if="outcome?.ok"
        role="status"
        class="flex flex-col gap-2 rounded-lg border border-border p-4"
      >
        <p class="font-semibold">Bundle importé.</p>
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
      <div
        v-else-if="outcome"
        role="alert"
        class="flex flex-col gap-2 rounded-lg border-2 border-destructive p-4"
      >
        <p class="font-semibold">Import refusé. Rien n'a été modifié.</p>
        <ul class="list-disc pl-5">
          <li v-for="m in outcome.errors" :key="m">{{ m }}</li>
        </ul>
      </div>
    </template>
  </section>
</template>
