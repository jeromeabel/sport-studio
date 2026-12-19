<script setup lang="ts">
import { computed, ref } from "vue";
import { departMissing, departParts, departReperes, levels } from "../../domain/depart";
import { dayOf } from "../../domain/week";
import { releveChanges, type ReleveMode } from "../../domain/reperes";
import BackButton from "@/components/BackButton.vue";
import PrevButton from "@/components/PrevButton.vue";
import DepartDeclareStep from "@/components/DepartDeclareStep.vue";
import { Button } from "@/components/ui/button";
import ReplaceSessionDialog from "@/components/ReplaceSessionDialog.vue";
import { useJournalExport } from "../composables/useJournalExport";
import { useStartSession } from "../composables/useStartSession";
import { useAppStore } from "../stores/app";

/**
 * Bilan de départ (lot 18), partie 1 : ce que tu fais d'habitude, repère par repère, sans rien
 * essayer. On reprend au premier repère sans relevé ; la partie 2 (essais guidés) vient après.
 */
const store = useAppStore();
const starter = useStartSession();
const { exported, exportedTo, exportError, exportJournal } = useJournalExport();

const reperes = computed(() => store.bundle?.reperes ?? []);
/** Repères de la partie 1, relevés ou non : « Précédent » peut y revenir. */
const declare = computed(() => departParts(departReperes(reperes.value)).declare);
// Reprise au premier repère de la partie 1 sans relevé ; sinon après elle.
const firstMissing = declare.value.findIndex((r) =>
  departMissing(reperes.value, store.journal).includes(r),
);
const index = ref(firstMissing === -1 ? declare.value.length : firstMissing);

const current = computed(() => declare.value[index.value]);
const essai = computed(() => departParts(departMissing(reperes.value, store.journal)).essai);
const state = computed<"declare" | "essai" | "fini">(() =>
  current.value ? "declare" : essai.value.length ? "essai" : "fini",
);
/** Réponse déjà donnée, quel que soit le jour (reprise d'un bilan commencé hier compris). */
const given = computed(() =>
  current.value ? levels([current.value], store.journal)[0]?.releve : undefined,
);
const passed = computed(
  () =>
    levels(departReperes(reperes.value), store.journal).filter((l) => l.releve.mode === "passe")
      .length,
);

async function answer(value: number, amount: number | undefined, mode: ReleveMode): Promise<void> {
  const repere = current.value;
  if (!repere) return;
  // Même id qu'un relevé du jour : refaire remplace, le mode et la quantité sont à repasser.
  await store.saveEntries(
    releveChanges({
      repere,
      date: store.today,
      value,
      ...(amount !== undefined && { amount }),
      mode,
      now: new Date().toISOString(),
    }),
  );
  index.value += 1;
}
const previous = () => (index.value = Math.max(0, index.value - 1));

/**
 * La partie 2 : échauffement de la séance `depart` puis les tests qui manquent. Séance encore
 * ouverte → reprise ; autre séance en cours → confirmation (comme « Commencer » ailleurs).
 */
const hasSeance = computed(() => !!store.bundle?.seances.some((s) => s.depart));
const startEssai = async (): Promise<void> => {
  const seance = store.bundle?.seances.find((s) => s.depart);
  if (!seance) return;
  await starter.request(seance.slug, dayOf(store.today), { depart: true });
};
</script>

<template>
  <div class="mx-auto flex h-dvh max-w-xl flex-col" data-testid="depart">
    <header class="flex shrink-0 items-center gap-3 px-4 pt-3">
      <BackButton :fallback="{ name: 'suivi' }" />
      <p class="text-base text-muted-foreground tabular-nums" data-testid="depart-count">
        Bilan de départ<template v-if="state === 'declare'">
          · {{ index + 1 }} / {{ declare.length }}</template
        >
      </p>
    </header>

    <DepartDeclareStep
      v-if="state === 'declare' && current"
      :key="current.slug"
      :repere="current"
      :value="given?.value ?? null"
      :amount="given?.amount ?? null"
      :can-go-back="index > 0"
      @answer="answer"
      @previous="previous"
    />

    <template v-else-if="state === 'essai'">
      <main class="flex flex-1 flex-col gap-3 px-4 pt-6" data-testid="essai">
        <h1 class="text-2xl font-bold text-balance">Maintenant, quelques essais</h1>
        <p class="text-lg">
          Un échauffement de 6 minutes, puis chaque test sur place. « Passer » à la moindre gêne.
        </p>
      </main>
      <footer class="flex flex-col gap-2 px-4 pt-3 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
        <p v-if="!hasSeance" class="text-base text-muted-foreground" data-testid="essai-absent">
          Le bilan guidé n'est pas encore sur ce téléphone, réimporte le bundle.
        </p>
        <Button
          v-else
          size="primary-action"
          class="min-h-14"
          data-testid="primary"
          @click="startEssai"
        >
          Commencer
        </Button>
        <PrevButton
          v-if="declare.length"
          class="self-start"
          label="Précédent : revenir au repère d'avant"
          @click="index = declare.length - 1"
        />
      </footer>
    </template>

    <template v-else>
      <main class="flex flex-1 flex-col gap-3 px-4 pt-6" data-testid="fini">
        <h1 class="text-2xl font-bold text-balance">Bilan de départ noté</h1>
        <p v-if="passed" class="text-lg" data-testid="passed">
          {{ passed }} {{ passed > 1 ? "tests passés" : "test passé" }}, à revoir avec le coach
        </p>
      </main>
      <footer class="flex flex-col gap-2 px-4 pt-3 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
        <p v-if="exported !== null" role="status" data-testid="exported">
          Journal exporté{{ exportedTo ? ` ${exportedTo}` : "" }}.
        </p>
        <p v-if="exportError" role="alert">{{ exportError }}</p>
        <Button size="primary-action" class="min-h-14" data-testid="export" @click="exportJournal">
          Exporter pour le coach
        </Button>
      </footer>
    </template>

    <ReplaceSessionDialog
      :title="starter.pending.value?.title ?? null"
      @confirm="starter.confirm"
      @cancel="starter.cancel"
    />
  </div>
</template>
