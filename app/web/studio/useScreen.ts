import { computed, toRaw } from "vue";
import { useRoute } from "vue-router";
import { useDesk } from "./desk";
import { useIdeas } from "./idea-actions";
import { ideaKey } from "./ideas";
import { useProgrammeDrafts } from "./programme-drafts";
import { exerciseScreen, programmeScreen, seanceScreen } from "./screen";
import { useSeanceDrafts } from "./seance-drafts";
import { useStudioStore } from "./store";

const SCREEN_MAX = 60_000;

type Screen = {
  /** Ce que Claude voit, en mots de tous les jours. */
  label: string;
  text: () => string;
  starters: string[];
};
const SEANCE = [
  "Que manque-t-il à cette séance ?",
  "Quels exercices font double emploi ?",
  "Propose une version de 20 minutes.",
];
const PROGRAMME = [
  "La semaine est-elle équilibrée ?",
  "Quelles séances se répètent ?",
  "Que prévoir pour la suite ?",
];

/** Écran ouvert, tel que Claude le reçoit avec la question. */
export function useScreen() {
  const route = useRoute();
  const store = useStudioStore();
  const desk = useDesk();
  const seances = useSeanceDrafts();
  const programmes = useProgrammeDrafts();
  const ideas = useIdeas();
  const exercises = () => (store.state ? toRaw(store.state).studio.exercises : []);

  const screen = computed<Screen>(() => {
    const path = route.path;
    const slug = String(route.params.slug ?? "");
    if (route.name === "studio-seance-settings" && desk.entry) {
      const entry = desk.entry;
      return {
        label: `la séance « ${entry.draft.form.title || "sans titre"} »`,
        text: () => seanceScreen(entry.draft.form, exercises()),
        starters: SEANCE,
      };
    }
    if (route.name === "studio-programme" && programmes.entry) {
      const entry = programmes.entry;
      return {
        label: `le programme « ${entry.draft.name || "sans nom"} »`,
        text: () => programmeScreen(entry),
        starters: PROGRAMME,
      };
    }
    if (route.name === "studio-proposition") {
      const kind = ideas.kindOf(slug);
      const s = kind === "seance" ? seances.get(ideaKey(slug)) : null;
      const p = kind === "programme" ? programmes.get(ideaKey(slug)) : null;
      return {
        label: "l'idée du coach",
        text: () =>
          s
            ? `Idée du coach, pas encore prise.\n${seanceScreen(s.draft.form, exercises())}`
            : p
              ? `Idée du coach, pas encore prise.\n${programmeScreen(p)}`
              : "Une idée du coach.",
        starters: ["Explique cette idée simplement.", "Que change-t-elle pour ma semaine ?"],
      };
    }
    const exo = String(
      route.params.exo ?? (String(route.name).startsWith("studio-exercise") ? slug : ""),
    );
    const e = exo ? exercises().find((x) => x.slug === exo) : undefined;
    if (e) {
      return {
        label: `l'exercice « ${e.name} »`,
        text: () => exerciseScreen(e),
        starters: [
          "Comment le rendre plus facile ?",
          "Quels exercices font le même travail ?",
          "Quand le placer dans une séance ?",
        ],
      };
    }
    // Rubrique Moi : le nom de l'écran seulement, jamais ce qui y est écrit.
    if (/^\/studio\/(moi|tests|conseils)/.test(path)) {
      return {
        label: "aucune de tes notes",
        text: () => "Écran ouvert : la rubrique « Moi » (son contenu n'est pas joint).",
        starters: [
          "Quels exercices servent mes objectifs ?",
          "Que travailler en premier ?",
          "Quel test suivre pour voir mes progrès ?",
        ],
      };
    }
    return { label: "la liste du studio", text: () => "", starters: PROGRAMME };
  });

  return { screen, text: () => screen.value.text().slice(0, SCREEN_MAX) };
}
