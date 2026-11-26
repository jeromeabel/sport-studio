import { createRouter, type Router, type RouterHistory } from "vue-router";
import HomeView from "@/views/HomeView.vue";
import SeanceView from "@/views/SeanceView.vue";
import PlayerView from "@/views/PlayerView.vue";
import JournalView from "@/views/JournalView.vue";
import DataView from "@/views/DataView.vue";

export function makeRouter(history: RouterHistory): Router {
  return createRouter({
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
}
