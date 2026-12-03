<script setup lang="ts">
import { computed, inject, ref, toRaw, watch, type Ref } from "vue";
import { RouterLink } from "vue-router";
import { CornerDownRight, Pencil, Plus, TriangleAlert } from "@lucide/vue";
import { Button } from "@/components/ui/button";
import { seanceIcon } from "../../lib/seance-icons";
import InvalidNote from "../components/InvalidNote.vue";
import PhonePreview from "../components/PhonePreview.vue";
import StudioPage from "../components/StudioPage.vue";
import type { PhoneTarget } from "../phone";
import { previewSeance } from "../preview";
import { studioClock } from "../programme";
import { libraryGroups, seancePath, seanceSummary, stepCount } from "../seance";
import { useStudioStore } from "../store";
import { errorsFor, stripAccents } from "../text";
import { doseLine, seanceUsage } from "../usage";

/** Séances : liste à gauche (recherche, groupes), détail en lecture de `?s=<slug>` à droite. */
const props = defineProps<{ selected: string | null }>();

const store = useStudioStore();
const studio = computed(() => (store.state ? toRaw(store.state).studio : null));
const bySlug = computed(() => new Map((studio.value?.seances ?? []).map((s) => [s.slug, s])));

// --- Liste ---------------------------------------------------------------------------------

const query = ref("");
const normalize = (s: string): string => stripAccents(s).toLowerCase();
/** Une base reste affichée si une de ses versions courtes répond à la recherche. */
const groups = computed(() => {
  const all = studio.value ? libraryGroups(studio.value) : [];
  const text = normalize(query.value.trim());
  if (text === "") return all;
  const hit = (x: { slug: string; title: string }) =>
    normalize(`${x.title} ${x.slug}`).includes(text);
  return all
    .map((g) => ({
      ...g,
      items: g.items.flatMap((it) => {
        if (hit(it)) return [it];
        const variants = it.variants.filter(hit);
        return variants.length ? [{ ...it, variants }] : [];
      }),
    }))
    .filter((g) => g.items.length > 0);
});
const iconOf = (slug: string) => seanceIcon(bySlug.value.get(slug)?.type);
const errorCount = (slug: string) => errorsFor(store.state?.errors ?? [], seancePath(slug)).length;
const invalid = computed(() =>
  (store.state?.invalid ?? []).filter((i) => i.path.startsWith("data/seances/")),
);
const pick = (slug: string) => ({ name: "studio-seances", query: { s: slug } });
// Posé à la main : l'état actif de `RouterLink` ignore la requête (`?s=`).
const current = (slug: string) => (slug === props.selected ? "true" : undefined);

// --- Détail --------------------------------------------------------------------------------

const seance = computed(() => (props.selected ? bySlug.value.get(props.selected) : undefined));
const usage = computed(() =>
  studio.value && seance.value ? seanceUsage(studio.value, seance.value.slug) : null,
);
const plural = (n: number, word: string) => `${n} ${word}${n > 1 ? "s" : ""}`;
/** Versions courtes de la séance ; pour une version courte, sa base. */
const versions = computed(() =>
  (usage.value?.variants ?? []).flatMap((slug) => {
    const v = bySlug.value.get(slug);
    if (!v) return [];
    const sub = [
      "Version courte",
      v.light ? "proposée par l'imprévu au téléphone" : null,
      plural(stepCount(v), "exercice"),
    ];
    return [{ slug, title: v.title, sub: sub.filter(Boolean).join(" · ") }];
  }),
);
const base = computed(() =>
  seance.value?.variantOf ? bySlug.value.get(seance.value.variantOf) : undefined,
);
const stepDose = (st: { detail?: string; dose?: Parameters<typeof doseLine>[0] }) =>
  st.detail ?? (st.dose ? doseLine(st.dose) : "");
const used = computed(
  () =>
    !!usage.value &&
    usage.value.programme.length + usage.value.changes.length + usage.value.conseils.length > 0,
);

const phoneTarget = inject<Ref<PhoneTarget>>("studioPhoneTarget", ref({ kind: "accueil" }));
// La liste reste montée d'une séance à l'autre : la cible suit la sélection (le layout la remet
// à l'accueil à chaque changement d'adresse, avant ce `watch`).
watch(
  () => seance.value?.slug,
  (s) => {
    if (s) phoneTarget.value = { kind: "seance", slug: s };
  },
  { immediate: true },
);
const preview = computed(() =>
  studio.value && seance.value
    ? previewSeance(studio.value, seance.value, studioClock.today(), store.state?.errors)
    : undefined,
);

const h2 = "text-lg font-semibold";
const lab = "w-28 shrink-0 font-semibold text-muted-foreground";
const mark =
  "inline-flex items-center gap-1 rounded-sm border border-current px-1.5 text-xs font-semibold";
const row =
  "flex items-center gap-3 rounded-md p-2 hover:bg-surface-2 aria-[current=true]:bg-select aria-[current=true]:text-select-foreground";
</script>

<template>
  <div class="grid grid-cols-[20rem_minmax(0,1fr)] items-start">
    <nav
      aria-label="Séances"
      class="sticky top-14 flex h-[calc(100dvh-3.5rem)] flex-col gap-3 overflow-auto border-r border-border p-4"
    >
      <input
        v-model="query"
        type="search"
        aria-label="Chercher une séance"
        placeholder="Chercher une séance"
        class="h-9 w-full rounded-md border border-border bg-background px-2 text-sm"
      />
      <p v-if="!store.state" class="text-sm text-muted-foreground">Chargement…</p>
      <p v-else-if="groups.length === 0" class="text-sm text-muted-foreground">Aucune séance.</p>
      <section
        v-for="g in groups"
        :key="g.title"
        data-testid="group"
        :data-group="g.title"
        class="flex flex-col gap-0.5"
      >
        <h2 class="px-2 pt-2 text-sm font-semibold text-muted-foreground">{{ g.title }}</h2>
        <ul class="flex flex-col gap-0.5">
          <li v-for="it in g.items" :key="it.slug" data-testid="item" class="flex flex-col gap-0.5">
            <RouterLink :to="pick(it.slug)" :aria-current="current(it.slug)" :class="row">
              <component :is="iconOf(it.slug)" class="size-5 shrink-0" aria-hidden="true" />
              <span class="flex min-w-0 flex-col gap-0.5">
                <span class="truncate font-semibold">{{ it.title }}</span>
                <span class="text-sm opacity-80">{{ it.sub }}</span>
                <span v-if="errorCount(it.slug)" :class="[mark, 'self-start']">
                  {{ errorCount(it.slug) }} erreur(s)
                </span>
              </span>
            </RouterLink>
            <RouterLink
              v-for="v in it.variants"
              :key="v.slug"
              :to="pick(v.slug)"
              :aria-current="current(v.slug)"
              data-testid="variant"
              :class="[row, 'pl-6']"
            >
              <CornerDownRight class="size-4 shrink-0" aria-hidden="true" />
              <span class="flex min-w-0 flex-col gap-0.5">
                <span class="truncate font-semibold">{{ v.title }}</span>
                <span class="text-sm opacity-80">{{ v.sub }}</span>
                <span v-if="errorCount(v.slug)" :class="[mark, 'self-start']">
                  {{ errorCount(v.slug) }} erreur(s)
                </span>
              </span>
            </RouterLink>
          </li>
        </ul>
      </section>
      <RouterLink
        to="/studio/seances/_nouvelle"
        class="inline-flex min-h-9 items-center gap-1.5 self-start rounded-md px-2 text-sm font-semibold underline-offset-4 hover:underline"
      >
        <Plus class="size-4" aria-hidden="true" />Nouvelle séance
      </RouterLink>

      <template v-if="invalid.length && store.state">
        <h2 class="font-semibold">Notes invalides</h2>
        <InvalidNote v-for="n in invalid" :key="n.path" :note="n" :root="store.state.root" />
      </template>
    </nav>

    <StudioPage
      v-if="seance && usage"
      :crumbs="[{ label: 'Séances', to: '/studio/seances' }, { label: seance.title }]"
      :title="seance.title"
      :summary="seanceSummary(seance)"
    >
      <section class="flex flex-col gap-2" aria-labelledby="sd-versions">
        <h2 id="sd-versions" :class="h2">Versions</h2>
        <div data-testid="versions" class="flex flex-col gap-1">
          <RouterLink
            v-for="v in versions"
            :key="v.slug"
            :to="pick(v.slug)"
            class="flex items-center gap-3 rounded-md p-2 hover:bg-surface-2"
          >
            <CornerDownRight class="size-4 shrink-0" aria-hidden="true" />
            <span class="flex flex-col">
              <span class="font-semibold">{{ v.title }}</span>
              <span class="text-sm text-muted-foreground">{{ v.sub }}</span>
            </span>
          </RouterLink>
          <p v-if="base" class="text-sm">
            Version courte de
            <RouterLink :to="pick(base.slug)" class="font-semibold underline underline-offset-4">
              {{ base.title }}
            </RouterLink>
          </p>
          <p v-else-if="versions.length === 0" class="text-sm text-muted-foreground">
            Aucune version courte.
          </p>
        </div>
      </section>

      <section class="flex flex-col gap-2" aria-labelledby="sd-exos">
        <h2 id="sd-exos" :class="h2">Exercices</h2>
        <div data-testid="exercices" class="flex flex-col gap-4">
          <div v-for="(p, pi) in seance.phases" :key="pi" class="flex flex-col gap-1">
            <h3 class="text-sm font-semibold text-muted-foreground">{{ p.title }}</h3>
            <dl class="grid max-w-[60ch] grid-cols-[minmax(0,1fr)_auto] gap-x-6 gap-y-1">
              <template v-for="st in p.steps" :key="st.id">
                <dt class="flex flex-wrap items-center gap-2">
                  {{ st.label }}
                  <span v-if="st.status === 'caution'" :class="[mark, 'text-state-caution']">
                    <TriangleAlert class="size-3.5" aria-hidden="true" />prudence
                  </span>
                  <span v-else-if="st.status === 'paused'" :class="mark">en pause</span>
                </dt>
                <dd class="text-muted-foreground">{{ stepDose(st) }}</dd>
              </template>
            </dl>
          </div>
        </div>
      </section>

      <section class="flex flex-col gap-2" aria-labelledby="sd-usage">
        <h2 id="sd-usage" :class="h2">Utilisée dans</h2>
        <ul v-if="used" data-testid="usage" class="flex flex-col gap-1">
          <li v-for="p in usage.programme" :key="`p-${p.slug}`" class="flex gap-3">
            <span :class="lab">Programme</span>
            <span>
              <RouterLink
                :to="`/studio/programmes/${p.slug}`"
                class="font-semibold underline underline-offset-4"
              >
                {{ p.name }}</RouterLink
              >
              : {{ p.text }}
            </span>
          </li>
          <li v-for="c in usage.changes" :key="`c-${c.programme}-${c.text}`" class="flex gap-3">
            <span :class="lab">Changement</span><span>{{ c.text }}</span>
          </li>
          <li v-for="c in usage.conseils" :key="`k-${c.slug}`" class="flex gap-3">
            <span :class="lab">Conseil</span>
            <span
              >« {{ c.text }} » <span class="text-muted-foreground">· {{ c.source }}</span></span
            >
          </li>
        </ul>
        <p v-else data-testid="usage" class="text-muted-foreground">Utilisée nulle part.</p>
      </section>

      <div class="flex flex-wrap gap-2">
        <Button as-child variant="default">
          <RouterLink :to="`/studio/seances/${seance.slug}`">
            <Pencil aria-hidden="true" />Modifier la séance
          </RouterLink>
        </Button>
        <Button as-child variant="outline">
          <RouterLink :to="{ path: '/studio/seances/_nouvelle', query: { depuis: seance.slug } }">
            Dupliquer
          </RouterLink>
        </Button>
      </div>

      <template #aside>
        <div class="p-6">
          <PhonePreview :seance="preview" :target="phoneTarget" />
        </div>
      </template>
    </StudioPage>
    <p v-else-if="selected && store.state" class="p-6 text-muted-foreground">
      Séance « {{ selected }} » introuvable.
    </p>
    <p v-else class="p-6 text-muted-foreground">Choisir une séance dans la liste.</p>
  </div>
</template>
