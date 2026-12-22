<script setup lang="ts">
import { computed, onMounted, provide, ref, toRaw, watch } from "vue";
import { useEventListener } from "@vueuse/core";
import { RouterLink, RouterView, useRoute } from "vue-router";
import { Button } from "@/components/ui/button";
import { appDeps } from "../stores/app";
import { phoneHref, type PhoneTarget } from "./phone";
import { openCount } from "./propositions";
import { useStudioStore } from "./store";
import { ddmmyyyy } from "./text";
import { useDraftGuard } from "./useDraftGuard";

const store = useStudioStore();
const route = useRoute();
store.reloadOnFocus();
useDraftGuard();
onMounted(() => {
  void store.load();
  void loadImportedAt();
});

const open = computed(() => openCount(store.state?.propositions ?? []));
const before = [
  { to: "/studio/exercices", label: "Exercices" },
  { to: "/studio/seances", label: "Séances" },
  { to: "/studio/programme", label: "Programme" },
];
const after = computed(() => [
  { to: "/studio/conseils", label: "Conseils" },
  { to: "/studio/tests", label: "Tests" },
  {
    to: "/studio/propositions",
    label: open.value > 0 ? `Propositions (${open.value})` : "Propositions",
  },
]);

// Cible du téléphone : chaque vue la pose (`inject("studioPhoneTarget")`).
const phoneTarget = ref<PhoneTarget>({ kind: "accueil" });
provide("studioPhoneTarget", phoneTarget);
// Remise à l'accueil avant que la nouvelle vue (remontée à chaque `fullPath`) pose la sienne.
watch(
  () => route.fullPath,
  () => (phoneTarget.value = { kind: "accueil" }),
  { flush: "sync" },
);

// Rubrique active d'après le chemin : les pages de détail et la redirection « Programme » comptent.
const sections: Record<string, string[]> = {
  "/studio/exercices": ["/studio/exercices"],
  "/studio/seances": ["/studio/seances"],
  "/studio/programme": ["/studio/programme", "/studio/programmes"],
  "/studio/conseils": ["/studio/conseils"],
  "/studio/tests": ["/studio/tests"],
  "/studio/propositions": ["/studio/propositions"],
};
const isActive = (to: string): boolean =>
  (sections[to] ?? [to]).some((p) => route.path === p || route.path.startsWith(`${p}/`));

// Pas de dossier surveillé : la PWA (même origine en dev) garde la date de son dernier import.
// Lecture seule de la base, sans `useAppStore().load()` qui règle aussi une séance en cours.
const importedAt = ref<string | null>(null);
async function loadImportedAt(): Promise<void> {
  try {
    importedAt.value = (await appDeps.db.bundle.get("current"))?.importedAt ?? null;
  } catch {
    importedAt.value = null;
  }
}
// Relue au retour sur la fenêtre (import fait dans l'appli) et à la demande (« Charger dans l'appli »).
provide("studioRefreshImportedAt", loadImportedAt);
useEventListener(window, "focus", () => void loadImportedAt());

// La PWA route par `#` (historique « hash »), sous la base de Vite.
const href = computed(() =>
  phoneHref(store.state ? toRaw(store.state).studio : null, phoneTarget.value),
);
const bundleLabel = computed(() =>
  importedAt.value
    ? `montre le bundle chargé le ${ddmmyyyy(importedAt.value)}`
    : "aucun bundle chargé",
);
// Une vue par note (clé = chemin complet) ; une liste + fiche (`meta.layoutKey`) reste montée et
// clé sa fiche elle-même.
const viewKey = computed(() =>
  typeof route.meta.layoutKey === "string" ? route.meta.layoutKey : route.fullPath,
);
const linkClass = "inline-flex min-h-9 items-center rounded-lg px-3 text-sm font-semibold";
</script>

<template>
  <div data-studio class="min-h-dvh bg-background">
    <header
      class="sticky top-0 z-20 flex h-14 items-center gap-4 border-b border-border bg-background px-6"
    >
      <RouterLink to="/studio" class="mr-2 text-lg font-bold">Sport Studio</RouterLink>
      <nav aria-label="Studio" class="flex items-center gap-0.5">
        <RouterLink
          v-for="l in before"
          :key="l.to"
          :to="l.to"
          class="text-muted-foreground hover:bg-surface-2"
          :aria-current="isActive(l.to) ? 'page' : undefined"
          :class="[linkClass, isActive(l.to) ? '!bg-select !text-select-foreground' : '']"
        >
          {{ l.label }}
        </RouterLink>
        <span aria-hidden="true" class="mx-1 h-6 w-px bg-border" />
        <RouterLink
          v-for="l in after"
          :key="l.to"
          :to="l.to"
          class="text-muted-foreground hover:bg-surface-2"
          :aria-current="isActive(l.to) ? 'page' : undefined"
          :class="[linkClass, isActive(l.to) ? '!bg-select !text-select-foreground' : '']"
        >
          {{ l.label }}
        </RouterLink>
      </nav>
      <div class="ml-auto flex flex-col items-end">
        <Button as-child variant="ghost">
          <a :href="href" target="_blank" rel="noopener" class="ouvrir"> Ouvrir dans l'appli </a>
        </Button>
        <span class="px-2 text-xs text-muted-foreground">{{ bundleLabel }}</span>
      </div>
    </header>
    <p v-if="store.error" role="alert" class="m-6 border border-border p-3">
      {{ store.error }}
    </p>
    <!-- Une vue par note : changer de note (ou créer puis ouvrir) remonte le formulaire ; la
         query aussi (`?suite=`, `?exercice=` pré-remplissent la création). -->
    <RouterView :key="viewKey" />
  </div>
</template>
