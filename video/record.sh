#!/bin/bash
# Records the demo video: video/x-keys-demo.mp4 (1080x1350, 30 fps, no sound),
# and the GIF of it the README shows: video/x-keys-demo.gif (540 wide, 15 fps).
# The page is a stand-in for X with invented people; content.js is the real one.
#
#   record.sh        record raw.mp4 (about 25 s, it plays in real time), then cut it
#   record.sh cut    only cut raw.mp4 again
set -euo pipefail
cd "$(dirname "$0")"
if [ "${1:-}" != cut ]; then
  ab() { agent-browser --session xkeys "$@"; }
  python3 -m http.server 4391 --bind 127.0.0.1 --directory .. >/dev/null 2>&1 & server=$!
  trap 'ab close >/dev/null 2>&1 || true; kill $server' EXIT
  until curl -sfo /dev/null http://127.0.0.1:4391/video/index.html; do sleep 0.1; done
  ab open about:blank >/dev/null
  ab set viewport 1080 1350 1 >/dev/null
  ab open http://127.0.0.1:4391/video/index.html >/dev/null
  rm -f raw.mp4
  ab record start "$PWD/raw.mp4" --fps 30 >/dev/null
  ab eval 'window.play(); 1' >/dev/null
  ab wait --fn 'window.done' --timeout 60000 >/dev/null
  ab record stop >/dev/null
fi
# The page starts black; the film starts when that ends.
start=$(ffmpeg -hide_banner -t 5 -i raw.mp4 -vf "scale=108:-2,blackdetect=d=0.1:pix_th=0.05" -an -f null - 2>&1 | sed -n 's/.*black_end:\([0-9.]*\).*/\1/p' | head -1)
[ -n "$start" ] || { echo "no start marker in raw.mp4" >&2; exit 1; }
ffmpeg -v error -y -ss "$(awk -v s="$start" 'BEGIN { printf "%.3f", s + 0.05 }')" -i raw.mp4 -t 18.2 -vf "scale=1080:1350:flags=lanczos,fps=30" -c:v libx264 -preset medium -crf 16 -pix_fmt yuv420p -movflags +faststart -an x-keys-demo.mp4
ffmpeg -v error -y -i x-keys-demo.mp4 -vf "fps=15,scale=540:-2:flags=lanczos,split[a][b];[a]palettegen=max_colors=96:stats_mode=diff[p];[b][p]paletteuse=dither=none:diff_mode=rectangle" x-keys-demo.gif
ffprobe -v error -show_entries stream=width,height,avg_frame_rate:format=duration,size -of default=nw=1 x-keys-demo.mp4
ls -l x-keys-demo.gif
