<script setup lang="ts">
import { computed, reactive, ref } from "vue";
import { ChevronDown, Plus, Trash2 } from "@lucide/vue";
import {
  addLine,
  type EndroitNote,
  type Fiche,
  lineOfEndroit,
  type MomentKind,
} from "../../../../domain/fiche";
import { noteState, type SpotNote } from "../../../../domain/endroit-notes";
import { FAMILY_NAME, familyOf } from "../../../../domain/fiche-history";
import type { ProfilPane } from "../../profil-pane";
import { painWord } from "../../../../domain/pain";
import { type Trend, TREND_TEXT, TRENDS } from "../../../../domain/trend";
import PainScale from "../../../components/PainScale.vue";
import { nearDate, num, spotWhen, tidy } from "../../profil-text";
import type { EditFiche } from "../../useFiche";
import BodyMarks from "./BodyMarks.vue";
import Field from "./Field.vue";

/** Champs d'un volet du profil. Chaque changement passe par `edit`, qui sait revenir en arrière. */
const props = defineProps<{
  pane: ProfilPane;
  fiche: Fiche;
  edit: EditFiche;
  today: string;
  /** Pesées notées sur le téléphone : elles se corrigent là-bas. */
  phone: { date: string; kg: number }[];
  /** La note d'avant, pour dire mieux ou moins bien. */
  previous?: SpotNote;
}>();

type Fact = "quotidien" | "maintenant";
const fact = (key: Fact, field: "valeur" | "detail", v: string) =>
  props.edit((f) => {
    f[key] = { ...(f[key] ?? { valeur: "" }), [field]: v };
  });

const byDate = computed(() =>
  props.fiche.pesees
    .map((p, index) => ({ ...p, index }))
    .sort((a, b) => (b.date ?? "").localeCompare(a.date ?? "")),
);
const fresh = reactive<{ date: string | undefined; kg: number | undefined }>({
  date: props.today,
  kg: undefined,
});
const round = ref(0);
/** Une pesée par jour : la même date corrige la pesée déjà notée. */
function addWeight(): void {
  const { date, kg } = fresh;
  if (!date || !kg) return;
  props.edit((f) => {
    const same = f.pesees.find((p) => p.date === date);
    if (same) same.kg = kg;
    else f.pesees.push({ date, kg });
  });
  Object.assign(fresh, { date: props.today, kg: undefined });
  round.value++;
}
/** « Enregistrer » garde aussi une pesée écrite mais pas encore ajoutée. */
defineExpose({ commit: () => props.pane.kind === "poids" && addWeight() });

const endroit = computed(() => {
  const p = props.pane;
  return p.kind === "endroit" ? props.fiche.endroits.find((e) => e.id === p.id) : undefined;
});
function editSpot(field: "titre" | "plan" | "precision", v: string): void {
  const id = endroit.value?.id;
  props.edit((f) => {
    const e = f.endroits.find((x) => x.id === id);
    if (e) e[field] = v;
  });
}

const spotNote = computed(() => {
  const p = props.pane;
  if (p.kind !== "note") return undefined;
  const e = props.fiche.endroits.find((x) => x.id === p.endroit);
  const note = e?.notes[p.index];
  return note && { endroit: e.titre, note };
});
function editNote(change: Partial<EndroitNote>): void {
  const p = props.pane;
  if (p.kind !== "note") return;
  props.edit((f) => {
    const n = f.endroits.find((e) => e.id === p.endroit)?.notes[p.index];
    if (n) Object.assign(n, change);
  });
}
const several = ref(!!spotNote.value?.note.au);
const intensity = computed(() => spotNote.value?.note.intensite);
const pickTrend = (t: Trend) =>
  editNote({ tendance: spotNote.value?.note.tendance === t ? undefined : t });

const NEAR = 14;
function point(p: { face: "face" | "dos"; x: number; y: number }): void {
  const id = endroit.value?.id;
  props.edit((f) => {
    const list = f.endroits.find((x) => x.id === id)?.points;
    if (!list) return;
    const at = list.findIndex((q) => q.face === p.face && Math.hypot(q.x - p.x, q.y - p.y) < NEAR);
    if (at < 0) list.push(p);
    else list.splice(at, 1);
  });
}

const visit = computed(() => props.fiche.rendezvous);
function editVisit(field: "titre" | "date" | "apporter" | "demander", v: string | string[]): void {
  props.edit((f) => {
    f.rendezvous = {
      ...(f.rendezvous ?? { titre: "", date: "", apporter: [], demander: [] }),
      [field]: v,
    };
  });
}

const avis = computed(() => {
  const p = props.pane;
  return p.kind === "avis" ? props.fiche.avis.find((a) => a.id === p.id) : undefined;
});
function editAvis(
  field: "titre" | "qui" | "date" | "extraits" | "endroits" | "texte",
  v: string | string[],
): void {
  const id = avis.value?.id;
  props.edit((f) => {
    const a = f.avis.find((x) => x.id === id);
    if (a) Object.assign(a, { [field]: v });
  });
}
const toggled = (list: readonly string[], id: string): string[] =>
  list.includes(id) ? list.filter((x) => x !== id) : [...list, id];

const at = computed(() => (props.pane.kind === "moment" ? props.pane.index : -1));
const moment = computed(() => props.fiche.historique.moments[at.value]);
const family = computed(() => (moment.value ? familyOf(moment.value.sorte) : "activite"));
const KINDS: [MomentKind, string][] = [
  ["fait", "Activité faite"],
  ["partie", "Activité, en partie ou pas sûr"],
  ["suspendu", "Activité faite puis arrêtée"],
  ["arret", "Arrêt d'une activité"],
  ["gene", "Gêne"],
  ["soin", "Rendez-vous ou examen"],
  ["soin-sans-mois", "Rendez-vous, mois non noté"],
];
function editMoment(field: string, v: unknown): void {
  const i = at.value;
  props.edit((f) => {
    const m = f.historique.moments[i];
    if (m) Object.assign(m, { [field]: v });
  });
}
/** Un moment d'un mois se déplace d'un seul geste : la fin suit le début. */
function editFrom(v: string | undefined): void {
  const i = at.value;
  props.edit((f) => {
    const m = f.historique.moments[i];
    if (!m) return;
    if (v && (m.au === m.du || m.au < v)) m.au = v;
    m.du = v as string;
  });
}
function editKind(e: Event): void {
  const sorte = (e.target as HTMLSelectElement).value as MomentKind;
  const i = at.value;
  props.edit((f) => {
    const m = f.historique.moments[i];
    if (!m) return;
    const before = familyOf(m.sorte);
    const now = familyOf(sorte);
    m.sorte = sorte;
    if (now === before) return;
    m.lignes = [];
    if (now === "soin")
      m.lignes = [
        f.historique.lignes.find((l) => l.famille === "soin")?.id ??
          addLine(f, "soin", "Rendez-vous, examens"),
      ];
    else {
      delete m.avis;
      delete m.nombre;
    }
  });
}
/** Lignes de la frise où poser le moment ; un endroit sans ligne en reçoit une si on le coche. */
const lines = computed(() => {
  const own = props.fiche.historique.lignes.filter((l) => l.famille === family.value);
  const spots =
    family.value === "gene"
      ? props.fiche.endroits.filter((e) => e.titre && !own.some((l) => l.endroit === e.id))
      : [];
  return [
    ...own.map((l) => ({ id: l.id, name: l.nom, spot: false })),
    ...spots.map((e) => ({ id: e.id, name: e.titre, spot: true })),
  ];
});
function toggleLine(l: { id: string; spot: boolean }): void {
  const i = at.value;
  props.edit((f) => {
    const m = f.historique.moments[i];
    if (m) m.lignes = toggled(m.lignes, l.spot ? lineOfEndroit(f, l.id) : l.id);
  });
}
const other = ref("");
function addOther(): void {
  const name = other.value.trim();
  if (!name) return;
  const i = at.value;
  props.edit((f) => {
    f.historique.moments[i]?.lignes.push(addLine(f, "activite", name));
  });
  other.value = "";
}
</script>

<template>
  <div v-if="pane.kind === 'toi'" class="form">
    <Field
      label="Né·e le"
      kind="date"
      :value="fiche.naissance"
      @change="(v: string) => edit((f) => (f.naissance = v))"
    />
    <Field
      label="Taille, en cm"
      kind="number"
      :value="fiche.taille"
      @change="(v?: number) => edit((f) => (f.taille = v && Math.round(v)))"
    />
    <Field
      label="Tous les jours"
      :value="fiche.quotidien?.valeur"
      :required="!!fiche.quotidien?.detail"
      @change="(v: string) => fact('quotidien', 'valeur', v)"
    />
    <Field
      label="Précision"
      :value="fiche.quotidien?.detail"
      @change="(v: string) => fact('quotidien', 'detail', v)"
    />
    <Field
      label="Aujourd'hui"
      :value="fiche.maintenant?.valeur"
      :required="!!fiche.maintenant?.detail"
      @change="(v: string) => fact('maintenant', 'valeur', v)"
    />
    <Field
      label="Précision"
      :value="fiche.maintenant?.detail"
      @change="(v: string) => fact('maintenant', 'detail', v)"
    />
  </div>

  <div v-else-if="pane.kind === 'poids'" class="form">
    <form :key="round" class="weigh" data-testid="weigh-new" @submit.prevent="addWeight">
      <Field label="Le" kind="date" :value="fresh.date" @change="(v: string) => (fresh.date = v)" />
      <span data-first
        ><Field
          label="Poids, en kg"
          kind="number"
          :value="fresh.kg"
          @change="(v: number) => (fresh.kg = v)"
      /></span>
      <button type="submit" class="pill"><Plus aria-hidden="true" />Ajouter</button>
    </form>
    <template v-if="byDate.length">
      <h3>Déjà notées</h3>
      <div v-for="p in byDate" :key="p.index" class="weigh" data-testid="weigh">
        <Field
          label="Le"
          kind="date"
          required
          :value="p.date"
          @change="(v: string) => edit((f) => (f.pesees[p.index]!.date = v))"
        />
        <Field
          label="Poids, en kg"
          kind="number"
          required
          :value="p.kg"
          @change="(v: number) => edit((f) => (f.pesees[p.index]!.kg = v))"
        />
        <button
          type="button"
          class="round quiet"
          aria-label="Supprimer cette pesée"
          title="Supprimer cette pesée"
          @click="edit((f) => f.pesees.splice(p.index, 1))"
        >
          <Trash2 aria-hidden="true" />
        </button>
      </div>
    </template>
    <template v-if="phone.length">
      <h3>Notées sur le téléphone</h3>
      <ul>
        <li v-for="p in phone" :key="p.date">{{ nearDate(p.date, today) }} : {{ num(p.kg) }} kg</li>
      </ul>
    </template>
  </div>

  <div v-else-if="endroit" class="form">
    <span :data-first="endroit.titre ? undefined : ''"
      ><Field
        label="Nom"
        required
        :value="endroit.titre"
        @change="(v: string) => editSpot('titre', v)"
    /></span>
    <Field
      label="Dans le plan"
      kind="long"
      :value="endroit.plan"
      @change="(v: string) => editSpot('plan', v)"
    />
    <Field
      label="En bref"
      kind="long"
      :value="endroit.precision"
      @change="(v: string) => editSpot('precision', v)"
    />
    <fieldset>
      <legend>Sur le corps : touche pour poser un point, touche un point pour l'ôter</legend>
      <BodyMarks :endroits="fiche.endroits" :pose="endroit.id" @point="point" />
    </fieldset>
  </div>

  <div v-else-if="spotNote" class="form">
    <p>{{ spotNote.endroit }}</p>
    <span data-first
      ><Field
        label="Tes mots"
        kind="long"
        :value="spotNote.note.texte"
        @change="(v: string) => editNote({ texte: v })"
    /></span>
    <fieldset>
      <legend>Par rapport à avant</legend>
      <p class="before" data-testid="note-before">
        <template v-if="previous"
          >{{ spotWhen(previous, today) }} :
          {{ tidy([noteState(previous), previous.texte].filter(Boolean).join(" · ")) }}</template
        ><template v-else>Première note.</template>
      </p>
      <div class="trends">
        <button
          v-for="t in TRENDS"
          :key="t"
          type="button"
          :aria-pressed="spotNote.note.tendance === t"
          :data-testid="`trend-${t}`"
          @click="pickTrend(t)"
        >
          {{ TREND_TEXT[t] }}
        </button>
      </div>
    </fieldset>
    <fieldset>
      <legend>Intensité de la douleur</legend>
      <PainScale
        :model-value="typeof intensity === 'number' ? intensity : null"
        :word="typeof intensity === 'string' ? `${painWord(intensity)}, sans chiffre` : undefined"
        @update:model-value="(v) => editNote({ intensite: v ?? undefined })"
      />
    </fieldset>
    <div>
      <div class="pair">
        <Field
          :label="several ? 'Du' : 'Le'"
          kind="date"
          required
          :value="spotNote.note.du"
          @change="(v: string) => editNote({ du: v })"
        />
        <Field
          v-if="several"
          label="Au"
          kind="date"
          :value="spotNote.note.au"
          @change="(v?: string) => editNote({ au: v })"
        />
        <button
          v-else
          type="button"
          class="link"
          data-testid="note-several"
          @click="several = true"
        >
          Sur plusieurs jours
        </button>
      </div>
      <p class="need late" role="alert">
        {{
          spotNote.note.au && spotNote.note.au < spotNote.note.du
            ? "La fin vient avant le début."
            : ""
        }}
      </p>
    </div>
  </div>

  <div v-else-if="pane.kind === 'rdv'" class="form">
    <span :data-first="visit ? undefined : ''"
      ><Field
        label="Avec"
        required
        :value="visit?.titre"
        @change="(v: string) => editVisit('titre', v)"
    /></span>
    <Field
      label="Le"
      kind="date"
      required
      :value="visit?.date"
      @change="(v: string) => editVisit('date', v)"
    />
    <Field
      label="Apporter, une ligne chacun"
      kind="list"
      :value="visit?.apporter ?? []"
      @change="(v: string[]) => editVisit('apporter', v)"
    />
    <Field
      label="Demander, une ligne chacun"
      kind="list"
      :value="visit?.demander ?? []"
      @change="(v: string[]) => editVisit('demander', v)"
    />
  </div>

  <div v-else-if="avis" class="form">
    <span :data-first="avis.titre ? undefined : ''"
      ><Field
        label="Titre"
        required
        :value="avis.titre"
        @change="(v: string) => editAvis('titre', v)"
    /></span>
    <Field label="De qui" required :value="avis.qui" @change="(v: string) => editAvis('qui', v)" />
    <Field
      label="Date, comme affichée"
      required
      :value="avis.date"
      @change="(v: string) => editAvis('date', v)"
    />
    <fieldset v-if="fiche.endroits.length">
      <legend>Concerne</legend>
      <label v-for="e in fiche.endroits" :key="e.id" class="case"
        ><input
          type="checkbox"
          :checked="avis.endroits.includes(e.id)"
          @change="editAvis('endroits', toggled(avis.endroits, e.id))"
        />{{ e.titre }}</label
      >
    </fieldset>
    <Field
      label="Phrases à montrer, une ligne chacune"
      kind="list"
      :value="avis.extraits"
      @change="(v: string[]) => editAvis('extraits', v)"
    />
    <Field
      label="Texte recopié"
      kind="long"
      :value="avis.texte"
      @change="(v: string) => editAvis('texte', v)"
    />
  </div>

  <div v-else-if="moment" class="form">
    <span :data-first="moment.texte ? undefined : ''"
      ><Field
        label="Quoi"
        required
        :value="moment.texte"
        @change="(v: string) => editMoment('texte', v)"
    /></span>
    <label class="field"
      ><span class="field-name">Sorte</span
      ><span class="select"
        ><select :value="moment.sorte" @change="editKind">
          <option v-for="[k, name] in KINDS" :key="k" :value="k">{{ name }}</option></select
        ><ChevronDown aria-hidden="true" /></span
    ></label>
    <Field
      label="Quand, comme affiché"
      required
      :value="moment.quand"
      @change="(v: string) => editMoment('quand', v)"
    />
    <div class="pair">
      <Field label="Du mois" kind="month" required :value="moment.du" @change="editFrom" />
      <Field
        label="Au mois"
        kind="month"
        required
        :value="moment.au"
        @change="(v: string) => editMoment('au', v)"
      />
    </div>
    <p v-if="moment.au && moment.du > moment.au" role="alert" class="need">
      La fin est avant le début.
    </p>
    <fieldset v-if="family !== 'soin'">
      <legend>Sur les lignes : {{ FAMILY_NAME[family] }}</legend>
      <label v-for="l in lines" :key="l.id" class="case"
        ><input
          type="checkbox"
          :checked="!l.spot && moment.lignes.includes(l.id)"
          @change="toggleLine(l)"
        />{{ l.name }}</label
      >
      <form v-if="family === 'activite'" class="other" @submit.prevent="addOther">
        <input
          v-model="other"
          type="text"
          aria-label="Autre activité"
          placeholder="Autre activité"
        />
        <button type="submit" class="pill" :disabled="!other.trim()">
          <Plus aria-hidden="true" />Ajouter
        </button>
      </form>
    </fieldset>
    <template v-else>
      <Field
        label="Combien de fois"
        kind="number"
        :value="moment.nombre"
        @change="(v?: number) => editMoment('nombre', v && Math.max(1, Math.round(v)))"
      />
      <label v-if="fiche.avis.length" class="field"
        ><span class="field-name">Avis à lire</span
        ><span class="select"
          ><select
            :value="moment.avis ?? ''"
            @change="editMoment('avis', ($event.target as HTMLSelectElement).value || undefined)"
          >
            <option value="">Aucun</option>
            <option v-for="a in fiche.avis" :key="a.id" :value="a.id">
              {{ a.titre }}, {{ a.date }}
            </option></select
          ><ChevronDown aria-hidden="true" /></span
      ></label>
    </template>
  </div>
</template>
