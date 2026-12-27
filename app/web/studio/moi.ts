import { computed, reactive, ref, shallowRef, toRaw } from "vue";
import { defineStore } from "pinia";
import { itemLabel, type Item, type Materiel } from "../../domain/materiel";
import type { Objectif } from "../../domain/profil";
import { EQUIPMENT, NEEDS } from "../../domain/schema";
import { slugify } from "../../domain/studio-edit";
import {
  getProfilNote,
  saveProfilNote,
  type ApiResult,
  type MaterielNote,
  type ObjectifsNote,
  type ProfilName,
  type ProfilNote,
  type SaveProfilRequest,
  type TextNote,
} from "./api";
import { referencePath } from "./repere";
import { useSeanceDrafts } from "./seance-drafts";
import { useStudioStore } from "./store";

export type TextName = Exclude<ProfilName, "materiel" | "objectifs">;

/** Notes du profil qu'un formulaire modifie ; les autres se lisent, l'appli ne les écrit pas. */
export type FormName = "materiel" | "objectifs";
const FORMS: FormName[] = ["objectifs", "materiel"];
const isForm = (name: ProfilName): name is FormName => FORMS.some((f) => f === name);

type MoiItem = { to: string; label: string; note?: FormName };
/** Pages à liste de gauche : ce que je vise, et mes consignes. */
export const MOI_GROUPS: { title: string; items: MoiItem[] }[] = [
  {
    title: "Ce que je vise",
    items: [
      { to: "/studio/objectifs/modifier", label: "Objectifs", note: "objectifs" },
      { to: "/studio/tests", label: "Tests" },
    ],
  },
  { title: "Pour les séances", items: [{ to: "/studio/conseils", label: "Mes consignes" }] },
];

export const ITEMS: { id: Item; label: string }[] = [...EQUIPMENT, ...NEEDS].map((id) => {
  const label = itemLabel(id);
  return { id, label: label[0]!.toUpperCase() + label.slice(1) };
});

export type MaterielDraft = { interieur: Item[]; exterieur: Item[]; body: string };
/** `id` nul : objectif nouveau, son identifiant vient du texte à l'enregistrement. */
export type ObjectifRow = {
  key: number;
  id: string | null;
  texte: string;
  /** Écrit dans la note, pas à l'écran : gardé tel quel à l'enregistrement. */
  court?: string;
  prioritaire: boolean;
  indicateur: string;
};
export type ObjectifsDraft = { rows: ObjectifRow[]; body: string };
let lastKey = 0;
/** Nom d'un objectif là où la place manque. */
export const shortName = (r: ObjectifRow): string => r.court ?? r.texte.trim();
/** Les objectifs d'un plan, nommés comme dans Profil ; `rows` nul = profil pas encore lu. */
export const namedGoals = <T extends { id: string }>(
  goals: readonly T[],
  rows: readonly ObjectifRow[] | null,
): (T & { name: string })[] =>
  goals.flatMap((g) => {
    const row = rows?.find((r) => r.id === g.id);
    // Parti du profil : gardé dans la note, sans rien montrer.
    if (rows && !row) return [];
    return { ...g, name: (row && shortName(row)) || g.id.replaceAll("-", " ") };
  });
export const newRow = (): ObjectifRow => ({
  key: ++lastKey,
  id: null,
  texte: "",
  prioritaire: false,
  indicateur: "",
});
const rowsOf = (list: readonly Objectif[]): ObjectifRow[] =>
  list.map((o) => ({
    key: ++lastKey,
    id: o.id,
    texte: o.texte,
    ...(o.court && { court: o.court }),
    prioritaire: o.rang === "prioritaire",
    indicateur: o.indicateur ?? "",
  }));

/** Lignes → objectifs ; un identifiant déjà pris, même par un objectif retiré, ne resert pas. */
export function objectifsOf(rows: readonly ObjectifRow[], before: readonly Objectif[]): Objectif[] {
  const taken = new Set([...before.map((o) => o.id), ...rows.flatMap((r) => r.id ?? [])]);
  const fresh = (texte: string): string => {
    const base = slugify(texte).slice(0, 48).replace(/-+$/, "") || "objectif";
    let id = base;
    for (let n = 2; taken.has(id); n++) id = `${base}-${n}`;
    taken.add(id);
    return id;
  };
  return rows.map((r) => {
    // Ce que le formulaire ne montre pas (étapes, méthode, exercices…) reste tel quel.
    const { court: _c, indicateur: _i, ...kept } = before.find((o) => o.id === r.id) ?? {};
    return {
      ...kept,
      id: r.id ?? fresh(r.texte),
      texte: r.texte.trim(),
      ...(r.court && { court: r.court }),
      rang: r.prioritaire ? "prioritaire" : "general",
      ...(r.indicateur.trim() ? { indicateur: r.indicateur.trim() } : {}),
    };
  });
}

/** À la lecture : prioritaires puis généraux, chacun dans l'ordre de la note. */
export const groupRows = (rows: readonly ObjectifRow[]) =>
  [
    { title: "Prioritaires", rows: rows.filter((r) => r.prioritaire) },
    { title: "Généraux", rows: rows.filter((r) => !r.prioritaire) },
  ].filter((g) => g.rows.length > 0);

/** Échange avec le voisin du même groupe : celui qu'on voit au-dessus ou au-dessous. */
export function moveInGroup(rows: readonly ObjectifRow[], key: number, by: -1 | 1): ObjectifRow[] {
  const next = [...rows];
  const from = next.findIndex((r) => r.key === key);
  const group = next.filter((r) => r.prioritaire === next[from]?.prioritaire);
  const other = group[group.findIndex((r) => r.key === key) + by];
  if (other) {
    const to = next.indexOf(other);
    [next[from], next[to]] = [other, next[from]!];
  }
  return next;
}

const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);

export type MoiError = { text: string; propositions?: string[] };

/** Notes du profil : relues à l'ouverture, brouillons en mémoire (jamais dans le navigateur). */
export const useMoi = defineStore("studio-moi", () => {
  const store = useStudioStore();
  const toasts = useSeanceDrafts();
  const notes = shallowRef<Partial<Record<ProfilName, ProfilNote>>>({});
  const materiel = ref<MaterielDraft | null>(null);
  const objectifs = ref<ObjectifsDraft | null>(null);
  /** Objectif touché en dernier : la droite montre ses tests. */
  const touched = ref<number | null>(null);
  const errors = reactive<Partial<Record<ProfilName, MoiError>>>({});
  const conflicts = reactive<Partial<Record<ProfilName, boolean>>>({});
  const saving = ref(false);

  const materielNote = computed(() => notes.value.materiel as MaterielNote | undefined);
  const objectifsNote = computed(() => notes.value.objectifs as ObjectifsNote | undefined);
  const textNote = (name: TextName) => notes.value[name] as TextNote | undefined;

  const materielOf = (n: MaterielNote): MaterielDraft => ({
    interieur: [...(n.data?.interieur ?? [])],
    exterieur: [...(n.data?.exterieur ?? [])],
    body: n.body,
  });
  /** Dans l'ordre de la liste : cocher puis décocher ne laisse pas de trace. */
  const sorted = (d: MaterielDraft) => ({
    interieur: ITEMS.filter((i) => d.interieur.includes(i.id)).map((i) => i.id),
    exterieur: ITEMS.filter((i) => d.exterieur.includes(i.id)).map((i) => i.id),
    body: d.body,
  });
  const before = computed(() => objectifsNote.value?.data?.objectifs ?? []);

  function isDirty(name: FormName): boolean {
    if (name === "materiel") {
      const n = materielNote.value;
      return !!n && !!materiel.value && !same(sorted(materielOf(n)), sorted(materiel.value));
    }
    const d = objectifs.value;
    if (!d || !objectifsNote.value) return false;
    return (
      d.body !== objectifsNote.value.body ||
      !same(objectifsOf(d.rows, before.value), objectifsOf(rowsOf(before.value), before.value))
    );
  }
  const dirty = computed(() => FORMS.filter(isDirty));

  /** La note du disque remplace le brouillon. */
  function fill(note: ProfilNote): void {
    const name = note.name;
    notes.value = { ...notes.value, [name]: note };
    delete errors[name];
    delete conflicts[name];
    if (name === "materiel") materiel.value = materielOf(note as MaterielNote);
    else if (name === "objectifs") {
      const n = note as ObjectifsNote;
      objectifs.value = { rows: rowsOf(n.data?.objectifs ?? []), body: n.body };
      touched.value = null;
    }
  }

  async function load(name: ProfilName, force = false): Promise<void> {
    const res = await getProfilNote(name);
    if (!res.ok) {
      errors[name] = { text: res.error };
      return;
    }
    const old = notes.value[name];
    const changed = isForm(name) && isDirty(name);
    if (!force && old && old.version === res.data.version) {
      // Même note : ce qui est ouvert reste ouvert, une ancienne erreur de lecture s'efface.
      if (!changed) delete errors[name];
      return;
    }
    if (!force && changed) conflicts[name] = true;
    else fill(res.data);
  }

  /** Tests qui suivent un objectif. */
  const followers = (id: string | null) =>
    id === null ? [] : (store.state?.studio.reperes ?? []).filter((r) => r.objectifs?.includes(id));

  function request(name: FormName): SaveProfilRequest | null {
    const version = notes.value[name]?.version ?? null;
    if (name === "materiel") {
      if (!materiel.value) return null;
      const { body, ...data } = sorted(toRaw(materiel.value));
      return { version, data, body };
    }
    if (!objectifs.value) return null;
    const next = objectifsOf(objectifs.value.rows, before.value);
    const gone = before.value.filter((o) => !next.some((n) => n.id === o.id));
    const paths = gone.flatMap((o) => followers(o.id).map((r) => referencePath(r.slug)));
    const bases = Object.fromEntries(paths.map((p) => [p, store.version(p) ?? ""]));
    return { version, data: { objectifs: next }, body: objectifs.value.body, bases };
  }

  const draftText = (name: FormName): string =>
    JSON.stringify(name === "materiel" ? materiel.value : objectifs.value);
  /** Saisi pendant l'enregistrement : le brouillon reste, posé sur la note qui vient d'être écrite. */
  function follow(note: ProfilNote, sent: readonly number[]): void {
    notes.value = { ...notes.value, [note.name]: note };
    if (note.name !== "objectifs" || !objectifs.value) return;
    const written = (note as ObjectifsNote).data?.objectifs ?? [];
    for (const row of objectifs.value.rows) row.id ??= written[sent.indexOf(row.key)]?.id ?? null;
  }

  async function save(name: FormName, toast: string): Promise<boolean> {
    const req = saving.value || conflicts[name] ? null : request(name);
    if (!req) return false;
    saving.value = true;
    delete errors[name];
    const sent = name === "objectifs" ? toRaw(objectifs.value)!.rows.map((r) => r.key) : [];
    const was = draftText(name);
    let res: ApiResult<{ note: ProfilNote; state: NonNullable<typeof store.state> }>;
    try {
      res = await saveProfilNote(name, req);
    } finally {
      saving.value = false;
    }
    if (!res.ok) {
      if (res.status === 409 && !res.usedBy) conflicts[name] = true;
      else if (res.status === 409) {
        // Un test a changé depuis : relire l'état, l'utilisateur enregistre à nouveau.
        await store.load();
        errors[name] = { text: `${res.error} Relu : enregistre à nouveau.` };
      } else errors[name] = { text: res.error, propositions: res.propositions };
      return false;
    }
    store.apply(res.data.state);
    if (draftText(name) === was) fill(res.data.note);
    else follow(res.data.note, sent);
    toasts.notify(toast);
    return true;
  }

  return {
    notes,
    materiel,
    materielNote,
    objectifs,
    objectifsNote,
    touched,
    errors,
    conflicts,
    saving,
    dirty,
    isDirty,
    textNote,
    followers,
    load,
    save,
    cancel: (name: FormName) => {
      const note = notes.value[name];
      if (note) fill(note);
    },
  };
});

/** Matériel du brouillon, avec les séances dehors telles qu'écrites. */
export const draftMateriel = (d: MaterielDraft, dehors: readonly string[]): Materiel => ({
  interieur: [...d.interieur],
  exterieur: [...d.exterieur],
  dehors: [...dehors],
});
