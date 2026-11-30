import { createRouter, type Router, type RouterHistory } from "vue-router";
import HomeView from "@/views/HomeView.vue";
import DayView from "@/views/DayView.vue";
import OtherView from "@/views/OtherView.vue";
import SeancesView from "@/views/SeancesView.vue";
import SeanceView from "@/views/SeanceView.vue";
import PlayerView from "@/views/PlayerView.vue";
import JournalView from "@/views/JournalView.vue";
import DataView from "@/views/DataView.vue";
import ProgrammeView from "@/views/ProgrammeView.vue";
import PrintSeances from "./print/PrintSeances.vue";
import PrintMonth from "./print/PrintMonth.vue";
import { useAppStore } from "./stores/app";

/** `AAAA-MM-JJ` d'un vrai jour du calendrier. */
function isDate(s: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

/** Routes du studio ajoutées (dev seulement) ; à attendre avant la première navigation. */
export let studioReady: Promise<void> = Promise.resolve();

export function makeRouter(history: RouterHistory): Router {
  const router = createRouter({
    history,
    routes: [
      { path: "/", name: "home", component: HomeView },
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
      { path: "/autre", name: "autre", component: OtherView },
      { path: "/seances", name: "seances", component: SeancesView },
      { path: "/programme", name: "programme", component: ProgrammeView },
      { path: "/journal", name: "journal", component: JournalView },
      { path: "/donnees", name: "data", component: DataView },
      {
        path: "/imprimer/seances",
        name: "print-seances",
        component: PrintSeances,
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
