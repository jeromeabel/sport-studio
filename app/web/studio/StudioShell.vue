<script setup lang="ts">
import { computed, onMounted, onUnmounted, provide, ref, toRaw, watch } from "vue";
import { useEventListener } from "@vueuse/core";
import { RouterLink, RouterView, useRoute } from "vue-router";
import { Ellipsis } from "@lucide/vue";
import {
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuPortal,
  DropdownMenuRoot,
  DropdownMenuTrigger,
} from "reka-ui";
import { appDeps } from "../stores/app";
import HistoryButtons from "./components/HistoryButtons.vue";
import ConsigneDialog from "./components/ConsigneDialog.vue";
import NewSeance from "./components/NewSeance.vue";
import NewProgramme from "./components/programme/NewProgramme.vue";
import RightColumn from "./components/RightColumn.vue";
import SendButton from "./components/SendButton.vue";
import StudioColumns from "./components/StudioColumns.vue";
import { useDesk } from "./desk";
import { useExerciseDrafts } from "./exercise-drafts";
import { useIdeas } from "./idea-actions";
import { ideaKey } from "./ideas";
import { loadInApp } from "./load-in-app";
import { useProgrammeDrafts } from "./programme-drafts";
import { phoneHref, type PhoneTarget } from "./phone";
import { useSeanceDrafts } from "./seance-drafts";
import { useStudioStore } from "./store";
import { ddmmyyyy } from "./text";
import { useDraftGuard } from "./useDraftGuard";

/** Coquille du studio : en-tête, trois colonnes, message du bas. Seules les colonnes défilent. */
const store = useStudioStore();
const drafts = useSeanceDrafts();
const desk = useDesk();
const programmes = useProgrammeDrafts();
const exercises = useExerciseDrafts();
const ideas = useIdeas();
const route = useRoute();
store.reloadOnFocus();
useDraftGuard();
/** Repère du texte agrandi sur un grand écran (`style.css`) : le studio seulement. */
onMounted(() => document.documentElement.classList.add("studio"));
onUnmounted(() => document.documentElement.classList.remove("studio"));
onMounted(() => {
  if (!store.state) void store.load();
  void loadImportedAt();
});

/** Dans l'ordre du travail : qui je suis, ce que je vise, mon plan, mes séances. Les idées du coach et mes consignes sont dans « … ». */
const links = [
  { to: "/studio/profil", label: "Profil" },
  { to: "/studio/objectifs", label: "Objectifs" },
  { to: "/studio/plan", label: "Plan" },
  { to: "/studio/calendrier", label: "Calendrier" },
  { to: "/studio/seances", label: "Séances" },
  { to: "/studio/exercices", label: "Exercices" },
];
const under = (to: string) => route.path === to || route.path.startsWith(`${to}/`);
const inProfil = computed(() => under("/studio/profil"));
const inObjectifs = computed(() => ["/studio/objectifs", "/studio/tests"].some(under));
const inConsignes = computed(() => under("/studio/conseils"));
const inPlan = computed(() => under("/studio/plan"));
const inProgramme = computed(() => ["/studio/programme", "/studio/programmes"].some(under));
const inCalendrier = computed(() => under("/studio/calendrier"));
const inIdees = computed(() => under("/studio/propositions"));
/** La liste et la fiche prennent toute la page ; les réglages d'un exercice gardent les colonnes. */
const inExercices = computed(() => under("/studio/exercices"));
/** Une seule rubrique à la fois ; les anciennes pages des programmes comptent pour « Plan ». */
const active = computed(() =>
  inObjectifs.value
    ? "/studio/objectifs"
    : inProfil.value
      ? "/studio/profil"
      : inPlan.value || inProgramme.value
        ? "/studio/plan"
        : under("/studio/calendrier")
          ? "/studio/calendrier"
          : under("/studio/seances")
            ? "/studio/seances"
            : inExercices.value
              ? "/studio/exercices"
              : null,
);
const isActive = (to: string) => active.value === to;
/** Liste de gauche, premier onglet de droite. */
const labels = computed(() =>
  inObjectifs.value || inConsignes.value
    ? {
        left: inConsignes.value ? "Consignes" : "Objectifs",
        work: route.meta.aside ? "Aperçu" : "À savoir",
      }
    : inProgramme.value
      ? { left: "Programmes", work: "Ajouter" }
      : inIdees.value
        ? { left: "Idées", work: "Idée" }
        : { left: "Séances", work: inExercices.value ? "Exercices" : "Ajouter" },
);

/** Une séance ouverte : sa page, ou l'ancien écran de ses réglages. */
const inSeance = computed(
  () => route.name === "studio-seance" || route.name === "studio-seance-settings",
);
const phoneTarget = ref<PhoneTarget>({ kind: "accueil" });
provide("studioPhoneTarget", phoneTarget);
provide("studioInDesk", true);
// Un test ou une consigne pose son aperçu dans la colonne de droite.
provide(
  "studioAside",
  computed(() => route.meta.aside === true),
);
watch(
  () => route.fullPath,
  () => (phoneTarget.value = { kind: "accueil" }),
  { flush: "sync" },
);
const target = computed<PhoneTarget>(() =>
  inSeance.value && desk.entry?.base
    ? { kind: "seance", slug: desk.entry.slug }
    : phoneTarget.value,
);
const href = computed(() =>
  phoneHref(store.state ? toRaw(store.state).studio : null, target.value),
);
const importedAt = ref<string | null>(null);
async function loadImportedAt(): Promise<void> {
  try {
    importedAt.value = (await appDeps.db.bundle.get("current"))?.importedAt ?? null;
  } catch {
    importedAt.value = null;
  }
}
useEventListener(window, "focus", () => void loadImportedAt());
const loading = ref(false);
/** « Charger dans l'appli » : l'aperçu de cet ordinateur, sans passer par le téléphone. */
async function loadHere(): Promise<void> {
  if (loading.value) return;
  loading.value = true;
  store.error = null;
  drafts.notify("Chargement dans l'appli…");
  const res = await loadInApp();
  loading.value = false;
  if (res.ok) drafts.notify(res.text);
  else {
    drafts.toast = null;
    store.error = `Rien n'a été chargé : ${res.lines.join(" ; ")}`;
  }
  await loadImportedAt();
}
const bundleLabel = computed(() =>
  importedAt.value
    ? `Montre le bundle chargé le ${ddmmyyyy(importedAt.value)}`
    : "Aucun bundle chargé",
);

// Le centre des séances reste monté d'une séance à l'autre ; une fiche d'exercice se remonte.
const centreKey = computed(() =>
  // Le filtre de la liste et le jour choisi vivent dans l'adresse : ils ne remontent pas la page.
  route.name === "studio-exercises" ||
  route.name === "studio-exercise" ||
  route.name === "studio-calendar"
    ? route.path
    : route.name === "studio-objectifs"
      ? "objectifs"
      : route.name === "studio-seance-exercise" ||
          route.name === "studio-proposition-exercise" ||
          inProfil.value ||
          inObjectifs.value ||
          inConsignes.value ||
          inExercices.value
        ? route.fullPath
        : inPlan.value
          ? "plan"
          : inProgramme.value
            ? "programme"
            : inIdees.value
              ? `idees:${String(route.params.slug ?? "")}`
              : route.name === "studio-seance-settings"
                ? "seance"
                : String(route.name),
);

// « Annuler » parle de l'écran qu'on quitte : il ne suit pas sur le suivant.
watch(centreKey, () => {
  if (drafts.toast?.undo) drafts.toast = null;
});

/** Brouillon de l'idée au centre, pour Ctrl+S et Ctrl+Z. */
const ideaNotes = (slug: string) => {
  const kind = ideas.kindOf(slug);
  return kind === "seance"
    ? ([drafts, ideaKey(slug)] as const)
    : kind === "programme"
      ? ([programmes, ideaKey(slug)] as const)
      : ([] as const);
};
/** Ce qui est ouvert et peut revenir en arrière. */
const opened = computed(() =>
  inSeance.value
    ? ([drafts, desk.slug] as const)
    : route.name === "studio-programme" || route.name === "studio-plan"
      ? ([programmes, programmes.slug] as const)
      : route.name === "studio-proposition"
        ? ideaNotes(String(route.params.slug))
        : route.name === "studio-exercise"
          ? ([exercises, String(route.params.slug)] as const)
          : ([] as const),
);
const inText = (t: EventTarget | null): boolean =>
  t instanceof HTMLElement &&
  (t.isContentEditable || !!t.closest("textarea, select, input:not([type=checkbox])"));
useEventListener(window, "keydown", (e: KeyboardEvent) => {
  if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
  const key = e.key.toLowerCase();
  if (e.shiftKey && key !== "z") return;
  if (route.name === "studio-objectifs-edit" && key === "s") {
    // Le bouton de l'écran décide : il sait ce qui manque.
    e.preventDefault();
    document.querySelector<HTMLElement>("[data-column=centre] [data-testid=save]")?.click();
    return;
  }
  const [notes, slug] = opened.value;
  if (!notes || !slug) return;
  if (key === "s") e.preventDefault();
  if (document.querySelector("[data-slot=dialog-content]")) return;
  if (key === "s") {
    void notes.save(slug);
  } else if (key === "z" && !inText(e.target)) {
    if (e.shiftKey ? notes.redo(slug) : notes.undo(slug)) e.preventDefault();
  }
});
</script>

<template>
  <div data-studio class="relative flex h-dvh flex-col overflow-clip bg-background">
    <header class="flex h-14 shrink-0 items-center gap-4 border-b border-border px-5">
      <RouterLink
        to="/studio"
        class="mr-2 inline-flex min-h-9 items-center text-lg font-bold whitespace-nowrap"
        >Sport Studio</RouterLink
      >
      <nav aria-label="Studio" class="flex gap-6 self-stretch">
        <RouterLink
          v-for="l in links"
          :key="l.to"
          :to="l.to"
          class="inline-flex items-center border-y-3 border-transparent font-semibold"
          :aria-current="isActive(l.to) ? 'page' : undefined"
          :class="
            isActive(l.to)
              ? 'border-b-primary text-foreground'
              : 'text-muted-foreground hover:text-foreground'
          "
          >{{ l.label }}</RouterLink
        >
      </nav>
      <div class="ml-auto flex items-center gap-2">
        <!-- Annuler et refaire ce qui est ouvert ; Profil y pose les siens, avec son état. -->
        <div id="studio-tools" class="mr-2">
          <HistoryButtons
            v-if="opened[0] && opened[1]"
            :can-undo="opened[0].canUndo(opened[1])"
            :can-redo="opened[0].canRedo(opened[1])"
            @undo="opened[0].undo(opened[1])"
            @redo="opened[0].redo(opened[1])"
          />
        </div>
        <SendButton />
        <DropdownMenuRoot :modal="false">
          <DropdownMenuTrigger
            aria-label="Autres actions du studio"
            class="hover-tint grid size-10 place-items-center rounded-lg"
          >
            <Ellipsis class="size-5" aria-hidden="true" />
          </DropdownMenuTrigger>
          <DropdownMenuPortal>
            <DropdownMenuContent
              align="end"
              :side-offset="6"
              class="z-50 min-w-56 rounded-2xl bg-surface-2 p-1 shadow-lg"
            >
              <DropdownMenuItem
                class="hover-tint flex min-h-11 cursor-pointer items-center rounded-xl px-4 font-semibold"
                data-testid="menu-new-seance"
                @select="desk.creating = { from: null }"
                >Nouvelle séance</DropdownMenuItem
              >
              <DropdownMenuItem as-child>
                <RouterLink
                  to="/studio/propositions"
                  class="hover-tint flex min-h-11 items-center rounded-xl px-4 font-semibold"
                  data-testid="ideas-link"
                  >Idées du coach<span
                    v-if="ideas.open.length"
                    class="ml-1.5 text-muted-foreground tabular-nums"
                    >· {{ ideas.open.length }}</span
                  ></RouterLink
                >
              </DropdownMenuItem>
              <DropdownMenuItem as-child>
                <RouterLink
                  to="/studio/parcours"
                  class="hover-tint flex min-h-11 items-center rounded-xl px-4 font-semibold"
                  data-testid="parcours-link"
                  >Parcours de footing</RouterLink
                >
              </DropdownMenuItem>
              <DropdownMenuItem as-child>
                <RouterLink
                  to="/studio/conseils"
                  class="hover-tint flex min-h-11 items-center rounded-xl px-4 font-semibold"
                  data-testid="consignes-link"
                  >Mes consignes</RouterLink
                >
              </DropdownMenuItem>
              <DropdownMenuItem as-child>
                <a
                  :href="href"
                  target="_blank"
                  rel="noopener"
                  class="ouvrir hover-tint flex min-h-11 flex-col justify-center rounded-xl px-4 py-1.5"
                >
                  <span class="font-semibold">Ouvrir dans l'appli</span>
                  <span class="text-sm text-muted-foreground">{{ bundleLabel }}</span>
                </a>
              </DropdownMenuItem>
              <DropdownMenuItem
                class="hover-tint flex min-h-11 cursor-pointer items-center rounded-xl px-4 font-semibold"
                data-testid="load-here"
                @select="loadHere"
                >Charger dans l'appli de cet ordinateur</DropdownMenuItem
              >
            </DropdownMenuContent>
          </DropdownMenuPortal>
        </DropdownMenuRoot>
      </div>
    </header>
    <main v-if="route.meta.wide" class="min-h-0 flex-1 overflow-x-hidden overflow-y-auto">
      <RouterView :key="centreKey" />
    </main>
    <StudioColumns v-else :left-label="labels.left" right-label="Aide">
      <template #left><RouterView name="left" /></template>
      <template #centre><RouterView :key="centreKey" /></template>
      <template #right>
        <RightColumn :work="labels.work"><RouterView name="right" /></RightColumn>
      </template>
    </StudioColumns>
    <NewSeance v-if="store.state" />
    <NewProgramme v-if="store.state" />
    <ConsigneDialog v-if="store.state" />
    <!-- Les idées ont une barre de boutons en bas : le message se pose au-dessus. -->
    <div
      class="pointer-events-none fixed inset-x-0 z-40 flex flex-col gap-2"
      :class="[
        inIdees ? 'bottom-28' : 'bottom-5',
        // Au calendrier, les jours sont à droite : le message reste sous le mois.
        inCalendrier ? 'under-month items-start' : 'items-center',
      ]"
    >
      <p
        v-if="store.error"
        role="alert"
        class="pointer-events-auto max-w-xl rounded-2xl border border-destructive bg-background px-4 py-2"
      >
        {{ store.error }}
      </p>
      <div role="status" data-testid="toast">
        <p
          v-if="drafts.toast"
          class="pointer-events-auto flex min-h-11 items-center gap-3 rounded-full bg-foreground py-1 pr-2 pl-5 text-background shadow-lg"
          :class="!drafts.toast.undo && 'pr-5'"
        >
          {{ drafts.toast.text }}
          <button
            v-if="drafts.toast.undo"
            type="button"
            class="min-h-9 rounded-full px-3 font-semibold underline underline-offset-4"
            data-testid="toast-undo"
            @click="drafts.undoToast()"
          >
            Annuler
          </button>
        </p>
      </div>
    </div>
  </div>
</template>

<style scoped>
/* Même marge et même largeur que la colonne du mois (`CalendarPage`). */
.under-month {
  padding-inline: max(2.5rem, calc((100vw - 112.5rem) / 2 + 2.5rem));
}
.under-month > * {
  max-width: 36rem;
}
</style>
