import { computed, ref } from "vue";
import { defineStore } from "pinia";

export type Side = "left" | "right";
export type ColumnPrefs = {
  left: number;
  right: number;
  leftHidden: boolean;
  rightHidden: boolean;
};
export type FittedColumns = {
  left: number;
  right: number;
  centre: number;
  /** La colonne ne tient pas à côté du centre : elle s'ouvre par-dessus. */
  leftOver: boolean;
  rightOver: boolean;
};

export const COLUMN_LIMITS: Record<Side, { start: number; min: number; max: number }> = {
  left: { start: 288, min: 220, max: 420 },
  right: { start: 372, min: 264, max: 640 },
};
export const CENTRE_MIN = 620;
/** Bande laissée par une colonne masquée. */
export const STRIP = 40;
/** À partir de cette largeur de centre, une rangée d'exercice tient sur une ligne. */
export const ONE_LINE_CENTRE = 760;
const KEY = "studio-colonnes";

export const DEFAULT_COLUMNS: ColumnPrefs = {
  left: COLUMN_LIMITS.left.start,
  right: COLUMN_LIMITS.right.start,
  leftHidden: false,
  rightHidden: false,
};

export const clampColumn = (side: Side, width: number): number =>
  Math.min(COLUMN_LIMITS[side].max, Math.max(COLUMN_LIMITS[side].min, Math.round(width)));

/**
 * Largeurs réelles pour une fenêtre : le centre garde ses 620 px. Trop étroit, la droite puis la
 * gauche se resserrent jusqu'à leur minimum, puis passent par-dessus (droite d'abord).
 */
export function fitColumns(total: number, prefs: ColumnPrefs): FittedColumns {
  const room = total - CENTRE_MIN;
  const wish = (side: Side) => (prefs[`${side}Hidden`] ? STRIP : clampColumn(side, prefs[side]));
  const least = (side: Side) => (prefs[`${side}Hidden`] ? STRIP : COLUMN_LIMITS[side].min);
  const fit = (leftOver: boolean, rightOver: boolean): FittedColumns => {
    const minLeft = leftOver ? STRIP : least("left");
    const right = rightOver
      ? STRIP
      : Math.max(least("right"), Math.min(wish("right"), room - (leftOver ? STRIP : wish("left"))));
    const left = leftOver ? STRIP : Math.max(minLeft, Math.min(wish("left"), room - right));
    return { left, right, centre: total - left - right, leftOver, rightOver };
  };
  if (least("left") + least("right") <= room) return fit(false, false);
  if (least("left") + STRIP <= room) return fit(false, true);
  return fit(true, true);
}

/** Préférences lues : illisibles ou hors bornes, retour aux valeurs par défaut. */
export function readColumns(raw: string | null): ColumnPrefs {
  try {
    const v = JSON.parse(raw ?? "null") as Partial<Record<keyof ColumnPrefs, unknown>> | null;
    const width = (side: Side) =>
      typeof v?.[side] === "number" && Number.isFinite(v[side])
        ? clampColumn(side, v[side])
        : COLUMN_LIMITS[side].start;
    return {
      left: width("left"),
      right: width("right"),
      leftHidden: v?.leftHidden === true,
      rightHidden: v?.rightHidden === true,
    };
  } catch {
    return { ...DEFAULT_COLUMNS };
  }
}

function stored(): string | null {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

/** Panneaux de la colonne de droite : le travail en cours, les références, la discussion. */
export type RightTab = "work" | "refs" | "claude";

/** Colonnes communes aux trois entrées du studio, retenues sur cet ordinateur. */
export const useColumns = defineStore("studio-columns", () => {
  const prefs = ref<ColumnPrefs>(readColumns(stored()));
  const total = ref(1440);
  /** Colonne ouverte par-dessus le centre (fenêtre étroite), jamais retenue. */
  const over = ref<Record<Side, boolean>>({ left: false, right: false });
  /** Droite ouverte par « Remplacer » : elle se remasque ensuite. */
  const lent = ref(false);
  const tab = ref<RightTab>("work");

  const fitted = computed(() =>
    fitColumns(total.value, {
      ...prefs.value,
      rightHidden: prefs.value.rightHidden && !lent.value,
    }),
  );
  const oneLine = computed(() => fitted.value.centre >= ONE_LINE_CENTRE);
  const isOver = (side: Side): boolean => fitted.value[`${side}Over`];
  const shown = (side: Side): boolean =>
    isOver(side)
      ? over.value[side]
      : !prefs.value[`${side}Hidden`] || (side === "right" && lent.value);

  function persist(): void {
    try {
      localStorage.setItem(KEY, JSON.stringify(prefs.value));
    } catch {
      // Stockage refusé : la largeur vaut pour cette fenêtre.
    }
  }

  /** Largeur maximale en ce moment : le centre garde ses 620 px. */
  const maxOf = (side: Side): number =>
    Math.min(
      COLUMN_LIMITS[side].max,
      Math.max(COLUMN_LIMITS[side].min, fitted.value[side] + fitted.value.centre - CENTRE_MIN),
    );

  function resize(side: Side, width: number): void {
    const next = Math.min(maxOf(side), clampColumn(side, width));
    prefs.value = { ...prefs.value, [side]: next };
    persist();
  }
  const reset = (side: Side): void => resize(side, COLUMN_LIMITS[side].start);

  function toggle(side: Side): void {
    if (isOver(side)) {
      over.value = { ...over.value, [side]: !over.value[side] };
      return;
    }
    const hide = shown(side);
    if (side === "right") lent.value = false;
    prefs.value = { ...prefs.value, [`${side}Hidden`]: hide };
    persist();
  }

  /** Ouvre la droite le temps d'un choix, sans changer la préférence. */
  function lendRight(): void {
    tab.value = "work";
    if (shown("right")) return;
    lent.value = true;
    if (isOver("right")) over.value = { ...over.value, right: true };
  }
  function giveBackRight(): void {
    if (!lent.value) return;
    lent.value = false;
    over.value = { ...over.value, right: false };
  }

  /** Ouvre un panneau de droite, colonne comprise. */
  function openTab(next: RightTab): void {
    tab.value = next;
    if (!shown("right")) toggle("right");
  }

  return {
    prefs,
    tab,
    openTab,
    total,
    fitted,
    oneLine,
    isOver,
    shown,
    maxOf,
    resize,
    reset,
    toggle,
    lendRight,
    giveBackRight,
  };
});
