"use strict";

// Shared by the studio (index.html) and the stations (draw, vote, archive):
// canvas, vocabulary, prompt pool, reading and drawing compositions.

// A3 portrait, 1 unit = 0.1 mm
const CANVAS_WIDTH = 2970;
const CANVAS_HEIGHT = 4200;
const MIN_SIZE = 100;
const MAX_SIZE = 2970;
const KINDS = ["circle", "square", "triangle"];
const FILLS = ["black", "white"];
const MAX_SKEW = 60;
// An equilateral triangle's height is its width times this.
const EQUILATERAL_RATIO = 0.866;
const MAX_TITLE_WORDS = 5;
// The Critic: a run ends at this score; the image it judges has this height.
const SCORE_THRESHOLD = 95;
const CRITIC_IMAGE_HEIGHT = 1024;
// The agents write in the language chosen in Settings (the station: its own).
const LANGUAGES = { en: "English", de: "German" };

// Prompt pool from the concept (Notion, V4); de is the original.
const PROMPT_POOL = [
  ["Emotion and abstract meaning", "loneliness", "Visualize loneliness.", "Visualisiere Einsamkeit."],
  ["Emotion and abstract meaning", "freedom", "Visualize freedom.", "Visualisiere Freiheit."],
  ["Emotion and abstract meaning", "contradiction", "Visualize a contradiction.", "Visualisiere einen Widerspruch."],
  ["Sensory perception", "loud", "Visualize loudness (loud).", "Visualisiere Lautstärke (laut)."],
  ["Sensory perception", "quiet", "Visualize quiet.", "Visualisiere Leise."],
  ["Sensory perception", "calm", "Visualize calm.", "Visualisiere Ruhe."],
  ["Sensory perception", "restlessness", "Visualize restlessness.", "Visualisiere Unruhe."],
  ["Spatial relations", "front", "Visualize front.", "Visualisiere vorne."],
  ["Spatial relations", "back", "Visualize back.", "Visualisiere hinten."],
  ["Spatial relations", "closeness", "Visualize closeness.", "Visualisiere Nähe."],
  ["Spatial relations", "distance", "Visualize distance.", "Visualisiere Distanz."],
  ["Spatial relations", "depth", "Visualize depth.", "Visualisiere Tiefe."],
  ["Order and balance", "symmetry", "Visualize symmetry.", "Visualisiere Symmetrie."],
  ["Order and balance", "asymmetry", "Visualize asymmetry.", "Visualisiere Asymmetrie."],
  ["Order and balance", "balance", "Visualize balance (equilibrium).", "Visualisiere Balance (Gleichgewicht)."],
  ["Order and balance", "imbalance", "Visualize imbalance (disequilibrium).", "Visualisiere Imbalance (Ungleichgewicht)."],
  ["Order and balance", "order", "Visualize order.", "Visualisiere Ordnung."],
  ["Order and balance", "chaos", "Visualize chaos.", "Visualisiere Chaos."],
  ["Design fundamentals", "contrast", "Visualize contrast.", "Visualisiere Kontrast."],
  ["Design fundamentals", "hierarchy", "Visualize hierarchy.", "Visualisiere Hierarchie."],
  ["Design fundamentals", "rhythm", "Visualize rhythm.", "Visualisiere Rhythmus."],
  ["Design fundamentals", "repetition", "Visualize repetition.", "Visualisiere Wiederholung."],
  ["Design fundamentals", "dominance", "Visualize dominance.", "Visualisiere Dominanz."],
  ["Design fundamentals", "tension", "Visualize tension.", "Visualisiere Spannung."],
  ["Design fundamentals", "dynamism", "Visualize dynamism.", "Visualisiere Dynamik."],
  ["Design fundamentals", "stasis", "Visualize stasis.", "Visualisiere Statik."],
  ["Design fundamentals", "unity", "Visualize unity.", "Visualisiere Einheit."],
  ["Design fundamentals", "variety", "Visualize variety.", "Visualisiere Vielfalt."],
  ["Design fundamentals", "figure-ground", "Visualize figure and ground.", "Visualisiere Figur und Grund."],
  ["Gestalt principles", "proximity", "Visualize proximity as a grouping principle.", "Visualisiere Nähe als Gruppierungsprinzip."],
  ["Gestalt principles", "similarity", "Visualize similarity.", "Visualisiere Ähnlichkeit."],
  ["Gestalt principles", "closure", "Visualize closure.", "Visualisiere Geschlossenheit."],
  ["Gestalt principles", "good-continuation", "Visualize good continuation.", "Visualisiere gute Fortsetzung."],
].map(([category, id, en, de]) => ({ category, id, en, de }));

// The German category names; the prompt pool is English first.
const CATEGORY_NAMES_DE = {
  "Emotion and abstract meaning": "Gefühl und abstrakte Bedeutung",
  "Sensory perception": "Sinneswahrnehmung",
  "Spatial relations": "Räumliche Beziehungen",
  "Order and balance": "Ordnung und Gleichgewicht",
  "Gestalt principles": "Gestaltgesetze",
  "Design fundamentals": "Gestaltungsgrundlagen",
};

// Lenient by design: draw what can be drawn, report every deviation, fix nothing silently.
// shortcut: each shape is a circle around its centre that holds it at any
// rotation and skew, so overlap is overestimated and the warning never
// fires falsely; test the drawn outlines if invisible shapes slip through.
function getReachRadius(shape) {
  const skewWidth = shape.height * Math.tan((Math.abs(shape.skew) * Math.PI) / 180);
  return Math.hypot(shape.width + skewWidth, shape.height) / 2;
}

function isOnBlack(shape, below) {
  return (
    below.fill === "black" &&
    Math.hypot(shape.x - below.x, shape.y - below.y) <
      getReachRadius(shape) + getReachRadius(below)
  );
}

function readComposition(parsed) {
  const warnings = [];
  const rawShapes = Array.isArray(parsed) ? parsed : parsed?.shapes;
  const title = typeof parsed?.title === "string" ? parsed.title.trim() : "";
  if (!title) warnings.push("No title.");
  if (title.split(/\s+/).length > MAX_TITLE_WORDS) {
    warnings.push(`Title has more than ${MAX_TITLE_WORDS} words.`);
  }
  if (!Array.isArray(rawShapes)) {
    warnings.push('No "shapes" array found.');
    return { shapes: [], title, warnings };
  }

  const shapes = [];
  rawShapes.forEach((rawShape, index) => {
    const label = `Shape ${index + 1}`;
    const kind = String(rawShape?.kind ?? "").toLowerCase();
    if (!KINDS.includes(kind)) {
      warnings.push(`${label}: unknown kind "${rawShape?.kind}", skipped.`);
      return;
    }
    // Older runs give one "size": an undeformed shape (equilateral triangle).
    const hasSizeOnly = !("width" in rawShape) && !("height" in rawShape);
    const width = hasSizeOnly ? rawShape.size : rawShape.width;
    const height = hasSizeOnly
      ? (kind === "triangle" ? Math.round(rawShape.size * EQUILATERAL_RATIO) : rawShape.size)
      : rawShape.height;
    const missingFields = Object.entries({ x: rawShape.x, y: rawShape.y, width, height })
      .filter(([, value]) => !Number.isFinite(value))
      .map(([field]) => field);
    if (missingFields.length > 0) {
      warnings.push(`${label}: missing or invalid ${missingFields.join(", ")}, skipped.`);
      return;
    }
    if (width <= 0 || height <= 0) {
      warnings.push(`${label}: width and height must be positive (no mirroring), skipped.`);
      return;
    }
    const hasRotation = Number.isFinite(rawShape.rotation);
    if (!hasRotation) warnings.push(`${label}: no rotation, 0 assumed.`);
    const fill = rawShape.fill ?? "black";
    if (!FILLS.includes(fill)) warnings.push(`${label}: unknown fill "${fill}", drawn black.`);
    const shape = {
      kind,
      x: rawShape.x,
      y: rawShape.y,
      width,
      height,
      skew: Number.isFinite(rawShape.skew) ? rawShape.skew : 0,
      rotation: hasRotation ? rawShape.rotation : 0,
      fill: FILLS.includes(fill) ? fill : "black",
    };
    if (Object.values(shape).some((value) => typeof value === "number" && !Number.isInteger(value))) {
      warnings.push(`${label}: non-integer value.`);
    }
    for (const field of ["width", "height"]) {
      if (shape[field] < MIN_SIZE || shape[field] > MAX_SIZE) {
        warnings.push(`${label}: ${field} ${shape[field]} outside ${MIN_SIZE}–${MAX_SIZE}.`);
      }
    }
    if (Math.abs(shape.skew) > MAX_SKEW) {
      warnings.push(`${label}: skew ${shape.skew} outside ±${MAX_SKEW}.`);
    }
    if (shape.rotation < 0 || shape.rotation > 359) {
      warnings.push(`${label}: rotation ${shape.rotation} outside 0–359.`);
    }
    if (shape.fill === "white" && !shapes.some((below) => isOnBlack(shape, below))) {
      warnings.push(`${label}: white on no black shape, invisible on the white ground.`);
    }
    shapes.push(shape);
  });
  if (shapes.length === 0) warnings.push("No drawable shapes.");
  return { shapes, title, warnings };
}

// Unit shapes centred on (0, 0); the triangle on its centroid, apex up.
const UNIT_SHAPES = {
  circle: '<circle r="0.5"',
  square: '<rect x="-0.5" y="-0.5" width="1" height="1"',
  triangle: '<polygon points="0,-0.6667 0.5,0.3333 -0.5,0.3333"',
};

// SVG applies transforms right to left: scale, then skew, then rotate, then move.
// Shapes may run over the edge; the SVG viewport crops them.
// Only validated numbers and known kinds and fills reach this markup.
function renderSvg(shapes) {
  const elements = shapes.map(
    (shape) =>
      `${UNIT_SHAPES[shape.kind]} fill="${shape.fill === "white" ? "#fff" : "#000"}" ` +
      `transform="translate(${shape.x} ${shape.y}) rotate(${shape.rotation}) skewX(${shape.skew}) scale(${shape.width} ${shape.height})"/>`,
  );
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${CANVAS_WIDTH} ${CANVAS_HEIGHT}" width="297mm" height="420mm">` +
    `<rect width="${CANVAS_WIDTH}" height="${CANVAS_HEIGHT}" fill="#fff"/>` +
    `${elements.join("")}</svg>`
  );
}

async function loadSvgImage(svgText) {
  const image = new Image();
  image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgText)}`;
  await image.decode();
  return image;
}

// The image is drawn at one height; the width follows the A3 ratio.
async function renderCanvas(svgText, height) {
  const image = await loadSvgImage(svgText);
  const canvas = document.createElement("canvas");
  canvas.height = height;
  canvas.width = Math.round((height * CANVAS_WIDTH) / CANVAS_HEIGHT);
  canvas.getContext("2d").drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas;
}

// What the Critic sees: the work as a PNG, without the data: prefix.
async function renderPngBase64(svgText) {
  const canvas = await renderCanvas(svgText, CRITIC_IMAGE_HEIGHT);
  return canvas.toDataURL("image/png").split(",")[1];
}

// Show and #choose only: every prompt starts the same way, so the label drops it.
function getPromptLabel(text) {
  const label = text.replace(/^(Visualize|Visualisiere) /, "").replace(/\.$/, "");
  return label.charAt(0).toUpperCase() + label.slice(1);
}

// Model text only ever goes in via textContent.
function appendElement(parent, tagName, text = "", className = "") {
  const element = document.createElement(tagName);
  element.textContent = text;
  if (className) element.className = className;
  parent.append(element);
  return element;
}

// ---------- Look ----------

const BAYER_MATRIX = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
];
const DITHER_MS = 1100;

function isReducedMotion() {
  return matchMedia("(prefers-reduced-motion: reduce)").matches;
}

// Ordered dither: a grey turns into a dot where it is darker than the matrix cell.
function isDitherDot(brightness, x, y) {
  return brightness < (BAYER_MATRIX[y % 4][x % 4] + 0.5) / 16;
}

// The blur makes greys out of black and white, the dither turns them into dots.
function drawDithered(canvas, image, cell, blur) {
  const columns = Math.ceil(canvas.width / cell);
  const rows = Math.ceil(canvas.height / cell);
  const small = document.createElement("canvas");
  small.width = columns;
  small.height = rows;
  const smallContext = small.getContext("2d", { willReadFrequently: true });
  smallContext.fillStyle = "#fff";
  smallContext.fillRect(0, 0, columns, rows);
  // shortcut: Safari before 18 ignores canvas filters, the dots then come out sharp.
  smallContext.filter = `blur(${blur / cell}px)`;
  smallContext.drawImage(image, 0, 0, columns, rows);
  const pixels = smallContext.getImageData(0, 0, columns, rows).data;
  const context = canvas.getContext("2d");
  context.fillStyle = "#fff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = "#000";
  for (let y = 0; y < rows; y += 1) {
    for (let x = 0; x < columns; x += 1) {
      if (isDitherDot(pixels[(y * columns + x) * 4] / 255, x, y)) {
        context.fillRect(x * cell, y * cell, cell, cell);
      }
    }
  }
}

// Display only: a canvas over the finished SVG resolves from coarse dots into it,
// then goes. The SVG itself, downloads and the Critic's image are never touched.
async function ditherIn(svgElement) {
  const host = svgElement.parentElement;
  const rect = svgElement.getBoundingClientRect();
  if (isReducedMotion() || !host || rect.width === 0) return;
  host.classList.add("dither-host");
  const hostRect = host.getBoundingClientRect();
  const scale = Math.min(devicePixelRatio, 2);
  const canvas = document.createElement("canvas");
  canvas.className = "dither-canvas";
  canvas.width = Math.round(rect.width * scale);
  canvas.height = Math.round(rect.height * scale);
  Object.assign(canvas.style, {
    left: `${rect.left - hostRect.left - host.clientLeft + host.scrollLeft}px`,
    top: `${rect.top - hostRect.top - host.clientTop + host.scrollTop}px`,
    width: `${rect.width}px`,
    height: `${rect.height}px`,
  });
  const image = await loadSvgImage(svgElement.outerHTML);
  host.append(canvas);
  const startedAt = performance.now();
  await new Promise((resolve) => {
    const step = (now) => {
      const progress = Math.min(1, (now - startedAt) / DITHER_MS);
      const eased = 1 - (1 - progress) ** 3;
      const cell = Math.max(1, Math.round((16 - 15 * eased) * scale));
      drawDithered(canvas, image, cell, 70 * scale * (1 - eased));
      if (progress < 1 && canvas.isConnected) requestAnimationFrame(step);
      else resolve();
    };
    requestAnimationFrame(step);
  });
  canvas.remove();
}

// A line types in behind a block cursor; a newer line on the same element stops it.
// The whole line takes at most totalMs, so it never outruns the show's reading time.
function typeText(element, text, totalMs = 1500) {
  const token = {};
  element.typeToken = token;
  const textNode = document.createTextNode("");
  const cursor = document.createElement("span");
  cursor.className = "type-cursor";
  element.replaceChildren(textNode, cursor);
  if (isReducedMotion()) {
    textNode.data = text;
    return;
  }
  const characterMs = Math.min(32, totalMs / Math.max(1, text.length));
  let index = 0;
  const step = () => {
    if (element.typeToken !== token) return;
    index += 1;
    textNode.data = text.slice(0, index);
    if (index < text.length) setTimeout(step, characterMs);
  };
  step();
}

// ---------- Votes ----------

function formatShare(part, whole) {
  return `${Math.round((100 * part) / whole)} %`;
}

// Totals over votes: which side felt more creative, and how often a guess found the AI.
function countVoteTotals(votes, worksById) {
  const counts = { voteCount: 0, human: 0, machine: 0, equal: 0, guessCount: 0, correct: 0, unknown: 0 };
  for (const vote of votes) {
    const pair = vote.workIds.map((workId) => worksById.get(workId));
    if (pair.some((work) => !work)) continue;
    const humanLetter = pair[0].author === "human" ? "a" : "b";
    counts.voteCount += 1;
    if (vote.creative === "equal") counts.equal += 1;
    else if (vote.creative === humanLetter) counts.human += 1;
    else counts.machine += 1;
    if (vote.guess === "unknown") {
      counts.unknown += 1;
    } else {
      counts.guessCount += 1;
      if (vote.guess !== humanLetter) counts.correct += 1;
    }
  }
  return counts;
}

// ---------- Station ----------

// The station's home hands its language to Draw and Vote as ?lang=de.
function getStationLanguage() {
  return new URLSearchParams(location.search).get("lang") === "de" ? "de" : "en";
}

// Idle or done: back to the home of the station, in English for the next visitor.
function goStationHome() {
  location.href = "station.html";
}

// ---------- Model answers: the studio and the station's Critic ----------

function extractJson(text) {
  const candidates = [
    text,
    text.match(/```(?:json)?\s*([\s\S]*?)```/)?.[1],
    text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1),
  ];
  for (const candidate of candidates) {
    if (!candidate) continue;
    try {
      return JSON.parse(candidate);
    } catch {
      // try the next candidate
    }
  }
  return null;
}

// Every answer is streamed, so the status line can show progress.
// readEvent turns one provider event into { text, thinking, isCutOff }.
async function postModel(url, headers, body, onProgress, readEvent) {
  const response = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body: JSON.stringify({ ...body, stream: true }),
  });
  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`HTTP ${response.status} from ${url}: ${errorText.slice(0, 500)}`);
  }

  // Server-sent events: one "data: {json}" line per piece of text.
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = "";
  let fullText = "";
  let thinkingCount = 0;
  let isCutOff = false;
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += value;
    const lines = buffer.split("\n");
    buffer = lines.pop();
    for (const line of lines) {
      const data = line.startsWith("data:") ? line.slice(5).trim() : "";
      if (!data || data === "[DONE]") continue;
      const piece = readEvent(JSON.parse(data));
      fullText += piece.text;
      thinkingCount += piece.thinking.length;
      isCutOff ||= piece.isCutOff;
      onProgress(fullText, thinkingCount);
    }
  }
  return { text: fullText, thinkingCount, isCutOff };
}

// Agents think aloud before their JSON block.
function getThoughts(text) {
  const end = text.search(/```|\{/);
  return (end === -1 ? text : text.slice(0, end)).trim();
}

// For display only: the key marker goes, the run log keeps it.
function formatThoughts(text) {
  return text.replace(/^\* /gm, "");
}

// Key thoughts are marked with "* "; the run log keeps every line.
function getKeyThoughts(text) {
  const lines = getThoughts(text)
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
  const keyLines = lines
    .filter((line) => line.startsWith("* "))
    .map((line) => line.slice(2).trim());
  if (keyLines.length > 0) return keyLines.join("\n");
  return (lines[0] ?? "").replace(/^[-*]\s*/, "");
}

// Two sub-scores from the Critic; the code, not the model, computes promptScore.
function readCritique(critiqueText) {
  const critique = extractJson(critiqueText);
  const compositionScore = Number(critique?.compositionScore);
  const feelScore = Number(critique?.feelScore);
  return {
    rawText: critiqueText,
    thoughts: getThoughts(critiqueText),
    analysis: critique?.analysis ?? "",
    compositionScore,
    compositionReason: critique?.compositionReason ?? "",
    feelScore,
    feelReason: critique?.feelReason ?? "",
    feedback: critique?.feedback ?? "",
    say: typeof critique?.say === "string" ? critique.say : "",
    promptScore: computePromptScore(compositionScore, feelScore),
    promptScoreSource: "computed: mean of compositionScore and feelScore",
  };
}

function computePromptScore(compositionScore, feelScore) {
  return Number.isFinite(compositionScore) && Number.isFinite(feelScore)
    ? Math.round((compositionScore + feelScore) / 2)
    : NaN;
}

// ---------- The stations' models ----------

// The iPad cannot reach Ollama on the Mac: server.py passes these calls on.
// STATION_CRITIC is the studio's default Critic; keep it in step with DEFAULT_AGENT_CONFIG.
const STATION_CRITIC = {
  model: "qwen3-vl:8b-instruct",
  reasoningEffort: "none",
  temperature: 0,
  maxTokens: 4000,
};
// The simulated audience: the same model, sampled at 1 so its votes vary like a crowd's.
const STATION_AUDIENCE = {
  model: "qwen3-vl:8b-instruct",
  reasoningEffort: "none",
  temperature: 1,
  maxTokens: 1500,
};

// agents/<name>.md with its {{NAME}} placeholders filled from settings.
async function loadStationPrompt(agentName, settings) {
  const response = await fetch(`agents/${agentName}.md`, { cache: "no-store" });
  if (!response.ok) throw new Error(`agents/${agentName}.md not loaded`);
  return (await response.text()).replace(/\{\{(\w+)\}\}/g, (placeholder, name) =>
    name in settings ? String(settings[name]) : placeholder,
  );
}

// The images come first, in order; the answer streams to onText.
async function callStationModel(config, system, text, imagesBase64, onText = () => {}) {
  const images = imagesBase64.map((imageBase64) => ({
    type: "image_url",
    image_url: { url: `data:image/png;base64,${imageBase64}` },
  }));
  const answer = await postModel(
    "/model",
    {},
    {
      model: config.model,
      max_tokens: config.maxTokens,
      temperature: config.temperature,
      reasoning_effort: config.reasoningEffort,
      messages: [
        { role: "system", content: system },
        { role: "user", content: [...images, { type: "text", text }] },
      ],
    },
    onText,
    (event) => ({
      text: event.choices?.[0]?.delta?.content ?? "",
      thinking: "",
      isCutOff: event.choices?.[0]?.finish_reason === "length",
    }),
  );
  return answer.text;
}

// A vote of the simulated audience, not of a person; older votes have no voter.
function isPersonVote(vote) {
  return vote.voter !== "synthetic";
}
