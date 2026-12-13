#!/usr/bin/env bash
# Compresse les vidéos de l'accueil : 1920 px de large max, sans son, lecture rapide sur le web.
# Une vidéo déjà traitée porte la mention « optimise-site » et n'est plus retouchée.
set -euo pipefail
modifies=0
shopt -s nullglob nocaseglob
for f in assets/videos/*.mp4; do
  tag=$(ffprobe -v error -show_entries format_tags=comment -of default=nw=1:nk=1 "$f" || true)
  if [ "$tag" = "optimise-site" ]; then continue; fi
  avant=$(stat -c %s "$f")
  ffmpeg -loglevel error -y -i "$f" -an \
    -vf "scale='min(1920,iw)':-2,format=yuv420p" \
    -c:v libx264 -crf 28 -preset slow -movflags +faststart \
    -metadata comment=optimise-site /tmp/video-opti.mp4
  mv /tmp/video-opti.mp4 "$f"
  apres=$(stat -c %s "$f")
  echo "$f : $((avant / 1024)) Ko -> $((apres / 1024)) Ko"
  modifies=$((modifies + 1))
done
echo "$modifies vidéo(s) optimisée(s)."
if [ -n "${GITHUB_OUTPUT:-}" ]; then echo "videos=$modifies" >> "$GITHUB_OUTPUT"; fi
