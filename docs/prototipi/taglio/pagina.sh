#!/bin/sh
# Puts the trial and the files of the game it uses in one folder that can be opened from anywhere. sh pagina.sh FOLDER (from the root of the project)
set -e; O="$1"; P=docs/prototipi/taglio; mkdir -p "$O/brani" "$O/js/game" "$O/js/render" "$O/vendor/three" "$O/assets/fonts"
cp $P/index.html $P/prova.js $P/tagli.js $P/lancio.js $P/regole.js "$O/"; cp $P/brani/* "$O/brani/"
cp js/config.js js/audio.js js/input.js "$O/js/"; cp js/game/session.js js/game/autoplay.js js/game/blades.js "$O/js/game/"; cp js/render/*.js "$O/js/render/"
cp vendor/three/*.js "$O/vendor/three/"; cp assets/fonts/unbounded-var-latin.woff2 assets/fonts/outfit-var-latin.woff2 "$O/assets/fonts/"
sed -i 's#\.\./\.\./\.\./#./#g' "$O/index.html" "$O/prova.js" "$O/tagli.js" "$O/lancio.js" "$O/regole.js"
# only in the trial: the little squares come out of the block where it is, also when it is far away
N='chip(x + (Math.random() - 0.5) * 0.35, y + (Math.random() - 0.5) * 0.35, 0.1'; grep -qF "$N" "$O/js/render/notes.js" && sed -i 's#y + (Math.random() - 0.5) \* 0.35, 0.1 +#y + (Math.random() - 0.5) * 0.35, z + 0.1 +#' "$O/js/render/notes.js"
