# /// script
# requires-python = ">=3.10"
# dependencies = ["rembg[cpu]>=2.0.59", "pillow", "numpy", "scipy"]
# ///
"""Photo de référence -> posture provisoire : figure détourée, en gris, sur fond blanc.

    pnpm postures:reference <photo> <sortie.png> [--recadre x,y,l,h] [--modele nom] [--clair 205]
        [--efface "x,y x,y x,y"]

La sortie se pose ensuite comme une image générée (`exo:image --couleur`, puis `postures:encre`).
Tout se passe sur l'ordinateur ; seul le modèle de détourage est téléchargé, une fois.
"""

import argparse
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from rembg import new_session, remove
from scipy import ndimage as nd

HEIGHT = 1000  # plus grand côté de la figure, avant la marge
MARGIN = 60  # `exo:image` refuse une figure qui touche le bord
DARKEN = 0.84


def box(text: str) -> tuple[int, int, int, int]:
    try:
        x, y, w, h = (int(v) for v in text.split(","))
    except ValueError:
        raise argparse.ArgumentTypeError("attendu : x,y,l,h (pixels)") from None
    if min(x, y) < 0 or min(w, h) <= 0:
        raise argparse.ArgumentTypeError("rectangle vide ou négatif")
    return x, y, x + w, y + h


def polygon(text: str) -> list[tuple[int, int]]:
    try:
        points = [(int(x), int(y)) for x, y in (pair.split(",") for pair in text.split())]
    except ValueError:
        raise argparse.ArgumentTypeError('attendu : "x,y x,y x,y" (pixels)') from None
    if len(points) < 3:
        raise argparse.ArgumentTypeError("il faut au moins trois points")
    return points


def main_parts(alpha: np.ndarray, share: float = 0.02) -> np.ndarray:
    """Garde la figure et ses morceaux notables, ôte les miettes du décor."""
    labels, n = nd.label(alpha > 0.5)
    if n == 0:
        sys.exit("aucune figure trouvée : recadrer la photo avec --recadre")
    sizes = nd.sum(alpha > 0.5, labels, range(1, n + 1))
    keep = np.isin(labels, [i + 1 for i, s in enumerate(sizes) if s >= share * sizes.max()])
    return alpha * nd.binary_dilation(keep, iterations=2)


def main() -> None:
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawTextHelpFormatter)
    p.add_argument("photo")
    p.add_argument("sortie")
    p.add_argument("--recadre", type=box, help="x,y,l,h : partie de la photo à garder")
    p.add_argument("--modele", default="isnet-general-use", help="modèle rembg")
    p.add_argument("--clair", type=int, default=205, help="gris le plus clair de la figure (0-255)")
    p.add_argument(
        "--efface",
        type=polygon,
        action="append",
        default=[],
        help='"x,y x,y x,y" : reste de décor à blanchir, en pixels de la sortie (répétable)',
    )
    a = p.parse_args()

    photo = Image.open(a.photo).convert("RGBA")
    flat = Image.new("RGBA", photo.size, "white")
    flat.alpha_composite(photo)
    im = flat.convert("RGB")
    if a.recadre:
        im = im.crop(a.recadre)

    mask = remove(im, session=new_session(a.modele), only_mask=True, post_process_mask=True)
    alpha = main_parts(np.asarray(mask.convert("L")).astype(float) / 255)
    ys, xs = np.where(alpha > 0.5)
    crop = (int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1)
    im = im.crop(crop)
    cut = Image.fromarray((alpha * 255).astype("uint8")).crop(crop)

    # Agrandir la photo et le masque ensemble, bord adouci.
    scale = HEIGHT / max(im.size)
    size = (round(im.width * scale), round(im.height * scale))
    im = im.resize(size, Image.LANCZOS).filter(ImageFilter.UnsharpMask(2, 80, 2))
    cut = cut.resize(size, Image.BICUBIC).filter(ImageFilter.GaussianBlur(1.6))
    al = np.clip((np.asarray(cut).astype(float) / 255 - 0.45) / 0.3, 0, 1)

    # Gris assombri : une peau ou un vêtement clair se confondrait avec le fond blanc,
    # une ombre orangée passerait pour une flèche.
    grey = np.asarray(im.convert("L")).astype(float)
    grey = np.minimum(grey * DARKEN, a.clair)
    out = Image.fromarray((grey * al + 255 * (1 - al)).round().astype("uint8"))
    page = Image.new("RGB", (size[0] + 2 * MARGIN, size[1] + 2 * MARGIN), "white")
    page.paste(out.convert("RGB"), (MARGIN, MARGIN))
    draw = ImageDraw.Draw(page)
    for points in a.efface:
        draw.polygon(points, fill="white")
    page.save(a.sortie)
    print(f"{a.sortie} écrite ({page.width}×{page.height})")


if __name__ == "__main__":
    main()
