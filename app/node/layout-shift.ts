// Mesure des sauts de mise en page : compare, pour une même zone d'écran,
// sa boîte d'un état à l'autre (lot 19a). Fonctions pures, aucun accès à la page.

export type Box = { x: number; y: number; w: number; h: number; font?: number };

export type ShiftSample = {
  combo: string;
  parcours: string;
  state: string;
  boxes: Record<string, Box>;
};

export type StateFlags = {
  posture: boolean;
  vignettes: number;
  chiffre: string | null;
  repos: boolean;
  cote: "G" | "D" | null;
};

export type ShiftRow = {
  combo: string;
  parcours: string;
  element: string;
  states: number;
  absentIn: string[];
  dx: number;
  dy: number;
  dw: number;
  dh: number;
  fonts: number[];
  worst: string | null;
};

const ZONES = ["image", "nom", "info", "chiffre", "pastilles", "bouton", "actions"] as const;

export function stateKey(f: StateFlags): string {
  const image =
    f.vignettes > 0 ? `${f.vignettes} vignettes` : f.posture ? "posture" : "sans posture";
  return [
    image,
    ...(f.chiffre !== null ? [f.chiffre] : []),
    ...(f.repos ? ["repos"] : []),
    ...(f.cote ? [`côté ${f.cote}`] : []),
  ].join(" · ");
}

const present = (b: Box | undefined): b is Box => b !== undefined && b.w > 0 && b.h > 0;

const rank = (element: string): number => {
  const i = (ZONES as readonly string[]).indexOf(element);
  return i === -1 ? ZONES.length : i;
};

const groupSamples = (samples: ShiftSample[]): ShiftSample[][] => {
  const groups = new Map<string, ShiftSample[]>();
  for (const s of samples) {
    const key = `${s.combo}\u0000${s.parcours}`;
    const list = groups.get(key) ?? [];
    if (!list.some((o) => o.state === s.state)) list.push(s);
    groups.set(key, list);
  }
  return [...groups.values()].sort(
    (a, b) => a[0].combo.localeCompare(b[0].combo) || a[0].parcours.localeCompare(b[0].parcours),
  );
};

const rowFor = (group: ShiftSample[], element: string): ShiftRow | null => {
  const seen = group.filter((s) => present(s.boxes[element]));
  if (seen.length === 0) return null;
  const ref = seen[0].boxes[element];
  const fields = [
    ["dx", (b: Box) => b.x],
    ["dy", (b: Box) => b.y],
    ["dw", (b: Box) => b.w],
    ["dh", (b: Box) => b.h],
  ] as const;
  const gaps = { dx: 0, dy: 0, dw: 0, dh: 0 };
  let worst: string | null = null;
  let worstGap = 0;
  for (const s of seen) {
    const b = s.boxes[element];
    const stateMax = Math.max(
      ...fields.map(([name, get]) => {
        const d = Math.abs(Math.round(get(b)) - Math.round(get(ref)));
        gaps[name] = Math.max(gaps[name], d);
        return d;
      }),
    );
    if (stateMax > worstGap) {
      worstGap = stateMax;
      worst = s.state;
    }
  }
  const fonts = [
    ...new Set(
      seen.flatMap((s) => {
        const f = s.boxes[element].font;
        return f === undefined ? [] : [Math.round(f)];
      }),
    ),
  ].sort((a, b) => a - b);
  return {
    combo: group[0].combo,
    parcours: group[0].parcours,
    element,
    states: seen.length,
    absentIn: group.filter((s) => !present(s.boxes[element])).map((s) => s.state),
    ...gaps,
    fonts,
    worst,
  };
};

export function shiftRows(samples: ShiftSample[]): ShiftRow[] {
  return groupSamples(samples).flatMap((group) => {
    const elements = [...new Set(group.flatMap((s) => Object.keys(s.boxes)))].sort(
      (a, b) => rank(a) - rank(b) || a.localeCompare(b),
    );
    return elements.flatMap((e) => {
      const row = rowFor(group, e);
      return row ? [row] : [];
    });
  });
}

const moved = (r: ShiftRow): boolean => r.dx + r.dy + r.dw + r.dh > 0 || r.fonts.length > 1;

/** Nom posé au même endroit, seule la place vide gardée dessous change (bandeau de prudence, lot 28). */
const onlyReserve = (r: ShiftRow): boolean =>
  (r.element === "nom" || r.element === "info") && r.dx + r.dy + r.dw === 0;

/** Parcours dont le gabarit est fixe : toutes les zones suivies comptent (décision du 2026-12-16). */
const FIXED_PARCOURS = ["lecteur"];
/** Ailleurs (départ, saisie, test), les écrans changent de type : seuls bouton et chiffre comptent. */
const FIXED_ELSEWHERE = ["bouton", "chiffre"];

/** Type d'écran d'un état : grille de vignettes, mesure, chrono, ou posture (avec ou sans). */
export function screenType(state: string): string {
  if (/vignettes/.test(state)) return "vignettes";
  if (/mesure/.test(state)) return "mesure";
  if (/chrono/.test(state)) return "chrono";
  return "posture";
}

/**
 * Zones suivies (19d) dont la boîte ou la police change d'un état à l'autre : toutes les zones
 * pour le lecteur ; bouton et chiffre seuls, entre états d'un même type d'écran, ailleurs.
 */
export function shiftViolations(samples: ShiftSample[]): ShiftRow[] {
  const split = samples.map((s) =>
    FIXED_PARCOURS.includes(s.parcours)
      ? s
      : { ...s, parcours: `${s.parcours} (${screenType(s.state)})` },
  );
  return shiftRows(split).filter((r) => {
    if (!moved(r) || onlyReserve(r)) return false;
    const fixed = FIXED_PARCOURS.includes(r.parcours);
    return fixed
      ? (ZONES as readonly string[]).includes(r.element)
      : FIXED_ELSEWHERE.includes(r.element);
  });
}

export function shiftReport(samples: ShiftSample[], notMeasured: string[]): string {
  const rows = shiftRows(samples);
  const ordered = [...rows.filter(moved), ...rows.filter((r) => !moved(r))];
  const line = (r: ShiftRow): string =>
    `| ${r.combo} | ${r.parcours} | ${r.element} | ${r.states} | ${r.dx} | ${r.dy} | ${r.dw} | ${r.dh} | ${
      r.fonts.length ? r.fonts.join(", ") : "-"
    } | ${r.worst ?? "-"} | ${r.absentIn.length ? r.absentIn.join(", ") : "-"} |`;
  const states = groupSamples(samples).map(
    (g) => `- ${g[0].combo}, ${g[0].parcours} : ${g.map((s) => s.state).join(" ; ")}`,
  );
  return [
    "# Sauts de mise en page",
    "",
    "Écart = plus grand décalage à la première apparition de la zone, en px ; cible 19d : 0 pour bouton et chiffre.",
    "",
    "## Écarts",
    "",
    "| format | parcours | zone | états | dx | dy | dw | dh | polices | pire état | absente dans |",
    "| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |",
    ...ordered.map(line),
    "",
    "## États relevés",
    "",
    ...(states.length ? states : ["Rien."]),
    "",
    "## Non mesuré",
    "",
    ...(notMeasured.length ? notMeasured.map((n) => `- ${n}`) : ["Rien."]),
    "",
  ].join("\n");
}
