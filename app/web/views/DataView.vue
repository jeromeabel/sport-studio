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
import { useConseilPrefs } from "../composables/useConseilPrefs";
import { useSignalPrefs } from "../composables/useSignals";
import { useThemePrefs } from "../composables/useThemePrefs";

const appVersion = __APP_VERSION__;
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

const { sound, vibration } = useSignalPrefs();
const conseilPrefs = useConseilPrefs();
const CONSEIL_SOURCES = [
  { id: "moi", label: "Moi" },
  { id: "soignant", label: "Soignant" },
  { id: "coach", label: "Coach" },
] as const;
const themePrefs = useThemePrefs();
const MODE_CHOICES = [
  { id: "system", label: "Système" },
  { id: "dark", label: "Sombre" },
  { id: "light", label: "Clair" },
] as const;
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
  <section class="flex flex-col gap-4 p-4">
    <ViewHeader title="Données" />

    <p v-if="store.status === 'loading'" role="status">Lecture des données…</p>

    <template v-else>
      <p v-if="notice" role="status" data-testid="notice">{{ notice }}</p>

      <!-- Arrivé par « Partager » : la confirmation passe avant tout, seule action principale. -->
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

      <Button
        v-if="!received"
        size="primary-action"
        :disabled="store.importing"
        @click="input?.click()"
      >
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

      <div
        v-if="store.bundle"
        class="flex flex-col gap-2 rounded-lg border border-border p-4"
        data-testid="print-links"
      >
        <h2 class="text-base font-semibold">Imprimer</h2>
        <div class="flex gap-2">
          <RouterLink
            :to="{ name: 'print-seances' }"
            class="inline-flex min-h-12 items-center rounded-md border border-border px-4 underline"
          >
            Séances
          </RouterLink>
          <RouterLink
            :to="{ name: 'print-month' }"
            class="inline-flex min-h-12 items-center rounded-md border border-border px-4 underline"
          >
            Mois
          </RouterLink>
          <RouterLink
            :to="{ name: 'print-day' }"
            class="inline-flex min-h-12 items-center rounded-md border border-border px-4 underline"
          >
            Jours
          </RouterLink>
        </div>
      </div>

      <div class="flex flex-col gap-2 rounded-lg border border-border p-4">
        <h2 class="text-base font-semibold">Journal</h2>
        <Button size="xl" variant="outline" data-testid="export" @click="exportJournal">
          Exporter le journal
        </Button>
        <p class="text-sm text-muted-foreground" data-testid="export-fact">
          {{ store.journal.length }} {{ store.journal.length > 1 ? "entrées" : "entrée" }} ·
          {{ lastExportText }}
        </p>
        <Button size="xl" variant="outline" data-testid="copy" @click="copyLines">
          Copier en lignes
        </Button>
        <p v-if="copied" role="status">Copié</p>
        <p v-if="copyFailed" role="alert">Copie impossible.</p>
        <p class="text-sm text-muted-foreground">Le journal ne vit que sur ce téléphone.</p>
        <p v-if="exported !== null" role="status" data-testid="exported">
          Journal exporté ({{ exported }} {{ exported > 1 ? "entrées" : "entrée" }}).
        </p>
        <p v-if="exportError" role="alert">{{ exportError }}</p>
      </div>

      <div class="flex flex-col gap-1 rounded-lg border border-border p-4">
        <h2 class="text-base font-semibold">Réglages</h2>
        <p class="pt-1 text-sm text-muted-foreground">Affichage</p>
        <div role="radiogroup" aria-label="Affichage" class="flex gap-2">
          <button
            v-for="c in MODE_CHOICES"
            :key="c.id"
            type="button"
            role="radio"
            :aria-checked="themePrefs.mode === c.id"
            :data-testid="`mode-${c.id}`"
            class="min-h-12 flex-1 rounded-md border border-border px-3 aria-checked:border-primary aria-checked:bg-primary aria-checked:text-primary-foreground"
            @click="themePrefs.mode = c.id"
          >
            {{ c.label }}
          </button>
        </div>
        <label class="flex min-h-12 items-center justify-between">
          <span>Son</span>
          <input v-model="sound" type="checkbox" class="size-6" data-testid="sound" />
        </label>
        <label class="flex min-h-12 items-center justify-between">
          <span>Vibration</span>
          <input v-model="vibration" type="checkbox" class="size-6" data-testid="vibration" />
        </label>
        <label class="flex min-h-12 items-center justify-between">
          <span>Conseils</span>
          <input
            v-model="conseilPrefs.all"
            type="checkbox"
            class="size-6"
            data-testid="conseil-all"
          />
        </label>
        <label
          v-for="s in CONSEIL_SOURCES"
          :key="s.id"
          class="flex min-h-12 items-center justify-between pl-4"
          :class="{ 'opacity-50': !conseilPrefs.all }"
        >
          <span>{{ s.label }}</span>
          <input
            v-model="conseilPrefs[s.id]"
            type="checkbox"
            class="size-6"
            :disabled="!conseilPrefs.all"
            :data-testid="`conseil-${s.id}`"
          />
        </label>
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
    <p class="mt-6 text-center text-xs text-muted-foreground">Version {{ appVersion }}</p>
  </section>
</template>
