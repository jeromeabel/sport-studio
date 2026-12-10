# /// script
# requires-python = ">=3.11"
# dependencies = ["numpy", "pillow", "scipy"]
# ///
"""Couvertures en trait (dessin noir sur fond blanc) → PNG à fond transparent.

Usage : uv run tools/covers-detour.py <dossier-source> [--gap 6] [--ink 200]

Écrit deux variantes à côté des sources, originaux intacts :
  transparent/         fond autour du personnage et des objets transparent,
                       aplats blancs intérieurs gardés (pantalon, tee-shirt, tapis)
  transparent-traits/  traits seuls, alpha = noirceur (aucun blanc, les aplats laissent voir le fond)

Méthode (variante principale) : traits = gris < INK ; trous des traits fermés par dilatation de
GAP px ; dehors = blanc relié au bord de l'image ; dehors → encre noire, alpha = noirceur.
Limite connue : un blanc entièrement entouré (entre les jambes au-dessus de l'ombre au sol,
intérieur des roues, sous un pont fessier) reste blanc. GAP plus petit (3) le libère mais fait
fuir le fond dans les vêtements : 6 est le meilleur compromis essayé. Retouche à la main, ou
variante traits, pour ces images-là.
"""
import argparse
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage as ndi

EXTS = {".jpg", ".jpeg", ".png", ".webp"}


def ink_alpha(g: np.ndarray) -> np.ndarray:
    return np.clip((255 - g) * 255 / 235, 0, 255)


def detour(g: np.ndarray, gap: int, ink_level: int) -> np.ndarray:
    ink = g < ink_level
    disk = np.hypot(*np.mgrid[-gap : gap + 1, -gap : gap + 1]) <= gap
    lab, _ = ndi.label(~ndi.binary_dilation(ink, structure=disk))
    edge = np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))
    outside = np.isin(lab, edge[edge > 0])
    # Rendre le halo laissé par la dilatation, sans traverser les traits.
    outside |= ndi.binary_dilation(outside, iterations=gap + 1, mask=~ink)
    soft = outside | (ndi.binary_dilation(outside, iterations=2) & (g > 90))
    alpha = np.where(soft, ink_alpha(g), 255)
    rgb = np.where(soft, 0, g)
    return np.dstack([rgb, rgb, rgb, alpha]).astype(np.uint8)


def traits(g: np.ndarray) -> np.ndarray:
    z = np.zeros_like(g)
    return np.dstack([z, z, z, ink_alpha(g)]).astype(np.uint8)


def main() -> None:
    p = argparse.ArgumentParser()
    p.add_argument("src", type=Path)
    p.add_argument("--gap", type=int, default=6)
    p.add_argument("--ink", type=int, default=200)
    a = p.parse_args()
    out1, out2 = a.src / "transparent", a.src / "transparent-traits"
    out1.mkdir(exist_ok=True)
    out2.mkdir(exist_ok=True)
    files = sorted(f for f in a.src.iterdir() if f.suffix.lower() in EXTS)
    for f in files:
        g = np.asarray(Image.open(f).convert("L"), dtype=np.float32)
        name = f.stem + ".png"
        Image.fromarray(detour(g, a.gap, a.ink), "RGBA").save(out1 / name, optimize=True)
        Image.fromarray(traits(g), "RGBA").save(out2 / name, optimize=True)
        print(f.name)
    print(f"{len(files)} image(s) → {out1} et {out2}")


if __name__ == "__main__":
    main()
