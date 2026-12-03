#!/usr/bin/env bash
set -euo pipefail
template_dir=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
config=$(realpath -- "${1:-$template_dir/demo.json}")
output=$(realpath -m -- "${2:-$PWD/ugc-demo.mp4}")
[[ "$output" == *.mp4 ]] || { echo "A saída deve terminar em .mp4." >&2; exit 1; }
mkdir -p -- "$(dirname -- "$output")"
project=$(mktemp -d "${TMPDIR:-/tmp}/ugc-studio.XXXXXXXX")
trap 'rm -rf -- "$project"' EXIT
export DO_NOT_TRACK=1
export HYPERFRAMES_BROWSER_PATH=${HYPERFRAMES_BROWSER_PATH:-$(command -v chromium || command -v google-chrome)}
hf="$template_dir/node_modules/.bin/hyperframes"
[[ -x "$hf" ]] || { echo "Execute install.sh primeiro." >&2; exit 1; }

TIMEFORMAT='Preparação: %3R s'
time node "$template_dir/prepare.mjs" "$config" "$project"
"$hf" lint "$project"
TIMEFORMAT='Renderização: %3R s'
time "$hf" render "$project" --strict --workers 1 --no-browser-gpu --fps 24 --quality standard --output "$project/result.mp4"
ffmpeg -nostdin -v error -xerror -threads 1 -i "$project/result.mp4" -f null -
ffprobe -v error -show_entries stream=codec_name,codec_type,width,height,pix_fmt,avg_frame_rate,nb_frames:format=duration,size,bit_rate -of json "$project/result.mp4" > "$project/probe.json"
node -e '
  const fs = require("node:fs");
  const [probeFile, configFile, audioFile] = process.argv.slice(1);
  const { streams, format } = JSON.parse(fs.readFileSync(probeFile));
  const config = JSON.parse(fs.readFileSync(configFile));
  const video = streams.find(stream => stream.codec_type === "video");
  const [width, height] = (config.resolution ?? "720x1280").split("x").map(Number);
  if (!video || video.codec_name !== "h264" || video.width !== width || video.height !== height
    || video.avg_frame_rate !== "24/1" || Number(video.nb_frames) !== config.duration * 24
    || Math.abs(Number(format.duration) - config.duration) > 1 / 24
    || (fs.existsSync(audioFile) && !streams.some(stream => stream.codec_type === "audio"))) {
    throw new Error("O MP4 não atende às especificações da configuração.");
  }
' "$project/probe.json" "$config" "$project/audio.wav"
# Reempacota sem recodificar para favorecer a reprodução progressiva no Android.
ffmpeg -nostdin -v error -i "$project/result.mp4" -c copy -movflags +faststart -y "$project/mobile.mp4"
mv -- "$project/mobile.mp4" "$output"
ffprobe -v error -show_entries stream=codec_name,codec_type,width,height,pix_fmt,avg_frame_rate,nb_frames:format=duration,size,bit_rate -of json "$output" > "$output.ffprobe.json"
cat "$output.ffprobe.json"
