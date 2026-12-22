// @vitest-environment jsdom
import { describe, expect, test } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { createMemoryHistory, createRouter, RouterView } from "vue-router";
import type { Exercise, Seance } from "../../../domain/schema";
import type { StudioState } from "../api";
import { useStudioStore } from "../store";
import ExerciseList from "./ExerciseList.vue";

const exo = (slug: string, over: Partial<Exercise> = {}): Exercise => ({
  slug,
  name: slug.toUpperCase(),
  type: "renfo",
  zones: [],
  equipment: [],
  postures: [{ image: `${slug}.png`, label: slug }],
  private: false,
  cues: [],
  notes: "",
  ...over,
});

function setState(exercises: Exercise[], errors: string[], seances: Seance[] = []) {
  setActivePinia(createPinia());
  useStudioStore().state = {
    studio: { exercises, seances, programmes: [], conseils: [] },
    errors,
    warnings: [],
    invalid: [],
    versions: {},
    comments: {},
    propositions: [],
    journal: [],
    bundle: null,
    root: "/racine",
    materiel: { state: "absent", value: null, version: null },
    objectifs: [],
    modeles: { items: [], errors: [] },
    cibles: { sources: [], savoir: [] },
  } as StudioState;
}

async function mountAt(path: string) {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      {
        path: "/studio/exercices",
        name: "studio-exercises",
        component: ExerciseList,
        children: [
          {
            path: ":slug",
            name: "studio-exercise",
            component: { template: "<p data-testid='fiche'>fiche</p>" },
          },
        ],
      },
      { path: "/:p(.*)", component: { template: "<div />" } },
    ],
  });
  await router.push(path);
  await router.isReady();
  const w = mount(RouterView, { global: { plugins: [router] } });
  await flushPromises();
  return { w, router };
}

const rows = (w: Awaited<ReturnType<typeof mountAt>>["w"]) =>
  w.findAll("[data-testid=exercises] li").map((r) => r.text());

async function mountList(exercises: Exercise[], errors: string[]) {
  setState(exercises, errors);
  return rows((await mountAt("/studio/exercices")).w);
}

describe("ExerciseList : badge d'erreur", () => {
  test("erreur de catalogue/abc.md : ne compte pas pour catalogue/ab.md", async () => {
    const r = await mountList([exo("ab"), exo("abc")], ["catalogue/abc.md : name : texte attendu"]);
    expect(r[0]).toContain("AB");
    expect(r[0]).not.toContain("erreur");
    expect(r[1]).toContain("1 erreur(s)");
  });

  test("data/catalogue/ab.md ne compte pas pour catalogue/ab.md", async () => {
    const r = await mountList([exo("ab")], ["data/catalogue/ab.md : name : texte attendu"]);
    expect(r[0]).not.toContain("erreur");
  });

  test("« en double » / image partagée : compte pour chaque note nommée", async () => {
    const r = await mountList(
      [exo("ab"), exo("abc")],
      [
        "exercice « ab » en double : catalogue/ab.md et data/catalogue/ab.md",
        "image « ab.png » revendiquée par deux exercices : catalogue/ab.md et catalogue/abc.md",
      ],
    );
    expect(r[0]).toContain("2 erreur(s)");
    expect(r[1]).toContain("1 erreur(s)");
  });
});

describe("ExerciseList : liste à gauche", () => {
  const planche = exo("planche", { name: "Planche", zones: ["abdominaux"] });
  const etirement = exo("etirement", {
    name: "Étirement du dos",
    type: "souplesse",
    zones: ["dos", "fessiers"],
    private: true,
  });
  const used: Seance = {
    slug: "renfo",
    title: "Renfo",
    phases: [{ title: "Corps", steps: [{ id: "planche", slug: "planche", label: "Planche" }] }],
    body: "",
  } as unknown as Seance;

  function mountDemo(path = "/studio/exercices") {
    setState(
      [planche, etirement],
      ["data/catalogue/etirement.md : postures.0.image : data/catalogue/etirement.png introuvable"],
      [used],
    );
    return mountAt(path);
  }

  test("une ligne : nom, puis type · zones · privé, marques « Nouveau » / « Sans image »", async () => {
    const { w } = await mountDemo();
    expect(w.text()).toContain("2 exercices");
    const items = w.findAll("[data-testid=exercises] li");
    expect(items[0]!.get("[data-testid=name]").text()).toBe("Étirement du dos");
    expect(items[0]!.text()).toContain("Souplesse · dos, fessiers · privé");
    expect(items[0]!.text()).toContain("Nouveau");
    expect(items[0]!.text()).toContain("Sans image");
    expect(items[1]!.text()).toContain("Renfo · abdominaux");
    expect(items[1]!.text()).not.toContain("privé");
    expect(items[1]!.text()).not.toContain("Nouveau");
    expect(items[1]!.text()).not.toContain("Sans image");
  });

  test("« Chercher un exercice » sans accents ni casse, filtres Type / Zone / Public-privé", async () => {
    const { w } = await mountDemo();
    const search = w.get('input[aria-label="Chercher un exercice"]');
    expect(search.attributes("placeholder")).toBe("Chercher un exercice");
    await search.setValue("ETIREMENT");
    expect(rows(w)).toHaveLength(1);
    expect(w.text()).toContain("1 exercice");
    await search.setValue("");
    await w.get('select[aria-label="Type"]').setValue("renfo");
    expect(rows(w).map((r) => r.slice(0, 7))).toEqual(["Planche"]);
    await w.get('select[aria-label="Type"]').setValue("");
    await w.get('select[aria-label="Zone"]').setValue("dos");
    expect(rows(w)).toHaveLength(1);
    await w.get('select[aria-label="Zone"]').setValue("");
    await w.get('select[aria-label="Public / privé"]').setValue("public");
    expect(rows(w)).toHaveLength(1);
    await search.setValue("zzz");
    expect(w.text()).toContain("Aucun exercice");
  });

  test("« Nouvel exercice » mène à la création", async () => {
    const { w } = await mountDemo();
    const link = w.findAll("a").find((a) => a.text() === "Nouvel exercice");
    expect(link?.attributes("href")).toBe("/studio/exercices/_nouveau");
  });

  test("fiche ouverte : la liste reste à gauche, la sélection est marquée", async () => {
    const { w } = await mountDemo("/studio/exercices/planche");
    expect(w.find("[data-testid=fiche]").exists()).toBe(true);
    const links = w.findAll("[data-testid=exercises] a");
    const current = links.filter((a) => a.attributes("aria-current"));
    expect(current.map((a) => a.attributes("href"))).toEqual(["/studio/exercices/planche"]);
  });

  test("exercice sans posture (postures: []) : « Sans image », la liste s'affiche", async () => {
    const r = await mountList([exo("ab", { postures: [] }), exo("abc")], []);
    expect(r).toHaveLength(2);
    expect(r[0]).toContain("Sans image");
    expect(r[1]).not.toContain("Sans image");
  });

  test("sans fiche : invitation à choisir", async () => {
    const { w } = await mountDemo();
    expect(w.text()).toContain("Choisir un exercice dans la liste");
  });
});
