#!/usr/bin/env bash
# Le lanceur du bureau : ouvre le studio dans le navigateur, et le démarre s'il ne tourne pas déjà.
cd "$(dirname "$(readlink -f "$0")")/.." || exit 1

# Vite prend le port suivant quand 5173 est occupé. Il ne sert ce fichier par son chemin absolu que
# si c'est bien ce dossier qui tourne : ni un autre projet, ni un worktree.
for port in {5173..5179}; do
  base="http://127.0.0.1:$port"
  if curl -sf --max-time 2 "$base/@fs$PWD/package.json?raw" | grep -q sport-studio; then
    exec xdg-open "$base/#/studio"
  fi
done

# Lancé depuis le bureau, le script n'a pas le PATH du terminal : node vient de nvm, pnpm de son dossier.
[ -s "$HOME/.nvm/nvm.sh" ] && . "$HOME/.nvm/nvm.sh"
export PATH="$HOME/.local/share/pnpm/bin:$HOME/.local/bin:$PATH"

echo "Sport Studio : fermer cette fenêtre l'arrête."
pnpm dev --open "/#/studio" || read -rp "Le studio ne s'est pas lancé. Entrée pour fermer. "
