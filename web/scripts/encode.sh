#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
src="../studio/seed/media"
mkdir -p art
for art in hero lan pip island kestrel relay; do
    FF="-1"
    if [ "$art" = "hero" ]; then FF=1680;else FF=780;fi
    ffmpeg -nostdin -v error -y -i "$src/$art.png" -vf "scale=$FF:-2:flags=lanczos" -c:v libwebp -quality 89 -frames:v 1 -map_metadata -1 "art/$art.webp"
done
for part in shot01 shot02 shot03 shot04 shot05 shot06 shot07 shot08 shot09 shot10 film; do
    width=960
    if [ "$part" = "film" ];then width=1280;fi
    ffmpeg -nostdin -v error -y -i "$src/$part.mp4" -map 0:v:0 -map '0:a?' -threads 4 -vf "scale=$width:-2:flags=lanczos" -c:v libx264 -preset medium -crf 20 -pix_fmt yuv420p -g 24 -movflags +faststart -c:a copy -map_metadata -1 "art/$part.mp4"
done
