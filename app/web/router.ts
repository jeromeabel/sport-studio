import { createRouter, type Router, type RouterHistory } from "vue-router";
import HomeView from "@/views/HomeView.vue";
import DayView from "@/views/DayView.vue";
import CalendarView from "@/views/CalendarView.vue";
import EntryView from "@/views/EntryView.vue";
import OtherView from "@/views/OtherView.vue";
import SeancesView from "@/views/SeancesView.vue";
import SeanceView from "@/views/SeanceView.vue";
import ExerciceView from "@/views/ExerciceView.vue";
import PlayerView from "@/views/PlayerView.vue";
import SettingsView from "@/views/SettingsView.vue";
import SettingsDataView from "@/views/SettingsDataView.vue";
import SettingsPrefsView from "@/views/SettingsPrefsView.vue";
import SettingsPrintView from "@/views/SettingsPrintView.vue";
import ProgrammeView from "@/views/ProgrammeView.vue";
import PrintSeances from "./print/PrintSeances.vue";
import PrintDay from "./print/PrintDay.vue";
import PrintMonth from "./print/PrintMonth.vue";
import { useAppStore } from "./stores/app";
import { isDate } from "../domain/week";

/** Routes du studio ajoutées (dev seulement) ; à attendre avant la première navigation. */
export let studioReady: Promise<void> = Promise.resolve();

export function makeRouter(history: RouterHistory): Router {
  const router = createRouter({
    history,
    routes: [
      // `meta.nav` : page de premier niveau, avec la navigation du bas.
      { path: "/", name: "home", component: HomeView, meta: { nav: true } },
      { path: "/seance/:slug", name: "seance", component: SeanceView },
      {
        path: "/seance/:slug/go",
        name: "player",
        component: PlayerView,
        meta: { immersive: true },
      },
      {
        path: "/jour/:date",
        name: "day",
        component: DayView,
      },
      { path: "/jour/:date/entree/:id", name: "entry", component: EntryView },
      { path: "/calendrier", name: "calendar", component: CalendarView },
      { path: "/autre", name: "autre", component: OtherView },
      { path: "/exercices", name: "seances", component: SeancesView, meta: { nav: true } },
      { path: "/seances", redirect: { name: "seances" } },
      { path: "/exercice/:slug", name: "exercice", component: ExerciceView },
      { path: "/programme", name: "programme", component: ProgrammeView },
      { path: "/journal", redirect: { name: "calendar" } },
      { path: "/parametres", name: "settings", component: SettingsView, meta: { nav: true } },
      { path: "/parametres/donnees", name: "data", component: SettingsDataView },
      { path: "/parametres/reglages", name: "settings-prefs", component: SettingsPrefsView },
      { path: "/parametres/impression", name: "settings-print", component: SettingsPrintView },
      // Le partage Android arrive ici avec `?shared=…` : la requête suit.
      { path: "/donnees", redirect: (to) => ({ name: "data", query: to.query }) },
      {
        path: "/imprimer/seances",
        name: "print-seances",
        component: PrintSeances,
        meta: { immersive: true },
      },
      {
        path: "/imprimer/jour/:jour?",
        name: "print-day",
        component: PrintDay,
        meta: { immersive: true },
      },
      {
        path: "/imprimer/mois/:mois?",
        name: "print-month",
        component: PrintMonth,
        meta: { immersive: true },
      },
    ],
  });
  // `import.meta.env.DEV` est remplacé par `false` au build : le studio n'entre pas dans dist/.
  if (import.meta.env.DEV) {
    studioReady = import("./studio/routes").then((m) => {
      for (const route of m.studioRoutes) router.addRoute(route);
    });
  }
  // Garde sur chaque navigation (aussi quand seul `:date` change) : date invalide ou aujourd'hui
  // (qui vit à l'accueil) → accueil.
  router.beforeEach((to) => {
    if (to.name !== "day") return true;
    const date = String(to.params.date);
    return isDate(date) && date !== useAppStore().today ? true : { name: "home" };
  });
  return router;
}
