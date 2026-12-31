#!/usr/bin/env bash
# Compresse les vidéos (accueil, bannières de projets) : 1920 px de large max, sans son, lecture rapide sur le web.
# Crée aussi une version légère « -apercu.mp4 » (720 px) pour les vignettes et les téléphones.
# Une vidéo déjà traitée porte la mention « optimise-site » et n'est plus retouchée.
set -euo pipefail
modifies=0
shopt -s nullglob nocaseglob globstar

# Installer ffmpeg prend une quinzaine de secondes : on ne le fait que s'il y a vraiment une vidéo à traiter.
a_faire=0
for f in assets/medias/**/*.mp4; do
  case "$f" in *-apercu.mp4|*-APERCU.mp4) continue ;; esac
  if ! grep -qa "optimise-site" "$f" || [ ! -f "${f%.*}-apercu.mp4" ]; then a_faire=1; fi
done
if [ "$a_faire" = 0 ]; then
  echo "Aucune vidéo à traiter."
  if [ -n "${GITHUB_OUTPUT:-}" ]; then echo "videos=0" >> "$GITHUB_OUTPUT"; fi
  exit 0
fi
command -v ffmpeg >/dev/null || (sudo apt-get update -q && sudo apt-get install -y -q ffmpeg)

for f in assets/medias/**/*.mp4; do
  case "$f" in *-apercu.mp4|*-APERCU.mp4) continue ;; esac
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
for f in assets/medias/**/*.mp4; do
  case "$f" in *-apercu.mp4|*-APERCU.mp4) continue ;; esac
  ap="${f%.*}-apercu.mp4"
  if [ -f "$ap" ]; then continue; fi
  ffmpeg -loglevel error -y -i "$f" -an -t 20 \
    -vf "scale='min(720,iw)':-2,format=yuv420p" \
    -c:v libx264 -crf 30 -preset slow -movflags +faststart \
    -metadata comment=optimise-site "$ap"
  echo "$ap : $(( $(stat -c %s "$ap") / 1024 )) Ko (aperçu)"
  modifies=$((modifies + 1))
done
echo "$modifies vidéo(s) optimisée(s)."
if [ -n "${GITHUB_OUTPUT:-}" ]; then echo "videos=$modifies" >> "$GITHUB_OUTPUT"; fi
