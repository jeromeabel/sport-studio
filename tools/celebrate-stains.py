"""Découpe une planche de taches d'aquarelle (PNG ou WebP transparent) en taches séparées.

Écrit un atlas `taches.webp` et `taches.json` : `[x, y, largeur, hauteur, angle]` par tache, de la
plus grande à la plus petite. `angle` = direction de la tache dans la planche (degrés, 0 = vers le
haut) : la planche est une gerbe ouverte depuis le bas.

  uv run --with numpy,scipy,pillow python tools/celebrate-stains.py planche.webp app/web/assets/celebrate
"""

import json
import math
import sys
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage

ATLAS_WIDTH = 512
PAD = 2
MIN_AREA = 60  # en dessous : gouttelette, rattachée à la tache voisine ou oubliée
DROPLET_REACH = 10

src, out = Path(sys.argv[1]), Path(sys.argv[2])
px = np.array(Image.open(src).convert("RGBA"))
mask = px[..., 3] > 8
labels, count = ndimage.label(ndimage.binary_dilation(mask, iterations=2))
labels = labels * mask
areas = np.bincount(labels.ravel(), minlength=count + 1)
big = [i for i in range(1, count + 1) if areas[i] >= MIN_AREA]

# Gouttelettes : à la tache la plus proche, si elle est tout près.
dist, near = ndimage.distance_transform_edt(~np.isin(labels, big), return_indices=True)
owner = np.where(mask & (dist <= DROPLET_REACH), labels[near[0], near[1]], 0)

apex = (px.shape[1] / 2, px.shape[0])
stains = []
for i in big:
    ys, xs = np.where(owner == i)
    x0, x1, y0, y1 = xs.min(), xs.max() + 1, ys.min(), ys.max() + 1
    cut = px[y0:y1, x0:x1].copy()
    cut[owner[y0:y1, x0:x1] != i] = 0
    angle = math.degrees(math.atan2((x0 + x1) / 2 - apex[0], apex[1] - (y0 + y1) / 2))
    stains.append((cut, round(angle)))

# Rangement par étagères, de la plus haute à la plus basse.
stains.sort(key=lambda s: -s[0].shape[0])
placed, x, y, shelf = [], 0, 0, 0
for cut, angle in stains:
    h, w = cut.shape[:2]
    if x + w > ATLAS_WIDTH:
        x, y, shelf = 0, y + shelf + PAD, 0
    placed.append((cut, [x, y, w, h, angle]))
    x, shelf = x + w + PAD, max(shelf, h)

atlas = np.zeros((y + shelf, ATLAS_WIDTH, 4), np.uint8)
for cut, (x, y, w, h, _) in placed:
    atlas[y : y + h, x : x + w] = cut
Image.fromarray(atlas).save(out / "taches.webp", quality=88, method=6)
rects = sorted((r for _, r in placed), key=lambda r: -r[2] * r[3])
rows = ",\n".join(f"    {json.dumps(r)}" for r in rects)
size = f'  "width": {ATLAS_WIDTH},\n  "height": {atlas.shape[0]},\n'
(out / "taches.json").write_text(f'{{\n{size}  "stains": [\n{rows}\n  ]\n}}\n')
print(f"{len(rects)} taches, atlas {ATLAS_WIDTH}×{atlas.shape[0]}")
