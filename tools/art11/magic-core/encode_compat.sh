#!/usr/bin/env bash
set -euo pipefail
here=$(cd "$(dirname "$0")/../../.." && pwd)
for f in "$here"/public/audio/magic-core/*.ogg; do
  bitrate=96k
  [[ $(basename "$f") != voice-* ]] || bitrate=48k
  ffmpeg -hide_banner -loglevel error -y -i "$f" -c:a aac -b:a "$bitrate" -movflags +faststart "${f%.ogg}.m4a"
done
