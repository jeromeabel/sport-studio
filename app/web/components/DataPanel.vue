<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, shallowRef } from "vue";
import { useRoute, useRouter } from "vue-router";
import { Check, ChevronDown, Copy, FolderInput, FolderX } from "@lucide/vue";
import { Button } from "@/components/ui/button";
import StatusCard from "./StatusCard.vue";
import StatusPill from "./StatusPill.vue";
import { readBundle, summarize, type BundleSummary } from "../../domain/read-bundle";
import { shareDeps, takeSharedBundle } from "../share-target";
import { useAppStore } from "../stores/app";
import { ddmm } from "../../domain/home";
import { toVaultLine, type SeanceEntry } from "../../domain/journal";
import { useSync, type FolderState, type ImportReply } from "../composables/useSync";
import { useJournalExport } from "../composables/useJournalExport";

/**
 * Groupe « Téléphone » des Paramètres (lots 15, 20, 26) : deux rangées, Données [Importer] et
 * Journal [Exporter]. Chacune porte sa date, puis, à une place réservée, la réponse au dernier geste
 * ou son état (à jour, ou à faire) : rien ne bouge d'un état à l'autre. Ce qui sert rarement est replié sous « Autres actions ».
 */
const {
  supported,
  folder,
  folderState,
  published,
  newer,
  reply,
  journalFailed,
  busy,
  importNew,
  forget,
  auto,
} = useSync();

const store = useAppStore();
const router = useRouter();
const route = useRoute();
const input = ref<HTMLInputElement | null>(null);
/** Fichier partagé en attente de confirmation : jamais importé sans un geste de l'utilisateur. */
const received = shallowRef<{ blob: Blob; summary: BundleSummary } | null>(null);

const fmt = (iso: string) => {
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(d.getDate())}/${p(d.getMonth() + 1)}, ${p(d.getHours())}:${p(d.getMinutes())}`;
};

/** Mêmes cartes et rangées que l'écran Paramètres (une action = une rangée, icône à droite). */
const CARD = "flex flex-col overflow-hidden rounded-2xl bg-surface";
const ROW =
  "hover-tint flex min-h-14 w-full cursor-pointer items-center gap-3 px-4 py-2 text-left disabled:cursor-default disabled:text-muted-foreground";

async function importPicked(file: Blob): Promise<void> {
  reply.value = "running";
  reply.value = await store.importFile(file);
}

/** Réception du « Partager → Sport Studio » : la requête n'est traitée qu'une fois. */
let receiving = false;
async function receiveShared() {
  const shared = route.query.shared;
  if (shared === undefined || receiving) return;
  receiving = true;
  await router.replace({ query: {} });
  if (shared !== "1") {
    reply.value = "nothing-received";
    return;
  }
  try {
    const caches = shareDeps.caches();
    const blob = caches ? await takeSharedBundle(caches) : null;
    if (!blob) {
      reply.value = "nothing-received";
      return;
    }
    const read = readBundle(new Uint8Array(await blob.arrayBuffer()));
    if (!read.ok) {
      reply.value = { ok: false, errors: read.errors };
      return;
    }
    received.value = { blob, summary: summarize(read.bundle, store.today) };
  } catch {
    reply.value = { ok: false, errors: ["Le fichier reçu n'a pas pu être lu."] };
  }
}
onMounted(async () => {
  await receiveShared();
  // Fichier reçu à confirmer : aucun autre import ne passe devant.
  if (!received.value) await auto();
});

async function confirmImport() {
  const r = received.value;
  if (!r) return;
  received.value = null;
  await importPicked(r.blob);
}

function cancelImport() {
  received.value = null;
  reply.value = "cancelled";
}

const { exportedTo, exportError, lastExportAt, pending, exportJournal } = useJournalExport();

type Status = { kind: "error" | "warning" | "success" | "info"; text: string };
const IMPORT_STATUS: Record<Extract<ImportReply, string>, Status> = {
  running: { kind: "info", text: "Import en cours…" },
  same: { kind: "success", text: "Rien de nouveau" },
  absent: { kind: "error", text: "Aucun fichier trouvé" },
  denied: { kind: "error", text: "Accès refusé" },
  unreadable: { kind: "error", text: "Dossier illisible" },
  "nothing-received": { kind: "error", text: "Aucun fichier reçu" },
  cancelled: { kind: "info", text: "Import annulé" },
};
const NEWER: Status = { kind: "warning", text: "Nouvelles données" };
const UP_TO_DATE: Status = { kind: "success", text: "À jour" };
const FOLDER_STATUS: Record<FolderState, Status> = {
  same: UP_TO_DATE,
  newer: NEWER,
  absent: IMPORT_STATUS.absent,
  unreadable: IMPORT_STATUS.unreadable,
};
/**
 * Sans geste récent. Des données en attente passent avant tout, puis un dossier illisible ; ensuite
 * la date en ligne suffit, même sans accès au dossier. Rien n'a répondu : on ne dit pas « à jour ».
 */
const restStatus = computed((): Status | null => {
  if (newer.value) return NEWER;
  if (folderState.value === "unreadable") return IMPORT_STATUS.unreadable;
  if (published.value === "same") return UP_TO_DATE;
  if (folderState.value) return FOLDER_STATUS[folderState.value];
  if (published.value === "offline") return { kind: "info", text: "Pas de réseau" };
  if (!supported) return null;
  return { kind: "info", text: folder.value ? "Pas encore vérifié" : "Dossier à choisir" };
});
const importStatus = computed((): Status | null => {
  const r = reply.value;
  if (r === null) return restStatus.value;
  // Dossier relu sans rien de neuf, alors qu'un envoi est annoncé : le fichier n'est pas arrivé.
  if (r === "same" && newer.value) return { kind: "warning", text: "Fichier pas reçu" };
  if (typeof r === "string") return IMPORT_STATUS[r];
  return r.ok ? UP_TO_DATE : { kind: "error", text: "Refusé, rien changé" };
});
const refused = computed(() => {
  const r = reply.value;
  return r !== null && typeof r !== "string" && !r.ok ? r.errors : [];
});
const dropped = computed(() => {
  const r = reply.value;
  return r !== null && typeof r !== "string" && r.ok ? r.droppedAdjustments : 0;
});
/** Une réussite se lit une fois ; un refus reste jusqu'au prochain import. */
onBeforeUnmount(() => {
  if (refused.value.length === 0) reply.value = null;
});

const entries = (n: number) => `${n} ${n > 1 ? "entrées" : "entrée"}`;
const justExported = ref<string | null>(null);
async function onExport() {
  const count = pending.value;
  const before = lastExportAt.value;
  justExported.value = null;
  await exportJournal();
  // Feuille de partage fermée : rien n'est parti, rien à annoncer.
  if (exportError.value || lastExportAt.value === before) return;
  if (exportedTo.value === "dans Téléchargements") justExported.value = "Dans Téléchargements";
  else if (count === 0) justExported.value = "Journal exporté";
  else justExported.value = `${entries(count)} ${count > 1 ? "exportées" : "exportée"}`;
}
const exportStatus = computed((): Status => {
  if (exportError.value) return { kind: "error", text: "Export impossible" };
  if (journalFailed.value) return { kind: "error", text: "Journal non écrit" };
  if (pending.value > 0) return { kind: "warning", text: `${entries(pending.value)} à exporter` };
  if (justExported.value) return { kind: "success", text: justExported.value };
  return lastExportAt.value
    ? { kind: "success", text: "Journal à jour" }
    : { kind: "info", text: "Rien à exporter" };
});
/** Date seule avant le lot 20 : pas d'heure inventée. */
const exportDate = computed(() => {
  const at = lastExportAt.value;
  if (!at) return "Jamais exporté";
  return `Exporté le ${at.length > 10 ? fmt(at) : ddmm(at)}`;
});
/** La date des données elles-mêmes : celle que l'ordinateur publie à l'envoi. */
const importDate = computed(() =>
  store.bundle ? `Version du ${fmt(store.bundle.manifest.compiledAt)}` : "Jamais importées",
);

/** Un seul bouton plein : le fichier reçu, sinon des données à importer, sinon le journal en attente. */
const importFirst = computed(() => !received.value && (!store.bundle || newer.value));
const exportFirst = computed(() => !received.value && !importFirst.value && pending.value > 0);
const importing = computed(() => busy.value || store.importing);

/** Sans accès aux dossiers, « Importer » ouvre le choix de fichier. */
function onImport() {
  if (supported) void importNew();
  else input.value?.click();
}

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
  await importPicked(file);
  el.value = "";
}
</script>

<template>
  <section class="flex flex-col gap-3" data-testid="group-phone">
    <h2 class="section-label">Téléphone</h2>

    <p v-if="store.status === 'loading'" role="status">Lecture des données…</p>

    <template v-else>
      <!-- Fichier reçu par « Partager » : à confirmer avant tout. -->
      <section v-if="received" class="flex flex-col gap-2" data-testid="received">
        <h2 class="section-label">Fichier reçu</h2>
        <div :class="[CARD, 'gap-2 p-4']">
          <p>{{ received.summary.text }}</p>
          <p class="text-sm text-muted-foreground">
            Compilé le {{ fmt(received.summary.compiledAt) }}
          </p>
          <Button
            size="primary-action"
            variant="default"
            data-testid="confirm-import"
            @click="confirmImport"
          >
            Confirmer
          </Button>
          <Button size="xl" variant="outline" data-testid="cancel-import" @click="cancelImport">
            Annuler
          </Button>
        </div>
      </section>

      <div :class="[CARD, 'divide-y divide-border']">
        <div class="flex items-center gap-2 px-4 py-3">
          <div class="min-w-0 flex-1">
            <p class="text-lg font-semibold">Données</p>
            <p class="text-sm whitespace-nowrap text-muted-foreground" data-testid="import-date">
              {{ importDate }}
            </p>
            <p role="status" class="mt-1 flex h-7 items-center" data-testid="import-reply">
              <StatusPill v-if="importStatus" :kind="importStatus.kind">{{
                importStatus.text
              }}</StatusPill>
            </p>
          </div>
          <Button
            size="xl"
            class="min-w-26 shrink-0"
            :variant="importFirst ? 'default' : 'outline'"
            :disabled="importing"
            data-testid="import"
            @click="onImport"
          >
            Importer
          </Button>
        </div>

        <div class="flex items-center gap-2 px-4 py-3">
          <div class="min-w-0 flex-1">
            <p class="text-lg font-semibold">Journal</p>
            <p class="text-sm whitespace-nowrap text-muted-foreground" data-testid="export-date">
              {{ exportDate }}
            </p>
            <p role="status" class="mt-1 flex h-7 items-center" data-testid="export-reply">
              <StatusPill :kind="exportStatus.kind">{{ exportStatus.text }}</StatusPill>
            </p>
          </div>
          <Button
            size="xl"
            class="min-w-26 shrink-0"
            :variant="exportFirst ? 'default' : 'outline'"
            data-testid="export"
            @click="onExport"
          >
            Exporter
          </Button>
        </div>

        <details class="group" data-testid="data-more">
          <summary :class="[ROW, 'list-none [&::-webkit-details-marker]:hidden']">
            <span class="min-w-0 flex-1">Autres actions</span>
            <ChevronDown
              class="size-5 shrink-0 text-muted-foreground transition-transform group-open:rotate-180"
              aria-hidden="true"
            />
          </summary>
          <div class="divide-y divide-border border-t border-border">
            <button
              v-if="supported"
              type="button"
              :class="ROW"
              :disabled="importing"
              data-testid="import-other"
              @click="input?.click()"
            >
              <span class="min-w-0 flex-1">Importer un autre fichier</span>
              <FolderInput class="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
            </button>
            <button type="button" :class="ROW" data-testid="copy" @click="copyLines">
              <span class="min-w-0 flex-1" role="status">{{
                copied ? "Copié" : copyFailed ? "Copie impossible" : "Copier pour le tableau"
              }}</span>
              <component
                :is="copied ? Check : Copy"
                class="size-5 shrink-0 text-muted-foreground"
                aria-hidden="true"
              />
            </button>
            <button
              v-if="folder"
              type="button"
              :class="ROW"
              data-testid="forget-folder"
              @click="forget"
            >
              <span class="min-w-0 flex-1">Oublier le dossier {{ folder.name }}</span>
              <FolderX class="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
            </button>
          </div>
        </details>
      </div>

      <!-- Le détail, sous la carte : il ne déplace aucun bouton. -->
      <StatusCard v-if="refused.length > 0" kind="error" title="Pourquoi l'import est refusé">
        <ul class="list-disc pl-5">
          <li v-for="m in refused" :key="m">{{ m }}</li>
        </ul>
      </StatusCard>
      <StatusCard
        v-else-if="dropped > 0"
        kind="info"
        :title="`${dropped} ${dropped > 1 ? 'ajustements abandonnés' : 'ajustement abandonné'}`"
      >
        <p>La dose a changé dans les nouvelles données.</p>
      </StatusCard>
      <input
        ref="input"
        type="file"
        accept=".zip,application/zip"
        class="hidden"
        data-testid="file-input"
        @change="onPick"
      />
    </template>
  </section>
</template>
