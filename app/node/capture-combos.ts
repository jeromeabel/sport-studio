export type CaptureCombo = {
  scheme: "dark" | "light";
  width: number;
  height: number;
  dir: string;
  /** Téléphone (tactile) ou ordinateur (souris). */
  mobile: boolean;
};

const SCHEMES = ["dark", "light"] as const;
const SIZES = [
  { width: 360, height: 640, mobile: true },
  { width: 412, height: 915, mobile: true },
  { width: 1440, height: 900, mobile: false },
] as const;

/** Combinaisons schéma × format : sombre seul, le clair en option (`--clair`). */
export function captureCombos(opts: { light?: boolean } = {}): CaptureCombo[] {
  return SCHEMES.filter((scheme) => scheme === "dark" || opts.light).flatMap((scheme) =>
    SIZES.map(({ width, height, mobile }) => ({
      scheme,
      width,
      height,
      dir: `${scheme}-${width}x${height}`,
      mobile,
    })),
  );
}
