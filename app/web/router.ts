import { createRouter, type Router, type RouterHistory } from "vue-router";
import HomeView from "@/views/HomeView.vue";
import SeanceView from "@/views/SeanceView.vue";
import PlayerView from "@/views/PlayerView.vue";
import JournalView from "@/views/JournalView.vue";
import DataView from "@/views/DataView.vue";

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
      { path: "/journal", name: "journal", component: JournalView },
      { path: "/donnees", name: "data", component: DataView },
    ],
  });
  // `import.meta.env.DEV` est remplacé par `false` au build : le studio n'entre pas dans dist/.
  if (import.meta.env.DEV) {
    studioReady = import("./studio/routes").then((m) => {
      for (const route of m.studioRoutes) router.addRoute(route);
    });
  }
  return router;
}
