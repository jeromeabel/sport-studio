import { createRouter, type Router, type RouterHistory } from "vue-router";
import HomeView from "@/views/HomeView.vue";
import DayView from "@/views/DayView.vue";
import CalendarView from "@/views/CalendarView.vue";
import EntryView from "@/views/EntryView.vue";
import OtherView from "@/views/OtherView.vue";
import ReperesView from "@/views/ReperesView.vue";
import SeancesView from "@/views/SeancesView.vue";
import SeanceView from "@/views/SeanceView.vue";
import ExerciceView from "@/views/ExerciceView.vue";
import PlayerView from "@/views/PlayerView.vue";
import SettingsView from "@/views/SettingsView.vue";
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
    // Une nouvelle page s'ouvre en haut ; un retour retrouve sa place ; la même page (mois du
    // calendrier, filtre) ne bouge pas.
    scrollBehavior: (to, from, saved) =>
      saved ?? (to.path === from.path ? false : { left: 0, top: 0 }),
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
        meta: { nav: true },
      },
      { path: "/jour/:date/entree/:id", name: "entry", component: EntryView },
      { path: "/calendrier", name: "calendar", component: CalendarView },
      { path: "/autre", name: "autre", component: OtherView },
      { path: "/exercices", name: "seances", component: SeancesView, meta: { nav: true } },
      { path: "/seances", redirect: { name: "seances" } },
      { path: "/exercice/:slug", name: "exercice", component: ExerciceView },
      { path: "/programme", name: "programme", component: ProgrammeView },
      { path: "/reperes", name: "reperes", component: ReperesView },
      { path: "/journal", redirect: { name: "calendar" } },
      { path: "/parametres", name: "settings", component: SettingsView, meta: { nav: true } },
      // Lots 14d et 15 : réglages, impression et données tiennent dans l'écran Paramètres.
      { path: "/parametres/reglages", redirect: { name: "settings" } },
      { path: "/parametres/impression", redirect: { name: "settings" } },
      // Le partage Android arrive ici avec `?shared=…` : la requête suit.
      {
        path: "/parametres/donnees",
        redirect: (to) => ({ name: "settings", query: to.query }),
      },
      { path: "/donnees", redirect: (to) => ({ name: "settings", query: to.query }) },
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
