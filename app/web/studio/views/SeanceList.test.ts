// @vitest-environment jsdom
import { createPinia, setActivePinia } from "pinia";
import { flushPromises, mount } from "@vue/test-utils";
import { beforeEach, describe, expect, test } from "vitest";
import { ref } from "vue";
import { createMemoryHistory, createRouter, RouterView } from "vue-router";
import { checkStudio } from "../../../domain/studio";
import { loadStudioFiles } from "../../../node/load";
import type { PhoneTarget } from "../phone";
import { useStudioStore } from "../store";
import SeanceList from "./SeanceList.vue";

const { studio } = checkStudio(await loadStudioFiles("app/demo/studio"));

beforeEach(() => {
  setActivePinia(createPinia());
  useStudioStore().state = {
    studio,
    errors: [],
    warnings: [],
    invalid: [],
    versions: {},
    comments: {},
    propositions: [],
    journal: [],
    bundle: null,
    root: "/racine",
  } as never;
});

async function mountAt(path: string) {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      {
        path: "/studio/seances",
        name: "studio-seances",
        component: SeanceList,
        props: (r) => ({ selected: typeof r.query.s === "string" ? r.query.s : null }),
      },
      { path: "/:p(.*)*", component: { template: "<div />" } },
    ],
  });
  await router.push(path);
  await router.isReady();
  const target = ref<PhoneTarget>({ kind: "accueil" });
  const w = mount(RouterView, {
    global: { plugins: [router], provide: { studioPhoneTarget: target } },
  });
  await flushPromises();
  return { w, router, target };
}

describe("liste", () => {
  test("recherche, groupes, version courte sous sa base, icône de type, « Nouvelle séance »", async () => {
    const { w } = await mountAt("/studio/seances");
    const list = w.get("nav[aria-label='Séances']");
    expect(list.find("input[type='search']").attributes("placeholder")).toBe("Chercher une séance");
    const groups = list.findAll("[data-testid='group']").map((g) => g.find("h2").text());
    expect(groups).toEqual(["Dans le programme", "Accès rapide", "Autres"]);

    const items = list.findAll("[data-testid='item']");
    const renfo = items.find((i) => i.get("a").text().startsWith("Renfo démo"))!;
    expect(renfo.text()).toContain("Renfo · 5 exercices");
    expect(renfo.find("svg").exists()).toBe(true);
    const variant = list.get("[data-testid='variant']");
    expect(variant.text()).toContain("Renfo démo léger");
    expect(variant.text()).toContain("Version courte · 2 exercices");
    // Une seule fois : sous sa base, pas à sa place propre.
    expect(list.text().split("Renfo démo léger").length - 1).toBe(1);
    expect(list.get("[data-group='Accès rapide']").text()).toContain("Pause");
    expect(list.get("[data-group='Autres']").text()).toContain("Mobilité du matin");

    const add = list.findAll("a").find((a) => a.text() === "Nouvelle séance")!;
    expect(add.attributes("href")).toBe("/studio/seances/_nouvelle");
  });

  test("la recherche filtre, une base trouvée par sa version courte reste affichée", async () => {
    const { w } = await mountAt("/studio/seances");
    await w.get("input[type='search']").setValue("léger");
    const list = w.get("nav[aria-label='Séances']");
    expect(list.text()).toContain("Renfo démo léger");
    expect(list.text()).not.toContain("Pause");
    expect(list.text()).not.toContain("Circuit démo long");
  });

  test("choisir une séance : `?s=`, sélection marquée, cible du téléphone", async () => {
    const { w, router, target } = await mountAt("/studio/seances");
    expect(w.text()).toContain("Choisir une séance dans la liste.");
    const link = w.findAll("[data-testid='item'] a").find((a) => a.text().includes("Pause"))!;
    await link.trigger("click");
    await flushPromises();
    expect(router.currentRoute.value.query.s).toBe("pause-bureau");
    expect(w.get("[aria-current='true']").text()).toContain("Pause");
    expect(target.value).toEqual({ kind: "seance", slug: "pause-bureau" });
  });
});

describe("détail", () => {
  test("titre, résumé, versions, exercices par phase, Utilisée dans", async () => {
    const { w } = await mountAt("/studio/seances?s=renfo-demo");
    const main = w.get("main");
    expect(main.get("h1").text()).toBe("Renfo démo");
    expect(main.text()).toContain("Renfo · 3 phases · 5 exercices");

    const versions = main.get("[data-testid='versions']");
    expect(versions.text()).toContain("Renfo démo léger");
    expect(versions.text()).toContain("Version courte");
    expect(versions.get("a").attributes("href")).toBe("/studio/seances?s=renfo-demo-leger");

    const exos = main.get("[data-testid='exercices']");
    expect(exos.findAll("h3").map((h) => h.text())).toEqual([
      "Échauffement",
      "Corps",
      "Retour au calme",
    ]);
    expect(exos.text()).toContain("Planche");
    expect(exos.text()).toContain("2 × 30 s, repos 60 s");
    expect(exos.text()).toContain("prudence");

    const usage = main.get("[data-testid='usage']");
    expect(usage.text()).toContain("Démo : lundi et jeudi, semaines 1 à 4");
    expect(usage.text()).toContain("Bloc 2 (semaines 3 et 4) : Planche");
    expect(usage.text()).toContain("« Rester régulier compte plus que forcer »");
    expect(usage.text()).toContain("Programme");
    expect(usage.text()).toContain("Changement");
    expect(usage.text()).toContain("Conseil");
  });

  test("« Modifier la séance » seul plein → éditeur ; « Dupliquer » ; aperçu Liste / Étape", async () => {
    const { w, target } = await mountAt("/studio/seances?s=renfo-demo");
    const links = w.get("main").findAll("a");
    const edit = links.find((a) => a.text().includes("Modifier la séance"))!;
    const dup = links.find((a) => a.text().includes("Dupliquer"))!;
    expect(edit.attributes("href")).toBe("/studio/seances/renfo-demo");
    expect(edit.attributes("data-variant")).toBe("default");
    expect(dup.attributes("href")).toBe("/studio/seances/_nouvelle?depuis=renfo-demo");
    expect(dup.attributes("data-variant")).toBe("outline");
    expect(w.findAll("[data-variant='default']")).toHaveLength(1);

    const vue = w.get("[role='group'][aria-label='Vue']");
    expect(vue.findAll("button").map((b) => b.text())).toEqual(["Liste", "Étape"]);
    expect(w.get("[data-testid='phone-frame']").text()).toContain("Renfo démo");
    expect(target.value).toEqual({ kind: "seance", slug: "renfo-demo" });
  });

  test("séance inconnue : message", async () => {
    const { w } = await mountAt("/studio/seances?s=absente");
    expect(w.text()).toContain("Séance « absente » introuvable.");
  });
});
