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
const { duration, pages, turns, captions, cta, theme, presenter } = config;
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

const captionMarkup = captions.map(({ text, line }, index) => {
  const words = text ?? config.script?.[line];
  requireValue(typeof words === "string" && words.trim(), `Texto ausente na legenda ${index + 1}.`);
  return `<div class="caption" id="caption-${index}">${markup(words)}</div>`;
}).join("\n");

const takes = presenter.map(({ file, start, duration: length, offset = 0, position = "50% 50%" }, index) => {
  requireValue(number(offset) && offset >= 0, "offset de take inválido.");
  requireValue(/^\d{1,3}% \d{1,3}%$/.test(position), "Use porcentagens em position, por exemplo 50% 35%.");
  const target = `take-${index}.mp4`;
  run("ffmpeg", ["-nostdin", "-v", "error", "-threads", "1", "-ss", String(offset),
    "-i", source(file), "-t", String(length), "-map", "0:v:0", "-an",
    "-vf", "scale=720:1280:force_original_aspect_ratio=decrease:force_divisible_by=2,setsar=1",
    "-r", "24", "-c:v", "libx264", "-threads", "1", "-pix_fmt", "yuv420p", join(project, target)]);
  const actual = Number(run("ffprobe", ["-v", "error", "-show_entries", "format=duration",
    "-of", "csv=p=0", join(project, target)]));
  requireValue(actual >= length - 1 / 24, `Duração insuficiente no take ${index + 1}.`);
  return `<video class="clip" id="take-${index}" src="${target}" muted playsinline
    style="object-position:${position}" data-start="${start}" data-duration="${length}"
    data-track-index="1"></video>`;
}).join("\n");

let narration = "";
if (config.narration) {
  const { file, start = 0, volume = 1 } = config.narration;
  requireValue(number(start) && start >= 0 && start < duration, "Início da narração inválido.");
  requireValue(number(volume) && volume >= 0 && volume <= 1, "volume da narração deve estar entre 0 e 1.");
  run("ffmpeg", ["-nostdin", "-v", "error", "-i", source(file), "-vn", "-ac", "2", "-ar", "48000",
    "-af", `volume=${volume},apad`, "-t", String(duration - start), join(project, "narration.wav")]);
  narration = `<audio class="clip" id="narration" src="narration.wav" data-start="${start}"
    data-duration="${duration - start}" data-track-index="2"></audio>`;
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
  THEME: [...colors, ...fonts].join(";"),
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
  NARRATION: narration,
  TIMING: JSON.stringify({ duration, turns: turns.map(({ start, duration }) => ({ start, duration })),
    captions: captions.map(({ start, end }) => ({ start, end })), cta: { start: cta.start } }),
};

for (const file of ["studio.css", "timeline.js"]) copyFileSync(join(here, file), join(project, file));
copyFileSync(join(here, "node_modules/gsap/dist/gsap.min.js"), join(project, "gsap.min.js"));
const template = readFileSync(join(here, "composition.html"), "utf8");
writeFileSync(join(project, "index.html"), template.replace(/%%([A-Z_]+)%%/g, (_, key) => variables[key]));
console.log(`PDF: ${pdf} · ${new Set(pages).size} imagens · ${turns.length} viradas`);
