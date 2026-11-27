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
        path: "catalogue/nouveau",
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
        component: () => import("./views/StudioPlaceholder.vue"),
      },
      {
        path: "seances/:slug",
        name: "studio-seance",
        component: () => import("./views/StudioPlaceholder.vue"),
      },
      {
        path: "programmes",
        name: "studio-programmes",
        component: () => import("./views/StudioPlaceholder.vue"),
      },
      {
        path: "programmes/:slug",
        name: "studio-programme",
        component: () => import("./views/StudioPlaceholder.vue"),
      },
    ],
  },
];
