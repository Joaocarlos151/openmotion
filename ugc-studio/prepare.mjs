import { execFileSync } from "node:child_process";
import { copyFileSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const [, , configPath, project] = process.argv;
const config = JSON.parse(readFileSync(configPath, "utf8"));
const source = (file) => resolve(dirname(configPath), file);
const run = (tool, args) => execFileSync(tool, args, { encoding: "utf8" });
const requireValue = (ok, message) => {
  if (!ok) throw new Error(message);
};
const markup = (value) => String(value).replace(/[&<>"']/g, (char) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
})[char]);
const number = Number.isFinite;
const { duration, pages, turns, captions = [], cta, theme, presenter } = config;
const resolution = config.resolution ?? "720x1280";
requireValue(["720x1280", "1080x1920"].includes(resolution), "Resolução inválida.");
const [width, height] = resolution.split("x").map(Number);
requireValue(number(duration) && duration >= 1 && Number.isInteger(duration * 24),
  "duration deve ter pelo menos 1 segundo e corresponder a um número inteiro de quadros a 24 fps.");
requireValue(Array.isArray(pages) && pages.length >= 2 && pages.length % 2 === 0,
  "Informe um número par de páginas, no mínimo duas.");
requireValue(number(cta.start) && cta.start > 0 && cta.start < duration, "Horário do CTA inválido.");
requireValue(turns.length === pages.length / 2 - 1, "Informe uma virada por troca de dupla de páginas.");

function validateIntervals(entries, limit, label, endOf) {
  let previousEnd = 0;
  for (const entry of entries) {
    const end = endOf(entry);
    requireValue(number(entry.start) && number(end) && entry.start >= previousEnd
      && end > entry.start && end <= limit, `Intervalo inválido ou sobreposto em ${label}.`);
    previousEnd = end;
  }
}

validateIntervals(turns, cta.start, "turns", (turn) => turn.start + turn.duration);
validateIntervals(captions, cta.start, "captions", (caption) => caption.end);
validateIntervals(presenter, duration, "presenter", (take) => take.start + take.duration);
const pdf = source(config.pdf);
const pdfInfo = run("pdfinfo", [pdf]);
const pageCount = Number(/^Pages:\s+(\d+)/m.exec(pdfInfo)?.[1]);
const pageImage = (page) => `<img src="page-${page}.png" alt="Página ${page}">`;
for (const page of new Set(pages)) {
  requireValue(Number.isInteger(page) && page >= 1 && page <= pageCount, `Página PDF inválida: ${page}`);
  run("pdftoppm", ["-f", String(page), "-l", String(page), "-scale-to", "960", "-png",
    "-singlefile", pdf, join(project, `page-${page}`)]);
}

copyFileSync(join(project, `page-${pages[0]}.png`), join(project, "cta-cover.png"));
const leaves = turns.map((_, index) => {
  const front = pageImage(pages[2 * index + 1]);
  const back = pageImage(pages[2 * index + 2]);
  return `<div class="leaf" id="leaf-${index}">
    <div class="face front">${front}<div class="fold-shade"></div></div>
    <div class="face back">${back}<div class="fold-shade"></div></div>
  </div>`;
}).join("\n");

function readWordCaptions({ file, offset = config.narration?.start ?? 0, wordsPerCaption = 4 }) {
  requireValue(number(offset) && offset >= 0 && offset < duration, "offset das legendas inválido.");
  requireValue(Number.isInteger(wordsPerCaption) && wordsPerCaption >= 1 && wordsPerCaption <= 6,
    "wordsPerCaption deve estar entre 1 e 6.");
  const { words } = JSON.parse(readFileSync(source(file), "utf8"));
  requireValue(Array.isArray(words) && words.length, "O JSON precisa conter palavras.");
  const groups = [];
  let group = [];
  let previousEnd = offset;
  for (const { text, start, end } of words) {
    requireValue(typeof text === "string" && text.trim() && number(start) && number(end)
      && start >= 0 && end > start, "Palavra com texto ou timestamps inválidos.");
    const word = { text: text.trim(), start: Math.max(start + offset, previousEnd), end: end + offset };
    requireValue(word.end <= duration + 1e-6 && word.start < word.end,
      "Os timestamps das palavras estão fora de ordem ou da duração do anúncio.");
    const previous = group.at(-1);
    if (previous && (group.length >= wordsPerCaption || word.start - previous.end > 0.32
      || /[.!?]$/.test(previous.text) || (previous.start < cta.start && word.start >= cta.start))) {
      groups.push(group);
      group = [];
    }
    group.push(word);
    previousEnd = word.end;
  }
  groups.push(group);
  return groups.map((group, index) => ({
    start: group[0].start,
    end: Math.min(duration, group.at(-1).end + 0.12, groups[index + 1]?.[0].start ?? duration),
    words: group,
  }));
}

const wordCaptions = config.wordCaptions ? readWordCaptions(config.wordCaptions) : [];
const captionTiming = wordCaptions.length ? wordCaptions : captions.map(({ start, end }) => ({ start, end }));
const captionMarkup = wordCaptions.length ? wordCaptions.map(({ words }, index) =>
  `<div class="caption caption-words" id="caption-${index}">${words.map(({ text }) =>
    `<span class="caption-word">${markup(text)}</span>`).join(" ")}</div>`).join("\n") : captions.map(({ text, line }, index) => {
  const words = text ?? config.script?.[line];
  requireValue(typeof words === "string" && words.trim(), `Texto ausente na legenda ${index + 1}.`);
  return `<div class="caption" id="caption-${index}">${markup(words)}</div>`;
}).join("\n");

const audioInputs = [];
const takes = presenter.map((take, index) => {
  const { file, start, duration: length, offset = 0, position = "50% 50%", audio = true, volume = 1 } = take;
  requireValue(number(offset) && offset >= 0, "offset de take inválido.");
  requireValue(/^\d{1,3}% \d{1,3}%$/.test(position), "Use porcentagens em position, por exemplo 50% 35%.");
  requireValue(typeof audio === "boolean" && number(volume) && volume >= 0 && volume <= 1,
    "O take aceita audio booleano e volume entre 0 e 1.");
  const input = source(file);
  const target = `take-${index}.mp4`;
  run("ffmpeg", ["-nostdin", "-v", "error", "-threads", "1", "-ss", String(offset),
    "-i", input, "-t", String(length), "-map", "0:v:0", "-an",
    "-vf", `scale=${width}:${height}:force_original_aspect_ratio=decrease:force_divisible_by=2,setsar=1`,
    "-r", "24", "-c:v", "libx264", "-threads", "1", "-pix_fmt", "yuv420p", join(project, target)]);
  const actual = Number(run("ffprobe", ["-v", "error", "-show_entries", "format=duration",
    "-of", "csv=p=0", join(project, target)]));
  requireValue(actual >= length - 1 / 24, `Duração insuficiente no take ${index + 1}.`);
  if (audio && run("ffprobe", ["-v", "error", "-select_streams", "a:0", "-show_entries",
    "stream=index", "-of", "csv=p=0", input]).trim()) {
    audioInputs.push({ input, offset, start, length, volume });
  }
  return `<video class="clip" id="take-${index}" src="${target}" muted playsinline
    style="object-position:${position}" data-start="${start}" data-duration="${length}"
    data-track-index="1"></video>`;
}).join("\n");

if (config.narration) {
  const { file, start = 0, volume = 1 } = config.narration;
  requireValue(number(start) && start >= 0 && start < duration, "Início da narração inválido.");
  requireValue(number(volume) && volume >= 0 && volume <= 1, "volume da narração deve estar entre 0 e 1.");
  audioInputs.push({ input: source(file), offset: 0, start, length: duration - start, volume });
}

let audio = "";
if (audioInputs.length) {
  const inputs = audioInputs.flatMap(({ input, offset }) => ["-threads", "1", "-ss", String(offset), "-i", input]);
  const tracks = audioInputs.map(({ start, length, volume }, index) =>
    `[${index}:a:0]aresample=48000,aformat=channel_layouts=stereo,atrim=duration=${length},`
      + `asetpts=PTS-STARTPTS,volume=${volume},adelay=${Math.round(start * 48000)}S:all=1[a${index}]`);
  const labels = audioInputs.map((_, index) => `[a${index}]`).join("");
  const mix = `${labels}amix=inputs=${audioInputs.length}:normalize=0,`
    + `alimiter=limit=0.95:level=false:latency=true,apad=whole_dur=${duration}[mix]`;
  run("ffmpeg", ["-nostdin", "-v", "error", ...inputs, "-filter_complex_threads", "1",
    "-filter_complex", [...tracks, mix].join(";"), "-map", "[mix]", "-t", String(duration),
    join(project, "audio.wav")]);
  audio = `<audio class="clip" id="audio" src="audio.wav" data-start="0"
    data-duration="${duration}" data-track-index="2"></audio>`;
}

function cssValue(value, pattern) {
  requireValue(typeof value === "string" && pattern.test(value), "Valor de tema inválido.");
  return value;
}
const colors = ["top", "bottom", "ink", "accent", "caption"].map((key) =>
  `--${key}:${cssValue(theme[key], /^#[\da-f]{6}$/i)}`);
const fonts = [`--font:${cssValue(theme.font, /^[\w ,.-]+$/)}`,
  `--display-font:${cssValue(theme.displayFont, /^[\w ,.-]+$/)}`];
const variables = {
  DURATION: duration,
  WIDTH: width,
  HEIGHT: height,
  THEME: [...colors, ...fonts, `--width:${width}px`, `--height:${height}px`, `--scale:${width / 720}`].join(";"),
  LABEL: markup(config.label),
  LEFT: pageImage(pages[0]),
  RIGHT: pageImage(pages.at(-1)),
  COVER: '<img src="cta-cover.png" alt="Capa do guia">',
  LEAVES: leaves,
  COUNTERS: Array.from({ length: turns.length + 1 }, (_, index) =>
    `<span>${String(index + 1).padStart(2, "0")} / ${String(turns.length + 1).padStart(2, "0")}</span>`).join(""),
  PRESENTER_LABEL: markup(config.presenterLabel),
  TAKES: takes,
  CAPTIONS: captionMarkup,
  CTA_TITLE: markup(cta.title || config.title),
  CTA_ACTION: markup(cta.action),
  AUDIO: audio,
  TIMING: JSON.stringify({ duration, turns: turns.map(({ start, duration }) => ({ start, duration })),
    captions: captionTiming.map(({ start, end, words }) => ({
      start, end, words: words?.map(({ start, end }) => ({ start, end })),
    })), cta: { start: cta.start } }),
};

for (const file of ["studio.css", "timeline.js"]) copyFileSync(join(here, file), join(project, file));
copyFileSync(join(here, "node_modules/gsap/dist/gsap.min.js"), join(project, "gsap.min.js"));
const template = readFileSync(join(here, "composition.html"), "utf8");
writeFileSync(join(project, "index.html"), template.replace(/%%([A-Z_]+)%%/g, (_, key) => variables[key]));
console.log(`PDF: ${pdf} · ${new Set(pages).size} imagens · ${turns.length} viradas`);
