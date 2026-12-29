#!/bin/sh
# Puts the trial and the files of the game it uses in one folder that can be opened from anywhere. sh pagina.sh FOLDER (from the root of the project)
set -e; O="$1"; P=docs/prototipi/tempo; mkdir -p "$O/brani" "$O/js/game" "$O/js/render" "$O/vendor/three" "$O/assets/fonts"
cp $P/index.html $P/prova.js $P/tempo.js "$O/"; cp $P/brani/* "$O/brani/"
cp js/config.js js/audio.js js/input.js "$O/js/"; cp js/game/session.js js/game/autoplay.js js/game/blades.js "$O/js/game/"; cp js/render/*.js "$O/js/render/"
cp vendor/three/*.js "$O/vendor/three/"; cp assets/fonts/unbounded-var-latin.woff2 assets/fonts/outfit-var-latin.woff2 "$O/assets/fonts/"
sed -i 's#\.\./\.\./\.\./#./#g' "$O/index.html" "$O/prova.js" "$O/tempo.js"
python3 $P/ritocchi.py "$O/js/render/notes.js"
