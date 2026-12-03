<script setup lang="ts">
import { computed, onMounted, provide, ref, toRaw } from "vue";
import { RouterLink, RouterView } from "vue-router";
import { Button } from "@/components/ui/button";
import { appDeps } from "../stores/app";
import { phoneRoute, type PhoneTarget } from "./phone";
import { openCount } from "./propositions";
import { useStudioStore } from "./store";
import { ddmmyyyy } from "./text";

const store = useStudioStore();
store.reloadOnFocus();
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
  {
    to: "/studio/propositions",
    label: open.value > 0 ? `Propositions (${open.value})` : "Propositions",
  },
]);

// Cible du téléphone : chaque vue la pose (`inject("studioPhoneTarget")`).
const phoneTarget = ref<PhoneTarget>({ kind: "accueil" });
provide("studioPhoneTarget", phoneTarget);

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

// La PWA route par `#` (historique « hash »), sous la base de Vite.
const phoneHref = computed(() => {
  const studio = store.state ? toRaw(store.state).studio : null;
  const path = studio ? phoneRoute(studio, phoneTarget.value) : "/";
  return `${import.meta.env.BASE_URL}#${path}`;
});
const bundleLabel = computed(() =>
  importedAt.value
    ? `montre le bundle chargé le ${ddmmyyyy(importedAt.value)}`
    : "aucun bundle chargé",
);
const linkClass = "inline-flex min-h-9 items-center rounded-lg px-3 text-sm font-semibold";
</script>

<template>
  <div class="min-h-dvh bg-background">
    <header
      class="sticky top-0 z-20 flex h-14 items-center gap-4 border-b border-border bg-background px-6"
    >
      <RouterLink to="/studio" class="mr-2 text-lg font-bold">Sport Studio</RouterLink>
      <nav aria-label="Studio" class="flex items-center gap-0.5">
        <RouterLink
          v-for="l in before"
          :key="l.to"
          :to="l.to"
          :class="linkClass"
          class="text-muted-foreground hover:bg-surface-2"
          active-class="!bg-select !text-select-foreground"
        >
          {{ l.label }}
        </RouterLink>
        <span aria-hidden="true" class="mx-1 h-6 w-px bg-border" />
        <RouterLink
          v-for="l in after"
          :key="l.to"
          :to="l.to"
          :class="linkClass"
          class="text-muted-foreground hover:bg-surface-2"
          active-class="!bg-select !text-select-foreground"
        >
          {{ l.label }}
        </RouterLink>
      </nav>
      <div class="ml-auto flex flex-col items-end">
        <Button as-child variant="ghost">
          <a :href="phoneHref" target="_blank" rel="noopener" class="ouvrir">
            Ouvrir dans l'appli
          </a>
        </Button>
        <span class="px-2 text-xs text-muted-foreground">{{ bundleLabel }}</span>
      </div>
    </header>
    <p v-if="store.error" role="alert" class="m-6 border border-border p-3">
      {{ store.error }}
    </p>
    <!-- Une vue par note : changer de note (ou créer puis ouvrir) remonte le formulaire ; la
         query aussi (`?suite=`, `?exercice=` pré-remplissent la création). -->
    <RouterView :key="$route.fullPath" />
  </div>
</template>
