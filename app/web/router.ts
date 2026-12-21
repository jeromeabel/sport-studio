import { createRouter, type Router, type RouterHistory } from "vue-router";
import HomeView from "@/views/HomeView.vue";
import DayView from "@/views/DayView.vue";
import SuiviView from "@/views/SuiviView.vue";
import EntryView from "@/views/EntryView.vue";
import OtherView from "@/views/OtherView.vue";
import NotesView from "@/views/NotesView.vue";
import TestView from "@/views/TestView.vue";
import DepartView from "@/views/DepartView.vue";
import SeancesView from "@/views/SeancesView.vue";
import SeanceView from "@/views/SeanceView.vue";
import ExerciceView from "@/views/ExerciceView.vue";
import PlayerView from "@/views/PlayerView.vue";
import SettingsView from "@/views/SettingsView.vue";
import CalendarView from "@/views/CalendarView.vue";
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
    // de Suivi, filtre) ne bouge pas.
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
      {
        path: "/suivi",
        name: "suivi",
        component: SuiviView,
        meta: { nav: true },
        // Le mois vit au Calendrier (lot 21) : un ancien lien `?mois=` y mène.
        beforeEnter: (to) =>
          typeof to.query.mois === "string"
            ? { name: "calendrier", query: { mois: to.query.mois } }
            : true,
      },
      { path: "/suivi/depart", name: "depart", component: DepartView },
      // Lot 21 : tous les tests vivent dans Progrès ; la fiche d'un test reste.
      { path: "/suivi/tests", redirect: { name: "suivi" } },
      { path: "/suivi/tests/:slug", name: "test", component: TestView },
      { path: "/suivi/notes", name: "notes", component: NotesView },
      // Lot 21 : le Calendrier (mois, programme, feuille d'un jour) redevient une page.
      { path: "/calendrier", name: "calendrier", component: CalendarView },
      { path: "/autre", name: "autre", component: OtherView },
      { path: "/exercices", name: "seances", component: SeancesView, meta: { nav: true } },
      { path: "/seances", redirect: { name: "seances" } },
      { path: "/exercice/:slug", name: "exercice", component: ExerciceView },
      { path: "/programme", redirect: { name: "calendrier" } },
      { path: "/reperes", redirect: { name: "suivi" } },
      { path: "/journal", redirect: { name: "suivi" } },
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
