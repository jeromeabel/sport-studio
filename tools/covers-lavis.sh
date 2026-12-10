#!/usr/bin/env bash
# Couvertures au lavis (JPEG gris sur blanc) → PNG transparents teintés, rognés.
# Le gris devient de l'opacité : le blanc du papier disparaît, le lavis garde ses nuances.
#   -creme (#f5f1ea, craie/100) : fond sombre ; rend un négatif (cheveux, chaussures blancs)
#   -encre (#191511, encre/100) : fond clair, ou plaque papier sur fond sombre
#
# Usage : pnpm covers:lavis <dossier-lavis> [nom ...]
#   sans nom : tous les <dossier>/*.jpeg ; écrit <dossier>/teinte/<nom>-{creme,encre}.png
set -euo pipefail
SRC="${1:?usage : covers:lavis <dossier-lavis> [nom ...]}"; shift
OUT="$SRC/teinte"; mkdir -p "$OUT"
noms=("$@")
if [ ${#noms[@]} -eq 0 ]; then
  for f in "$SRC"/*.jpeg; do noms+=("$(basename "$f" .jpeg)"); done
fi
for n in "${noms[@]}"; do
  for t in creme:'#f5f1ea' encre:'#191511'; do
    k=${t%%:*}; c=${t#*:}
    magick \( "$SRC/$n.jpeg" -colorspace gray -fuzz 4% -trim +repage -bordercolor white -border 24 \
      -resize '900x900>' -level 0%,96% -negate \) -write mpr:a +delete \
      \( mpr:a -fill "$c" -colorize 100 \) mpr:a -alpha off -compose CopyOpacity -composite \
      "$OUT/$n-$k.png"
  done
  echo "ok $n"
done
