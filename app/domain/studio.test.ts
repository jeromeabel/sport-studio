import { describe, expect, it } from "vitest";
import { conseilWarnings } from "./conseil.ts";
import { checkStudio, repereUsedBy, testsUsing, usedBy, type StudioFiles } from "./studio.ts";

const exo = (name: string, image: string, priv = false) =>
  `---\nname: ${name}\ntype: renfo\npostures: [{ image: ${image}, label: Pose }]\nprivate: ${priv}\n---\n- un repère\n\nNotes.\n`;
const seance = (slug: string) =>
  `---\ntitle: S\nphases:\n  - title: Corps\n    steps:\n      - { id: etape-1, slug: ${slug}, label: E }\n---\n`;
const programme = (s: string) =>
  `---\nname: P\nstart: 2026-11-30\nweeks: 1\ngoal: g\nblocks:\n  - weeks: 1\n    days:\n      lun: { items: [{ seance: ${s} }] }\n---\n`;

const conseil = (anchor: string, source = "coach", extra = "") =>
  `---\ntext: Un repère\nsource: ${source}\nanchor: ${anchor}\ndate: 2026-12-01\n${extra}---\nCorps.\n`;
const cautionSeance = `---\ntitle: S\nphases:\n  - title: Corps\n    steps:\n      - { id: etape-1, slug: planche, label: E, status: caution }\n---\n`;

const base = (): StudioFiles => ({
  notes: [
    { path: "catalogue/planche.md", text: exo("Planche", "planche.png") },
    { path: "catalogue/pont.md", text: exo("Pont", "pont-2.png") },
    { path: "data/catalogue/x.md", text: exo("X", "x.png", true) },
    { path: "data/seances/s.md", text: seance("planche") },
    { path: "data/programmes/p.md", text: programme("s") },
  ],
  images: new Set(["catalogue/planche.png", "catalogue/pont-2.png", "data/catalogue/x.png"]),
});
const withNote = (f: StudioFiles, path: string, text: string): StudioFiles => ({
  ...f,
  notes: [...f.notes.filter((n) => n.path !== path), { path, text }],
});

describe("checkStudio", () => {
  it("fixtures valides : aucune erreur, 3 exercices dont 1 privé", () => {
    const { studio, errors } = checkStudio(base());
    expect(errors).toEqual([]);
    expect(studio.exercises).toHaveLength(3);
    expect(studio.exercises.filter((e) => e.private)).toHaveLength(1);
    expect(studio.exercises[0]).toMatchObject({
      slug: "planche",
      cues: ["un repère"],
      notes: "Notes.\n",
    });
  });

  it("même slug dans catalogue/ et data/catalogue/ : une erreur avec les deux chemins", () => {
    const f = withNote(base(), "data/catalogue/planche.md", exo("P", "planche.png", true));
    const f2 = { ...f, images: new Set([...f.images, "data/catalogue/planche.png"]) };
    const { errors } = checkStudio(f2);
    expect(errors).toHaveLength(1);
    expect(errors[0]).toContain("catalogue/planche.md");
    expect(errors[0]).toContain("data/catalogue/planche.md");
  });

  it("nom de fichier hors a-z, 0-9, - : erreur claire", () => {
    const f = withNote(base(), "data/seances/Séance Un.md", seance("planche"));
    const { errors } = checkStudio(f);
    expect(errors).toHaveLength(1);
    expect(errors[0]).toContain("data/seances/Séance Un.md : nom de fichier invalide");
  });

  it("une image revendiquée par deux exercices : erreur", () => {
    const f = withNote(base(), "catalogue/pont-2.md", exo("Pont 2", "pont-2.png"));
    const { errors } = checkStudio(f);
    expect(errors).toHaveLength(1);
    expect(errors[0]).toContain("pont-2.png");
    expect(errors[0]).toContain("catalogue/pont.md");
    expect(errors[0]).toContain("catalogue/pont-2.md");
  });

  it("data/catalogue avec private: false : cite pnpm exo:publish x", () => {
    const { errors } = checkStudio(
      withNote(base(), "data/catalogue/x.md", exo("X", "x.png", false)),
    );
    expect(errors.join("\n")).toContain("pnpm exo:publish x");
  });

  it("catalogue/ avec private: true : renvoie vers data/catalogue/", () => {
    const { errors } = checkStudio(
      withNote(base(), "catalogue/planche.md", exo("P", "planche.png", true)),
    );
    expect(errors.join("\n")).toContain("data/catalogue/");
  });

  it("posture autre.png : erreur", () => {
    const { errors } = checkStudio(withNote(base(), "catalogue/planche.md", exo("P", "autre.png")));
    expect(errors).toHaveLength(1);
    expect(errors[0]).toContain("autre.png");
  });

  it("posture absente des images : erreur", () => {
    const f = base();
    const { errors } = checkStudio({
      ...f,
      images: new Set(["catalogue/pont-2.png", "data/catalogue/x.png"]),
    });
    expect(errors).toEqual([
      "catalogue/planche.md : postures.0.image : catalogue/planche.png introuvable",
    ]);
  });

  it("exercice sans posture (image à faire) : valide", () => {
    const text = `---\nname: Y\ntype: renfo\npostures: []\nprivate: true\n---\n- un repère\n`;
    const { errors, studio } = checkStudio(withNote(base(), "data/catalogue/y.md", text));
    expect(errors).toEqual([]);
    expect(studio.exercises.find((e) => e.slug === "y")?.postures).toEqual([]);
  });

  it("étape avec slug inconnu : erreur avec fichier et id", () => {
    const { errors } = checkStudio(withNote(base(), "data/seances/s.md", seance("inconnu")));
    expect(errors).toEqual([
      "data/seances/s.md : étape etape-1 : exercice « inconnu » introuvable",
    ]);
  });

  it("séance inconnue dans un programme : erreur", () => {
    const { errors } = checkStudio(withNote(base(), "data/programmes/p.md", programme("fantome")));
    expect(errors).toHaveLength(1);
    expect(errors[0]).toContain("fantome");
  });

  it("YAML cassé : erreur `chemin : …`, les autres notes restent lues", () => {
    const { studio, errors } = checkStudio(
      withNote(base(), "catalogue/pont.md", "---\nname: [\n---\n"),
    );
    expect(errors).toHaveLength(1);
    expect(errors[0].startsWith("catalogue/pont.md : ")).toBe(true);
    expect(studio.exercises.map((e) => e.slug)).toEqual(["planche", "x"]);
    expect(studio.seances).toHaveLength(1);
  });

  it("ignore les fichiers hors des quatre dossiers", () => {
    const { studio, errors } = checkStudio(withNote(base(), "data/profil/a.md", "rien"));
    expect(errors).toEqual([]);
    expect(studio.exercises).toHaveLength(3);
  });
});

describe("usedBy", () => {
  it("renvoie la séance qui utilise l'exercice", () => {
    const { studio } = checkStudio(base());
    expect(usedBy(studio, "planche")).toEqual(["s"]);
    expect(usedBy(studio, "pont")).toEqual([]);
  });
});

describe("conseils", () => {
  const withC = (anchor: string, source = "coach", extra = "") =>
    withNote(base(), "data/conseils/a.md", conseil(anchor, source, extra));

  it("lit data/conseils/a.md : slug et corps en notes", () => {
    const { studio, errors } = checkStudio(withC("{ exercice: planche }"));
    expect(errors).toEqual([]);
    expect(studio.conseils).toHaveLength(1);
    expect(studio.conseils[0]).toMatchObject({ slug: "a", notes: "Corps.\n", active: true });
  });
  it("ancre exercice inconnue : erreur", () => {
    expect(checkStudio(withC("{ exercice: zz }")).errors).toEqual([
      "data/conseils/a.md : anchor : exercice « zz » introuvable",
    ]);
  });
  it("ancre séance inconnue : erreur", () => {
    expect(checkStudio(withC("{ seance: zz }")).errors).toEqual([
      "data/conseils/a.md : anchor : séance « zz » introuvable",
    ]);
  });
  it("ancre vers un exercice privé acceptée", () => {
    expect(checkStudio(withC("{ exercice: x }")).errors).toEqual([]);
  });
  it("text multiligne : erreur et rien de lu", () => {
    const f = withNote(
      base(),
      "data/conseils/a.md",
      `---\ntext: "a\\nb"\nsource: moi\nanchor: { exercice: x }\ndate: 2026-12-01\n---\n`,
    );
    const { studio, errors } = checkStudio(f);
    expect(errors.join("\n")).toContain("une seule ligne");
    expect(studio.conseils).toEqual([]);
  });
});

describe("conseilWarnings", () => {
  const run = (source: string, extra = "") => {
    const f = withNote(
      withNote(base(), "data/seances/s.md", cautionSeance),
      "data/conseils/a.md",
      conseil("{ exercice: planche }", source, extra),
    );
    const { studio, errors } = checkStudio(f);
    expect(errors).toEqual([]);
    return conseilWarnings(studio);
  };
  it("coach sur exercice en caution : 1 ligne", () => {
    expect(run("coach")).toEqual([
      "data/conseils/a.md : exercice « planche » en prudence dans s — voir avec le soignant",
    ]);
  });
  it("soignant : aucune ligne", () => expect(run("soignant")).toEqual([]));
  it("inactif : aucune ligne", () => expect(run("coach", "active: false\n")).toEqual([]));
});

describe("checkStudio : lot 8", () => {
  it("PNG en .PNG : erreur de casse au lieu d'être ignoré", () => {
    const f = base();
    const { errors } = checkStudio({ ...f, images: new Set([...f.images, "catalogue/x.PNG"]) });
    expect(errors).toEqual(["catalogue/x.PNG : extension en minuscules attendue (.png)"]);
  });

  it("exercice illisible : une seule erreur, pas de cascade", () => {
    const f = withNote(base(), "catalogue/planche.md", "pas de frontmatter");
    const { errors } = checkStudio({
      ...f,
      notes: [...f.notes, { path: "data/conseils/c.md", text: conseil("{ exercice: planche }") }],
    });
    expect(errors).toHaveLength(1);
    expect(errors[0]).toContain("catalogue/planche.md");
  });

  it("séance illisible : pas de cascade « introuvable » dans les programmes ni les conseils", () => {
    const f = withNote(base(), "data/seances/s.md", "pas de frontmatter");
    const { errors } = checkStudio({
      ...f,
      notes: [...f.notes, { path: "data/conseils/c.md", text: conseil("{ seance: s }") }],
    });
    expect(errors).toHaveLength(1);
    expect(errors[0]).toContain("data/seances/s.md");
  });

  describe("variantOf", () => {
    const variant = (of: string, extra = "") =>
      `---\ntitle: V\nlight: true\nvariantOf: ${of}\n${extra}phases:\n  - title: Corps\n    steps:\n      - { id: etape-1, slug: planche, label: E }\n---\n`;
    const run = (path: string, text: string) => checkStudio(withNote(base(), path, text)).errors;

    it("variante valide : aucune erreur", () => {
      expect(run("data/seances/v.md", variant("s"))).toEqual([]);
    });
    it("vers une séance absente", () => {
      expect(run("data/seances/v.md", variant("absente"))).toEqual([
        expect.stringContaining("data/seances/v.md : variantOf : séance « absente » introuvable"),
      ]);
    });
    it("vers soi-même", () => {
      expect(run("data/seances/v.md", variant("v"))).toEqual([
        expect.stringContaining(
          "data/seances/v.md : variantOf : une séance ne peut pas être sa propre base",
        ),
      ]);
    });
    it("vers une autre variante", () => {
      const f = withNote(base(), "data/seances/v1.md", variant("s"));
      const errors = checkStudio(withNote(f, "data/seances/v2.md", variant("v1"))).errors;
      expect(errors).toEqual([
        expect.stringContaining(
          "data/seances/v2.md : variantOf : « v1 » est elle-même une variante",
        ),
      ]);
    });
    it("plus dure que sa base : messages de variantIssues préfixés du chemin", () => {
      const hard = variant("s").replace("label: E }", "label: E, dose: { reps: 99 } }");
      const errors = run("data/seances/v.md", hard);
      expect(errors.every((e) => e.startsWith("data/seances/v.md : "))).toBe(true);
    });
  });
});

describe("images des tests", () => {
  const test = (images: string, paliers = "[a, b]") =>
    `---\nlabel: Mon test\nkind: palier\npaliers: ${paliers}\nimages: ${images}\n---\n`;
  const run = (text: string) => checkStudio(withNote(base(), "data/reperes/t.md", text));

  it("images publiques, privées et texte seul : aucune erreur", () => {
    const r = run(test("[planche.png, x.png]"));
    expect(r.errors).toEqual([]);
    expect(run(test("[planche.png, null]")).errors).toEqual([]);
  });

  it("nombre d'images différent du nombre de paliers", () => {
    expect(run(test("[planche.png]")).errors).toEqual([
      expect.stringContaining("data/reperes/t.md : 1 image pour 2 paliers"),
    ]);
    expect(run(test("[planche.png, pont-2.png, x.png]")).errors).toEqual([
      expect.stringContaining("3 images pour 2 paliers"),
    ]);
  });

  it("image introuvable : le message nomme l'image", () => {
    const errors = run(test("[planche.png, absente.png]")).errors;
    expect(errors).toHaveLength(1);
    expect(errors[0]).toContain("data/reperes/t.md");
    expect(errors[0]).toContain("absente.png");
  });

  it("testsUsing : libellés des tests dont une image est à l'exercice", () => {
    const { studio } = run(test("[planche.png, null]"));
    expect(testsUsing(studio, "planche")).toEqual(["Mon test"]);
    expect(testsUsing(studio, "pont")).toEqual([]);
  });
});

describe("repères : départ et début", () => {
  const note = (extra: string) =>
    `---\nlabel: Demo\nkind: palier\npaliers: [a, b, c]\n${extra}---\n`;
  const run = (text: string) => checkStudio(withNote(base(), "data/reperes/t.md", text)).errors;

  it("debut au-delà des paliers : erreur", () => {
    expect(run(note("amount: fois\ndebut: 4\n"))).toEqual([
      "data/reperes/t.md : debut : 4 pour 3 paliers",
    ]);
    expect(run(note("amount: fois\ndebut: 3\n"))).toEqual([]);
  });

  it("depart sans images : erreur ; avec images : valide", () => {
    expect(run(note("depart: true\n"))).toEqual([
      "data/reperes/t.md : depart : images attendues (null pour un palier sans image)",
    ]);
    expect(run(note("depart: true\nimages: [planche.png, null, null]\n"))).toEqual([]);
  });
});

describe("repères : renumbers", () => {
  const note = (extra: string) =>
    `---\nlabel: Demo\nkind: palier\npaliers: [a, c, b]\n${extra}---\n`;
  const run = (text: string) => checkStudio(withNote(base(), "data/reperes/t.md", text)).errors;

  it("avant = mêmes paliers dans un autre ordre : valide", () => {
    expect(run(note("renumbers:\n  - { id: r1, avant: [a, b, c] }\n"))).toEqual([]);
  });

  it("niveau ajouté à la fin après la révision : valide", () => {
    expect(run(note("renumbers:\n  - { id: r1, avant: [a, c] }\n"))).toEqual([]);
    expect(run(note("renumbers:\n  - { id: r1, avant: [c, a] }\n"))).toEqual([]);
  });

  it("avant qui n'est pas une permutation : erreur", () => {
    expect(run(note("renumbers:\n  - { id: r1, avant: [a, b, d] }\n"))).toEqual([
      "data/reperes/t.md : renumbers.0 : « avant » doit reprendre les mêmes paliers dans un autre ordre (ajouts à la fin seulement)",
    ]);
  });

  it("id en double : erreur", () => {
    const text = note(
      "renumbers:\n  - { id: r1, avant: [a, b, c] }\n  - { id: r1, avant: [a, b, c] }\n",
    );
    expect(run(text)).toEqual(["data/reperes/t.md : renumbers.1 : id « r1 » en double"]);
  });
});

describe("checkStudio : séance de bilan", () => {
  const test = (status = "") => `---\nlabel: Planche\nkind: nombre\npaliers: [10]\n${status}---\n`;
  const bilan = (...steps: string[]) =>
    `---\ntitle: Bilan\nphases:\n  - title: Tout\n    steps:\n${steps.map((s) => `      - { ${s} }`).join("\n")}\n---\n`;
  const warm = "id: echauf-1, label: Marche";
  const t = (id: string, slug = "planche") => `id: ${id}, repere: ${slug}, label: Test`;
  const errorsOf = (text: string, reperes = test()) =>
    checkStudio(
      withNote(withNote(base(), "data/reperes/planche.md", reperes), "data/seances/bilan.md", text),
    ).errors;

  it("bilan valide : aucune erreur", () => {
    expect(errorsOf(bilan(warm, t("test-1")))).toEqual([]);
  });
  it("test inconnu, en pause, cité deux fois, avant l'échauffement", () => {
    expect(errorsOf(bilan(warm, t("test-1", "nope")))[0]).toContain("« nope » introuvable");
    expect(errorsOf(bilan(warm, t("test-1")), test("status: paused\n"))[0]).toContain("en pause");
    expect(errorsOf(bilan(warm, t("test-1"), t("test-2")))[0]).toContain("deux fois");
    expect(errorsOf(bilan(t("test-1"), warm))[0]).toContain("échauffement");
  });
  it("slug et repere ensemble : séance illisible", () => {
    const errors = errorsOf(bilan(`${warm}, slug: planche, repere: planche`));
    expect(errors.some((e) => e.startsWith("data/seances/bilan.md"))).toBe(true);
  });
});

describe("checkStudio : tests du programme", () => {
  const rep = (status = "") => `---\nlabel: Planche\nkind: nombre\npaliers: [10]\n${status}---\n`;
  const prog = (tests: string) =>
    programme("s").replace(
      "blocks:",
      `tests:\n  - { week: 1, day: lun, repere: ${tests} }\nblocks:`,
    );
  const errorsOf = (tests: string, reperes = rep()) =>
    checkStudio(
      withNote(
        withNote(base(), "data/reperes/planche.md", reperes),
        "data/programmes/p.md",
        prog(tests),
      ),
    ).errors;

  it("test connu : aucune erreur", () => {
    expect(errorsOf("planche")).toEqual([]);
  });
  it("test inconnu ou en pause", () => {
    expect(errorsOf("nope")[0]).toContain("data/programmes/p.md : tests.0");
    expect(errorsOf("nope")[0]).toContain("« nope » introuvable");
    expect(errorsOf("planche", rep("status: paused\n"))[0]).toContain("en pause");
  });
});

describe("checkStudio : tests clés du programme", () => {
  const rep = (status = "") => `---\nlabel: Planche\nkind: nombre\npaliers: [10]\n${status}---\n`;
  const prog = (cles: string) => programme("s").replace("blocks:", `cles: [${cles}]\nblocks:`);
  const errorsOf = (cles: string, status = "") =>
    checkStudio(
      withNote(
        withNote(
          withNote(base(), "data/reperes/planche.md", rep(status)),
          "data/reperes/pont.md",
          rep().replace("Planche", "Pont"),
        ),
        "data/programmes/p.md",
        prog(cles),
      ),
    ).errors;

  it("clés connues : aucune erreur", () => {
    expect(errorsOf("planche, pont")).toEqual([]);
  });
  it("clé inconnue : erreur de compilation", () => {
    expect(errorsOf("planche, nope")).toEqual([
      "data/programmes/p.md : cles.1 : test « nope » introuvable",
    ]);
  });
  it("clé en pause", () => {
    expect(errorsOf("planche, pont", "status: paused\n")[0]).toContain("cles.0");
    expect(errorsOf("planche, pont", "status: paused\n")[0]).toContain("en pause");
  });
});

describe("réponses du coach", () => {
  const rep = (note = "Genou raide", body = "Merci, noté.\n", extra = "") =>
    `---\ndate: 2026-12-02\nentry: e1\n${extra}note: ${note}\n---\n${body}`;
  const run = (...notes: { path: string; text: string }[]) =>
    checkStudio({ ...base(), notes: [...base().notes, ...notes] });

  it("une réponse valide entre au studio avec son texte", () => {
    const r = run({ path: "data/reponses/2026-12-02-a.md", text: rep() });
    expect(r.errors).toEqual([]);
    expect(r.studio.reponses).toEqual([
      {
        date: "2026-12-02",
        entry: "e1",
        note: "Genou raide",
        text: "Merci, noté.",
        slug: "2026-12-02-a",
      },
    ]);
  });
  it("corps vide, trop long, champ inconnu : erreurs", () => {
    expect(run({ path: "data/reponses/a.md", text: rep("x", "") }).errors[0]).toContain(
      "data/reponses/a.md",
    );
    expect(
      run({ path: "data/reponses/a.md", text: rep("x", "a".repeat(401)) }).errors,
    ).toHaveLength(1);
    expect(
      run({ path: "data/reponses/a.md", text: rep("x", "ok", "extra: 1\n") }).errors,
    ).toHaveLength(1);
  });
  it("deux réponses pour la même clé : erreur ; étape différente : permis", () => {
    const a = { path: "data/reponses/a.md", text: rep() };
    expect(run(a, { path: "data/reponses/b.md", text: rep() }).errors[0]).toContain("déjà répondu");
    expect(
      run(a, { path: "data/reponses/b.md", text: rep("x", "ok", "step: s1\n") }).errors,
    ).toEqual([]);
  });
});

describe("checkStudio : séance de départ", () => {
  const dep = (extra = "") =>
    `---\ntitle: Dép\ndepart: true\n${extra}phases:\n  - title: Corps\n    steps:\n      - { id: etape-1, slug: planche, label: E }\n---\n`;
  const errorsOf = (f: StudioFiles) => checkStudio(f).errors;
  it("une seule séance depart, valide", () => {
    expect(errorsOf(withNote(base(), "data/seances/d.md", dep()))).toEqual([]);
  });
  it("deux séances depart", () => {
    const f = withNote(withNote(base(), "data/seances/d.md", dep()), "data/seances/e.md", dep());
    expect(errorsOf(f).join("\n")).toContain("une seule séance « depart »");
  });
  it("depart avec quick ou daily", () => {
    const q = withNote(base(), "data/seances/d.md", dep("quick: true\n"));
    expect(errorsOf(q).join("\n")).toContain("« depart » et « quick »");
    const d = withNote(base(), "data/seances/d.md", dep("daily: true\n"));
    expect(errorsOf(d).join("\n")).toContain("« depart » et « daily »");
  });
  it("depart avec une étape de test", () => {
    const text = dep().replace("slug: planche", "repere: planche");
    const f = withNote(
      withNote(
        base(),
        "data/reperes/planche.md",
        "---\nlabel: P\nkind: nombre\npaliers: [5]\n---\n",
      ),
      "data/seances/d.md",
      text,
    );
    expect(errorsOf(f).join("\n")).toContain("pas d'étape de test");
  });
  it("programme qui la cite", () => {
    const f = withNote(
      withNote(base(), "data/seances/d.md", dep()),
      "data/programmes/p.md",
      programme("d"),
    );
    expect(errorsOf(f).join("\n")).toContain("séance « d » est le bilan de départ");
  });
});

describe("repereUsedBy", () => {
  const repere = "---\nlabel: Mon test\nkind: nombre\npaliers: [5, 10]\n---\n";
  const bilanSeance =
    "---\ntitle: B\nphases:\n  - title: Tests\n    steps:\n      - { id: e-1, label: Marche }\n      - { id: t-1, repere: t, label: Test }\n---\n";
  const withTests =
    "---\nname: P\nstart: 2026-11-30\nweeks: 1\ngoal: g\ntests:\n  - { week: 1, day: lun, repere: t }\nblocks:\n  - weeks: 1\n    days:\n      lun: { items: [{ seance: s }] }\n---\n";

  it("séances et programmes qui citent le repère", () => {
    let f = withNote(base(), "data/reperes/t.md", repere);
    f = withNote(f, "data/seances/b.md", bilanSeance);
    f = withNote(f, "data/programmes/p.md", withTests);
    const { studio } = checkStudio(f);
    expect(repereUsedBy(studio, "t").sort()).toEqual(["b", "p"]);
    expect(repereUsedBy(studio, "autre")).toEqual([]);
  });
});
