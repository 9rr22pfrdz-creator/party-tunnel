#!/bin/sh
# Run by Xcode at every build: puts the current game (the same files as the web version) inside the app.
# No old songs, tools, tests or notes.
set -eu
from="${1:-$SRCROOT/../..}"
to="${2:-$TARGET_BUILD_DIR/$UNLOCALIZED_RESOURCES_FOLDER_PATH}/game"
rm -rf "$to"
mkdir -p "$to"
for item in index.html manifest.webmanifest songs.json css js maps assets vendor; do
  cp -R "$from/$item" "$to/"
done
find "$to" \( -name '*.py' -o -name '.DS_Store' \) -exec rm -f {} +
find "$to" -name '__pycache__' -prune -exec rm -rf {} +
