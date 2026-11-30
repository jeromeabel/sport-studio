export type CaptureCombo = {
  scheme: "dark" | "light";
  width: number;
  height: number;
  dir: string;
};

const SCHEMES = ["dark", "light"] as const;
const SIZES = [
  { width: 360, height: 640 },
  { width: 412, height: 915 },
] as const;

/** Combinaisons schéma × format (un seul thème). */
export function captureCombos(): CaptureCombo[] {
  return SCHEMES.flatMap((scheme) =>
    SIZES.map(({ width, height }) => ({
      scheme,
      width,
      height,
      dir: `${scheme}-${width}x${height}`,
    })),
  );
}
