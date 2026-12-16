import type { RouteLocationNormalized, RouteRecordRaw } from "vue-router";
import { currentProgrammeSlug, studioClock } from "./programme";
import { useStudioStore } from "./store";

const queryString = (route: RouteLocationNormalized, key: string): string | undefined => {
  const v = route.query[key];
  return typeof v === "string" && v !== "" ? v : undefined;
};

/**
 * Fiche d'un exercice ouverte depuis une étape : `from` mène le fil et « Revenir à la séance ».
 * `?depuis=<slug>` : séance en création par copie, le retour la retrouve (et son brouillon).
 */
const detourProps = (kind: "seance" | "proposition") => (route: RouteLocationNormalized) => {
  const slug = String(route.params.slug);
  const q = (k: string) => (typeof route.query[k] === "string" ? route.query[k] : undefined);
  return {
    slug: String(route.params.exo),
    from: {
      kind,
      slug,
      title: q("titre") ?? slug,
      phase: q("phase") ?? "",
      ...(q("depuis") ? { depuis: q("depuis") } : {}),
    },
  };
};

export const studioRoutes: RouteRecordRaw[] = [
  {
    path: "/studio",
    component: () => import("./StudioLayout.vue"),
    children: [
      { path: "", name: "studio", component: () => import("./views/StudioHome.vue") },
      {
        // Liste à gauche, fiche ouverte à droite (enfant). La liste reste montée d'une fiche à
        // l'autre (`layoutKey`) : recherche et filtres tiennent.
        path: "exercices",
        name: "studio-exercises",
        component: () => import("./views/ExerciseList.vue"),
        meta: { layoutKey: "exercices" },
        children: [
          {
            // `_` n'entre jamais dans un slug : ce chemin ne masque aucun exercice (pas même `nouveau`).
            path: "_nouveau",
            name: "studio-exercise-new",
            component: () => import("./views/ExerciseEditor.vue"),
            props: { slug: null },
          },
          {
            path: ":slug",
            name: "studio-exercise",
            component: () => import("./views/ExerciseEditor.vue"),
            props: (route) => ({ slug: String(route.params.slug) }),
          },
        ],
      },
      {
        // Anciens liens et favoris (« Catalogue » avant le lot 11g) : même suite sous `exercices`.
        path: "catalogue/:rest(.*)*",
        redirect: (to) => {
          const rest = to.params.rest;
          const tail = Array.isArray(rest) ? rest.join("/") : (rest ?? "");
          return {
            path: tail ? `/studio/exercices/${tail}` : "/studio/exercices",
            query: to.query,
            hash: to.hash,
          };
        },
      },
      {
        // Liste à gauche, détail (lecture) de `?s=<slug>` à droite ; la liste reste montée d'une
        // séance à l'autre (`layoutKey`) : la recherche tient.
        path: "seances",
        name: "studio-seances",
        component: () => import("./views/SeanceList.vue"),
        meta: { layoutKey: "seances" },
        props: (route) => ({ selected: queryString(route, "s") ?? null }),
      },
      {
        // `_` n'entre jamais dans un slug : ce chemin ne masque aucune note. `?depuis=<slug>` :
        // « Dupliquer », le formulaire part d'une copie de cette séance.
        path: "seances/_nouvelle",
        name: "studio-seance-new",
        component: () => import("./views/SeanceEditor.vue"),
        props: (route) => {
          const from = queryString(route, "depuis");
          return from ? { slug: null, from } : { slug: null };
        },
      },
      {
        path: "seances/:slug",
        name: "studio-seance",
        component: () => import("./views/SeanceEditor.vue"),
        props: (route) => ({ slug: String(route.params.slug) }),
      },
      {
        // Détour depuis une étape : le brouillon de la séance reste en mémoire (`draft.ts`).
        path: "seances/:slug/exercice/:exo",
        name: "studio-seance-exercise",
        component: () => import("./views/ExerciseEditor.vue"),
        props: detourProps("seance"),
      },
      {
        // « Programme » de la nav : le programme en cours, sinon la liste. L'état peut ne pas être
        // chargé (adresse tapée) : on le charge avant de décider.
        path: "programme",
        name: "studio-programme-current",
        component: () => import("./views/ProgrammeList.vue"),
        beforeEnter: async () => {
          const store = useStudioStore();
          if (!store.state) await store.load();
          const slug = store.state
            ? currentProgrammeSlug(store.state.studio.programmes, studioClock.today())
            : null;
          return slug
            ? { name: "studio-programme", params: { slug }, replace: true }
            : { name: "studio-programmes", replace: true };
        },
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
        path: "tests",
        name: "studio-tests",
        component: () => import("./views/RepereList.vue"),
      },
      {
        path: "tests/_nouveau",
        name: "studio-test-new",
        component: () => import("./views/RepereEditor.vue"),
        props: { slug: null },
      },
      {
        path: "tests/:slug",
        name: "studio-test",
        component: () => import("./views/RepereEditor.vue"),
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
      {
        // Relecture fine d'une proposition de séance : l'éditeur de séance, rien d'écrit à l'ouverture.
        path: "propositions/:slug/seance",
        name: "studio-proposition-seance",
        component: () => import("./views/SeanceEditor.vue"),
        props: (route) => ({ slug: null, proposition: String(route.params.slug) }),
      },
      {
        // Relecture d'une proposition de programme : l'éditeur de programme, rien d'écrit à l'ouverture.
        path: "propositions/:slug/programme",
        name: "studio-proposition-programme",
        component: () => import("./views/ProgrammeEditor.vue"),
        props: (route) => ({ slug: null, proposition: String(route.params.slug) }),
      },
      {
        path: "propositions/:slug/exercice/:exo",
        name: "studio-proposition-exercise",
        component: () => import("./views/ExerciseEditor.vue"),
        props: detourProps("proposition"),
      },
    ],
  },
];
