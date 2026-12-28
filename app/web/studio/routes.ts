import { toRaw } from "vue";
import type { RouteLocationNormalized, RouteRecordRaw } from "vue-router";
import { useDesk } from "./desk";
import { useIdeas } from "./idea-actions";
import { groupIdeas } from "./ideas";
import { openingSeance } from "./nav";
import { currentProgrammeSlug, studioClock } from "./programme";
import { useProgrammeDrafts } from "./programme-drafts";
import { useStudioStore } from "./store";

const queryString = (route: RouteLocationNormalized, key: string): string | undefined => {
  const v = route.query[key];
  return typeof v === "string" && v !== "" ? v : undefined;
};

/** `_` n'entre jamais dans un slug : aucun exercice masqué. */
const NEW_EXERCISE = "_nouveau";

/**
 * Fiche d'un exercice ouverte depuis une étape : `from` mène le fil et « Revenir à la séance ».
 */
const detourProps = (kind: "seance" | "proposition") => (route: RouteLocationNormalized) => {
  const slug = String(route.params.slug);
  const q = (k: string) => (typeof route.query[k] === "string" ? route.query[k] : undefined);
  return {
    slug: route.params.exo === NEW_EXERCISE ? null : String(route.params.exo),
    from: {
      kind,
      slug,
      title: q("titre") ?? slug,
      phase: q("phase") ?? "",
    },
  };
};

const SeancesPage = () => import("./views/SeancesPage.vue");
const SeanceDesk = () => import("./views/SeanceDesk.vue");
/** Colonnes de côté des séances : la liste à gauche, le catalogue à droite. */
const seanceSides = {
  left: () => import("./components/SeanceNav.vue"),
  right: () => import("./components/desk/ExerciseShelf.vue"),
};

/** Colonnes de côté des objectifs, des tests et des consignes : leur liste, puis l'aperçu. */
const moiSides = {
  left: () => import("./components/moi/MoiNav.vue"),
  right: () => import("./components/moi/MoiAside.vue"),
};

const ProgrammeDesk = () => import("./views/ProgrammeDesk.vue");
/** Colonnes de côté des programmes : leur liste à gauche, ce qu'on y pose à droite. */
const programmeSides = {
  left: () => import("./components/programme/ProgrammeNav.vue"),
  right: () => import("./components/programme/ProgrammeShelf.vue"),
};

const IdeesDesk = () => import("./views/IdeesDesk.vue");
/** Colonnes de côté des idées du coach : leur liste à gauche, ses raisons à droite. */
const ideesSides = {
  left: () => import("./components/idees/IdeesNav.vue"),
  right: () => import("./components/idees/IdeesAside.vue"),
};

/** Pas de page d'accueil : la séance du jour s'ouvre, sinon la suivante, sinon la liste. */
const toOpeningSeance = async () => {
  const store = useStudioStore();
  if (!store.state) await store.load();
  const state = store.state ? toRaw(store.state) : null;
  const slug = state ? openingSeance(state.studio, studioClock.today()) : null;
  return slug
    ? { name: "studio-seance", params: { slug }, replace: true }
    : { name: "studio-seances", replace: true };
};
/** `?s=<slug>` : adresse d'avant le lot 22. */
const toAskedSeance = (to: RouteLocationNormalized) => {
  const slug = queryString(to, "s");
  return slug ? { name: "studio-seance", params: { slug }, replace: true } : true;
};

/** L'état peut ne pas être chargé (adresse tapée) : on le charge avant de décider. */
const toCurrentProgramme = (name: string) => async () => {
  const store = useStudioStore();
  if (!store.state) await store.load();
  const slug = store.state
    ? currentProgrammeSlug(store.state.studio.programmes, studioClock.today())
    : null;
  return slug
    ? { name, params: { slug }, replace: true }
    : { name: "studio-programmes", replace: true };
};
const PlanPage = () => import("./views/PlanPage.vue");

export const studioRoutes: RouteRecordRaw[] = [
  {
    path: "/studio",
    component: () => import("./StudioShell.vue"),
    children: [
      {
        path: "",
        name: "studio",
        component: SeancesPage,
        meta: { wide: true },
        beforeEnter: toOpeningSeance,
      },
      {
        path: "seances",
        name: "studio-seances",
        component: SeancesPage,
        meta: { wide: true },
        beforeEnter: toAskedSeance,
      },
      {
        // `_` n'entre jamais dans un slug : ce chemin ne masque aucune note. Ouvre « Partir de
        // quoi ? » par-dessus la liste ; `?depuis=<slug>` : copie de cette séance.
        path: "seances/_nouvelle",
        name: "studio-seance-new",
        redirect: (to) => {
          const from = to.query.depuis;
          useDesk().creating = { from: typeof from === "string" && from ? from : null };
          return { name: "studio-seances", query: {} };
        },
      },
      {
        path: "seances/:slug",
        name: "studio-seance",
        component: () => import("./views/SeancePage.vue"),
        meta: { wide: true },
        props: (route) => ({ slug: String(route.params.slug) }),
      },
      {
        // L'ancien écran, derrière « Tous les réglages › » : rien n'y est écrit sans « Enregistrer ».
        path: "seances/:slug/reglages",
        name: "studio-seance-settings",
        components: { default: SeanceDesk, ...seanceSides },
        props: { default: (route) => ({ slug: String(route.params.slug) }) },
      },
      {
        // Fiche d'un exercice au centre : le brouillon de la séance reste en mémoire.
        path: "seances/:slug/exercice/:exo",
        name: "studio-seance-exercise",
        components: { default: () => import("./views/ExerciseEditor.vue"), ...seanceSides },
        props: { default: detourProps("seance") },
      },
      {
        // Le plan en cours, sinon l'ancienne liste. `wide` : pas de colonnes.
        path: "plan",
        name: "studio-plan-current",
        component: PlanPage,
        meta: { wide: true },
        beforeEnter: toCurrentProgramme("studio-plan"),
      },
      {
        path: "plan/:slug",
        name: "studio-plan",
        component: PlanPage,
        meta: { wide: true },
        props: (route) => ({ slug: String(route.params.slug) }),
      },
      {
        // Le programme en cours, sinon l'écran vide.
        path: "programme",
        name: "studio-programme-current",
        components: { default: ProgrammeDesk, ...programmeSides },
        props: { default: { slug: null } },
        beforeEnter: toCurrentProgramme("studio-programme"),
      },
      {
        path: "programmes",
        name: "studio-programmes",
        components: { default: ProgrammeDesk, ...programmeSides },
        props: { default: { slug: null } },
      },
      {
        // Ouvre « Nouveau programme » ; `?suite=<slug>` : à la suite de ce programme.
        path: "programmes/_nouveau",
        name: "studio-programme-new",
        redirect: (to) => {
          const from = to.query.suite;
          useProgrammeDrafts().creating = { from: typeof from === "string" && from ? from : null };
          return { name: "studio-programme-current", query: {} };
        },
      },
      {
        path: "programmes/:slug",
        name: "studio-programme",
        components: { default: ProgrammeDesk, ...programmeSides },
        props: { default: (route) => ({ slug: String(route.params.slug) }) },
      },
      {
        path: "parcours",
        name: "studio-parcours",
        component: () => import("./views/ParcoursPage.vue"),
        meta: { wide: true },
      },
      {
        path: "profil",
        name: "studio-moi",
        component: () => import("./views/ProfilPage.vue"),
        meta: { wide: true },
      },
      {
        // Le matériel se règle dans un volet du profil.
        path: "profil/materiel",
        name: "studio-materiel",
        redirect: { name: "studio-moi", query: { volet: "materiel" } },
      },
      { path: "profil/objectifs", redirect: { name: "studio-objectifs-edit" } },
      {
        path: "objectifs/modifier",
        name: "studio-objectifs-edit",
        components: { default: () => import("./views/ObjectifsDesk.vue"), ...moiSides },
      },
      {
        // Le numéro est le rang affiché : ni l'identifiant ni le texte d'un objectif dans l'adresse.
        path: "objectifs/:n(\\d+)?",
        name: "studio-objectifs",
        component: () => import("./views/ObjectifsPage.vue"),
        meta: { wide: true },
        props: (route) => ({ n: Number(route.params.n || 1) }),
      },
      { path: "profil/:autre(.*)*", redirect: "/studio/profil" },
      {
        // Adresses d'avant le 27 décembre 2026.
        path: "moi/:rest(.*)*",
        redirect: (to) => ({ path: to.path.replace("/studio/moi", "/studio/profil") }),
      },
      {
        path: "conseils",
        name: "studio-conseils",
        components: { default: () => import("./views/ConseilList.vue"), ...moiSides },
      },
      {
        // Création ; `?exercice=` / `?seance=` pré-remplit l'ancre.
        path: "conseils/_nouveau",
        name: "studio-conseil-new",
        meta: { aside: true },
        components: { default: () => import("./views/ConseilEditor.vue"), ...moiSides },
        props: { default: { slug: null } },
      },
      {
        path: "conseils/:slug",
        name: "studio-conseil",
        meta: { aside: true },
        components: { default: () => import("./views/ConseilEditor.vue"), ...moiSides },
        props: { default: (route) => ({ slug: String(route.params.slug) }) },
      },
      {
        path: "tests",
        name: "studio-tests",
        components: { default: () => import("./views/RepereList.vue"), ...moiSides },
      },
      {
        path: "tests/_nouveau",
        name: "studio-test-new",
        meta: { aside: true },
        components: { default: () => import("./views/RepereEditor.vue"), ...moiSides },
        props: { default: { slug: null } },
      },
      {
        path: "tests/:slug",
        name: "studio-test",
        meta: { aside: true },
        components: { default: () => import("./views/RepereEditor.vue"), ...moiSides },
        props: { default: (route) => ({ slug: String(route.params.slug) }) },
      },
      {
        // « Regarder » : la première idée qui attend, sinon l'écran vide.
        path: "propositions",
        name: "studio-propositions",
        components: { default: IdeesDesk, ...ideesSides },
        props: { default: { slug: null } },
        beforeEnter: async () => {
          const store = useStudioStore();
          if (!store.state) await store.load();
          const { recent, old } = groupIdeas(useIdeas().open, studioClock.today());
          const first = recent[0] ?? old[0];
          return first
            ? { name: "studio-proposition", params: { slug: first.slug }, replace: true }
            : true;
        },
      },
      {
        path: "propositions/:slug",
        name: "studio-proposition",
        meta: { aside: true },
        components: { default: IdeesDesk, ...ideesSides },
        props: { default: (route) => ({ slug: String(route.params.slug) }) },
      },
      {
        // Adresses d'avant le lot 22 : une idée se relit là où elle s'ouvre.
        path: "propositions/:slug/seance",
        name: "studio-proposition-seance",
        redirect: (to) => ({ name: "studio-proposition", params: to.params, query: {} }),
      },
      {
        path: "propositions/:slug/programme",
        name: "studio-proposition-programme",
        redirect: (to) => ({ name: "studio-proposition", params: to.params, query: {} }),
      },
      {
        path: "propositions/:slug/exercice/:exo",
        name: "studio-proposition-exercise",
        components: { default: () => import("./views/ExerciseEditor.vue"), ...ideesSides },
        props: { default: detourProps("proposition") },
      },
      {
        path: "calendrier",
        name: "studio-calendar",
        component: () => import("./views/CalendarPage.vue"),
        meta: { wide: true },
      },
      {
        path: "exercices",
        name: "studio-exercises",
        component: () => import("./views/ExercisesPage.vue"),
        meta: { wide: true },
      },
      {
        // `_` n'entre jamais dans un slug : ce chemin ne masque aucun exercice (pas même `nouveau`).
        path: "exercices/_nouveau",
        name: "studio-exercise-new",
        components: { default: () => import("./views/ExerciseEditor.vue"), ...seanceSides },
        props: { default: { slug: null } },
      },
      {
        path: "exercices/:slug",
        name: "studio-exercise",
        component: () => import("./views/ExercisePage.vue"),
        props: (route) => ({ slug: String(route.params.slug) }),
        meta: { wide: true },
      },
      {
        path: "exercices/:slug/reglages",
        name: "studio-exercise-settings",
        components: { default: () => import("./views/ExerciseEditor.vue"), ...seanceSides },
        props: { default: (route) => ({ slug: String(route.params.slug) }) },
      },
      // Adresses d'avant le lot 22.
      { path: "ancien", redirect: "/studio" },
      {
        path: "catalogue/:rest(.*)*",
        redirect: (to) => ({ path: to.path.replace("/studio/catalogue", "/studio/exercices") }),
      },
    ],
  },
];
