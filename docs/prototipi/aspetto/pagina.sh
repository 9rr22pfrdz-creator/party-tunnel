#!/bin/sh
# Puts the prototype and the files of the game it uses in one folder that can be opened from anywhere. sh pagina.sh FOLDER (from the root of the project)
set -e; O="$1"; P=docs/prototipi/aspetto; mkdir -p "$O/mondi" "$O/cielo" "$O/brani" "$O/js/game" "$O/js/render" "$O/js/ui" "$O/vendor/three/addons/geometries" "$O/assets/fonts"
cp $P/index.html $P/kit.js $P/note.js $P/prova.js $P/luce.js $P/terra.png "$O/"; cp $P/cielo/*.webp "$O/cielo/"; cp $P/mondi/*.js "$O/mondi/"; cp $P/brani/* "$O/brani/"
cp js/config.js "$O/js/"; cp js/game/session.js js/game/autoplay.js js/game/blades.js "$O/js/game/"; cp js/render/layout.js "$O/js/render/"; cp js/ui/covers.js "$O/js/ui/"
cp vendor/three/three.module.min.js "$O/vendor/three/"; [ -f vendor/three/three.core.min.js ] && cp vendor/three/three.core.min.js "$O/vendor/three/"; cp vendor/three/addons/geometries/RoundedBoxGeometry.js "$O/vendor/three/addons/geometries/"
cp assets/fonts/unbounded-var-latin.woff2 assets/fonts/outfit-var-latin.woff2 "$O/assets/fonts/"
sed -i 's#\.\./\.\./\.\./#./#g' "$O/index.html" "$O/note.js" "$O/prova.js"
