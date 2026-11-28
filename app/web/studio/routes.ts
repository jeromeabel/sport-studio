import type { RouteRecordRaw } from "vue-router";

export const studioRoutes: RouteRecordRaw[] = [
  {
    path: "/studio",
    component: () => import("./StudioLayout.vue"),
    children: [
      { path: "", name: "studio", component: () => import("./views/StudioHome.vue") },
      {
        path: "catalogue",
        name: "studio-catalogue",
        component: () => import("./views/CatalogueList.vue"),
      },
      {
        // `_` n'entre jamais dans un slug : ce chemin ne masque aucun exercice (pas même `nouveau`).
        path: "catalogue/_nouveau",
        name: "studio-exercise-new",
        component: () => import("./views/ExerciseEditor.vue"),
        props: { slug: null },
      },
      {
        path: "catalogue/:slug",
        name: "studio-exercise",
        component: () => import("./views/ExerciseEditor.vue"),
        props: (route) => ({ slug: String(route.params.slug) }),
      },
      {
        path: "seances",
        name: "studio-seances",
        component: () => import("./views/SeanceList.vue"),
      },
      {
        // `_` n'entre jamais dans un slug : ce chemin ne masque aucune note.
        path: "seances/_nouvelle",
        name: "studio-seance-new",
        component: () => import("./views/SeanceEditor.vue"),
        props: { slug: null },
      },
      {
        path: "seances/:slug",
        name: "studio-seance",
        component: () => import("./views/SeanceEditor.vue"),
        props: (route) => ({ slug: String(route.params.slug) }),
      },
      {
        path: "programmes",
        name: "studio-programmes",
        component: () => import("./views/ProgrammeList.vue"),
      },
      {
        // Création, de rien ou à la suite d'un programme (`?suite=<slug>`).
        path: "programmes/_nouveau",
        name: "studio-programme-new",
        component: () => import("./views/ProgrammeEditor.vue"),
        props: { slug: null },
      },
      {
        path: "programmes/:slug",
        name: "studio-programme",
        component: () => import("./views/ProgrammeEditor.vue"),
        props: (route) => ({ slug: String(route.params.slug) }),
      },
      {
        path: "conseils",
        name: "studio-conseils",
        component: () => import("./views/ConseilList.vue"),
      },
      {
        // Création ; `?exercice=` / `?seance=` pré-remplit l'ancre.
        path: "conseils/_nouveau",
        name: "studio-conseil-new",
        component: () => import("./views/ConseilEditor.vue"),
        props: { slug: null },
      },
      {
        path: "conseils/:slug",
        name: "studio-conseil",
        component: () => import("./views/ConseilEditor.vue"),
        props: (route) => ({ slug: String(route.params.slug) }),
      },
      {
        path: "propositions",
        name: "studio-propositions",
        component: () => import("./views/PropositionList.vue"),
      },
      {
        path: "propositions/:slug",
        name: "studio-proposition",
        component: () => import("./views/PropositionDetail.vue"),
        props: (route) => ({ slug: String(route.params.slug) }),
      },
    ],
  },
];
