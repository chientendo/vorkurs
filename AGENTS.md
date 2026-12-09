# VORKURS · machine loop

Prototype, step 1 of VORKURS (TNB3, Truly New Bauhaus), called PRIMITIVES
until 7 Dec 2026. Three AI agents
answer a prompt with black circles, squares and triangles on an A3 canvas.
The concept lives, still under the old name, in the TNB project doc
`primitives/primitives.md` and on Notion (Truly New Bauhaus → Konzepte →
PRIMITIVES).

Read this file before changing anything here. It is for people and coding
agents alike.

## Run

```sh
cd "/Volumes/KD HTW/BK30 Hauptprojekt 01 – Truly New Bauhaus/vorkurs"
python3 server.py
```

Or double-click `start.command` in Finder: it starts the same server and
opens the page. Close its Terminal window to stop the server.

By default all three agents use a local model through Ollama, so start it and
pull the model first:

```sh
ollama pull qwen3-vl:8b-instruct
```

Open <http://localhost:8080>. If you switch an agent to Claude, add the
Anthropic API key under Settings once; it stays in this browser's
`localStorage` and nowhere else. An agent config saved earlier in the browser
wins over the default: use "Reset config" to get the default back.

- Self-check: <http://localhost:8080/#selfcheck> shows "Self-check passed." or
  the failing check.
  The stations have their own: `draw.html#selfcheck`, `vote.html#selfcheck`,
  `archive.html#selfcheck`.
- Opening `index.html` by double-click does not work: browsers block loading
  `agents/*.md` from `file://`.

## Files

| File | What it is |
| --- | --- |
| `index.html` | The studio: the machine loop, show view and `#choose`. |
| `station.html` | The station's home on the iPad: Draw or Vote. |
| `draw.html` | Draw, part of the station: people draw a work by hand. |
| `vote.html` | Vote, part of the station: a human and a machine work, side by side. |
| `archive.html` | The archive wall: every work, ranked, and the numbers wall. |
| `shared.js` | Canvas, vocabulary, prompt pool, `readComposition`, `renderSvg`; used by all pages. |
| `style.css` | Font faces and the stations' look. |
| `agents/ideator.md` | System prompt of the Ideator. |
| `agents/maker.md` | System prompt of the Maker. |
| `agents/critic.md` | System prompt of the Critic. |
| `assets/SpaceGrotesk-*.ttf` | Page font: Regular, Medium, Bold (SIL OFL, see `assets/OFL.txt`). |
| `assets/IBMPlexMono-*.ttf` | Mono font for labels, numbers, thoughts: Regular, Medium (SIL OFL, see `assets/OFL-IBMPlexMono.txt`). |
| `server.py` | Serves this folder on port 8080, holds the visitors' next prompt (`/next-prompt`), passes the station's model calls to Ollama (`/model`) and stores works and votes in `data/`. Python standard library only. |
| `start.command` | Double-click in Finder: starts `server.py` and opens the page. |
| `AGENTS.md` | This file. |

`data/` (works and votes, one JSON file each) is made by `server.py` and stays
out of git.

`{{NAME}}` in an agent file is replaced with the constant of the same name
from `SETTINGS` in `index.html`. Change numbers there, never in the agent
files, so prompt and code cannot drift apart. Agent files are reloaded on every
run; no page reload needed.

## The loop

1. **Ideator** (divergent): first thinks in short lines, key ones marked `* `
   and streamed live into the page, the rest (`- `) only into the log; then
   finds `APPROACH_COUNT` approaches to the prompt, chooses one itself and says
   why. Thoughts and all approaches are logged.
2. **Maker** (convergent): a designer, not an executor. Its prompt has a
   compact design section (contrast, tension, weight and balance, relations,
   gestalt, grid, empty space and edge, scale) and a section "From the
   Vorkurs" (see Design knowledge below). It thinks first in short lines
   (`* ` key, shown live; `- ` detail), then answers with its own `grid`, the
   composition (JSON) and a title. The approach's idea and principle bind it;
   the form is its own.
3. **Critic**, one call: sees only the rendered PNG and the original prompt,
   never the approach, the title or earlier attempts. It thinks first in short
   lines (`* ` key, shown live; `- ` detail; saved as `critique.thoughts`),
   then analyzes the work and gives `compositionScore` and `feelScore`
   (0–100, each with a reason) plus feedback. **The code** computes
   `promptScore` as their rounded mean. Its thoughts are for the audience;
   the Maker gets only the feedback. To change the criteria later, edit
   `critic.md` (steps 2–3 and the JSON), `computePromptScore`,
   `describeSubscores`, the critique object in `runLoop` and the Critic stage
   line (`renderCriticStage`, `SHOW_LABELS`).
4. Below `SCORE_THRESHOLD` (95) the Maker revises the same concept. It always
   revises the concept's **best** draft so far (`isBetterDraft`), not the
   last one: a worse attempt is set aside, and the Maker is told so. It gets
   that best draft, its rendered image, its feedback, any rule warnings,
   its standing (last score, the concept's best, attempts without gain) and
   its last `HISTORY_LENGTH` (3) attempts as text: level, result, changes.
   It answers with a `changes` list first, then the shapes. The **level**
   says how far the revision must go: `refine`, then `bold` after
   `BOLD_AFTER` (2) attempts without gain (at least half the shapes or the
   arrangement), then `radical` after `RADICAL_AFTER` (4) (rebuild, same
   approach). The Critic's feedback is "Diagnosis: … Suggestion: …", at most
   40 words, the suggestion optional and within the vocabulary. The Maker
   takes a `stance` toward it and toward a `steer` note: `follow`, `adapt` or
   `reject`, with `stanceReason`; with `adapt` or `reject` its `say` says so.
   Rejecting does not lower the level.
5. **Rescue:** after two attempts in a row without a better score (and once
   more before the concept closes), the Ideator is called with the prompt, the
   approach, the rendered image, the Critic's feedback and the scores. It
   either gives one note for the next revision (`steer`, a suggestion the
   Maker weighs like feedback) or, if the idea itself
   is exhausted, closes the concept early and hands over a fresh approach
   (`switch`). At most two rescues per concept; a rescue never resets the
   stagnation count. Its thoughts are shown, its `say` is voiced, the note goes
   only to the Maker.
6. **Stagnation:** after `STAGNATION_LIMIT` (5) attempts in a row without a new
   best score for the concept (unreadable attempts count), the concept is
   closed. The Ideator is called with `Task: switch`: it gets every closed
   concept with its best score and the Critic's last feedback, plus the
   untried approaches, thinks out loud and picks one or proposes new ones.
   Closed concepts can never be chosen again (one retry, then the run stops).
   The Maker starts the new concept fresh.
7. **Attempt limit:** the run ends at the threshold, with **Stop after this
   attempt**, or after `MAX_ATTEMPTS` (20) attempts. Why 20: of 27 saved runs
   that reached the threshold (4–9 Dec 2026), 23 did so within 19 attempts;
   the other four took 29 to 89. A model call took a median 37 s per attempt,
   so 20 attempts are about 12 minutes plus the show's pace.
8. **Final:** the attempt that reached the threshold. If stopped by hand or
   at the limit, the best attempt of the whole run (earlier one on a tie),
   marked in `final.selection` (`"stopped by hand: best of N attempts"` or
   `"attempt limit: best of N attempts"`) and on the page as "best of N
   attempts". That is a best-of; say so wherever the final is shown.

The `promptScore` measures fit to the prompt as the Critic judges it, not
creativity in general.

**Design knowledge.** All three prompts share one design vocabulary, so the
Critic's diagnosis names causes in the terms the Maker thinks in. It comes
from the Bauhaus preliminary course, condensed into rules for circles,
squares and triangles, in our own words: Itten's contrasts and the character
of forms, Klee's form as movement and balance under gravity, Kandinsky's
weighted sheet (top light, bottom heavy, left open, right closed) and the
character of angles, Albers' economy and the gap as a form. Each agent gets
it for its role: the Ideator as a source of ideas and a strategy ("a Vorkurs
exercise"), the Maker as tools ("From the Vorkurs"), the Critic as terms for
reading ("Reading the image"), with the note that they describe and are not a
checklist; it still scores fit to the prompt. Klee's and Kandinsky's books are
in the public domain, Itten's and Albers' are not: paraphrase their ideas,
never paste their text. Added 9 Dec 2026; compare feedback and scores before
and after.

The Ideator's thoughts are what the model writes as part of its answer, asked
for by its prompt. They are its stated reasoning, not a view into how the model
actually computes. Present them that way.

## Composition format

Vocabulary 1.3:

```json
{
  "shapes": [
    {
      "kind": "square",
      "x": 1788,
      "y": 2275,
      "width": 700,
      "height": 606,
      "skew": -30,
      "rotation": 150,
      "fill": "black"
    }
  ],
  "grid": { "columns": 6, "rows": 8, "margin": 150 },
  "stance": "adapt",
  "stanceReason": "…",
  "changes": ["…"],
  "title": "At most five words",
  "say": "I …"
}
```

- `grid`: the Maker's own grid, in every answer, may change between
  revisions. Columns and rows from the margin inward, no gutters. The code
  saves it and counts `shapesOnGrid`: centre or an edge within 1 % of the
  canvas width of a grid line, on both axes (skew and rotation ignored).
  Information only; nothing snaps. **Show grid** in the viewer draws it; never
  in downloads, the Critic's image or the show.
- `stance`, `stanceReason`, `changes`: only in revisions. Missing grid,
  stance or changes become warnings.
- The Maker's answer begins with its thoughts; `extractJson` finds the JSON
  after them. They are saved as `draft.thoughts`.

- Canvas: `viewBox 0 0 2970 4200`, A3 portrait, 1 unit = 0.1 mm, origin top
  left, y down, white ground.
- `x`, `y`: centre (triangle: centroid).
- `width`, `height`: size before skew and rotation (circle → ellipse,
  square → rectangle; triangle: base and height, equilateral at
  `height = width × 0.866`). Must be positive: no mirroring.
- `skew`: degrees, ±`MAX_SKEW` (60). `rotation`: degrees clockwise; at 0 the
  triangle points up.
- Order: size, then skew, then rotate, then move. `renderSvg` does this with one
  SVG `transform` on a unit shape.
- `fill`: `"black"` or `"white"`. White is visible only on black.
- Array order is layer order: last on top.
- Older runs with `size` are read as undeformed shapes.
- Example, an isometric cube face: `width 700`, `height 606`, `skew -30`,
  `rotation` 30 (top), 90 (left) or 150 (right). Tested on 4 Dec 2026; not given
  to the Maker as a recipe, to keep compositions diverse.
- Any kind, any number of times, no upper limit. In practice `maxTokens` caps
  it; that value is saved with the run.
- Shapes may extend beyond the canvas; the edge crops them. This is a means of
  composition, not a rule break.

**Reading is lenient.** `extractJson` finds JSON even inside a code block or
text. `readComposition` draws what can be drawn and reports everything else as
a warning: unknown kinds, missing `x`/`y`/`width`/`height` and negative
sizes are skipped, a missing `rotation` becomes 0, an unknown `fill` is drawn
black, and sizes outside `MIN_SIZE`–`MAX_SIZE`, skew beyond `MAX_SKEW` and
non-integer values are drawn as given. A white shape that overlaps no black
shape drawn before it gets a warning: it is invisible (overlap is
overestimated with a circle around each shape, so the warning never fires
falsely but may miss a case). Nothing is corrected silently. An
answer counts as a failed attempt when it has no readable JSON, or when
nothing on it would be visible: no black shape at all, since a white shape
vanishes on the white ground. That second case skips the Critic — an empty
page is never judged or scored.

**Change between drafts.** Each revision saves `draft.level`,
`draft.changes` and `draft.change`, measured against the draft it revised (the
concept's best so far) by list position: `addedCount`, `removedCount`, `changedCount`,
`averageMove` (units) and `isIdentical`. A missing `changes` list and
identical shapes become warnings; nothing is rejected. The `changes` list
stands under the newest work in the Maker panel and in the viewer; the level
shows in the run strip and on the score's hover. Not shown in the show view.
Baseline before this, 295 revisions from 25 saved runs (7 Dec 2026): 10 %
identical, median 40 % of shapes changed, median movement 0, score change
median 0.

**Layout told to the Maker.** Every drawn draft saves `draft.layout`,
measured on the work drawn `LAYOUT_MEASURE_HEIGHT` (420) pixels high, so
white cuts and the crop at the edge count: `blackShare` (% of the sheet),
`spanWidth` and `spanHeight` (how far the black reaches, % of width and
height) and `centreX`, `centreY` (its centre of weight, % from left and top;
`null` on an empty page). In a revision the Maker reads these numbers for the
draft it revises and, for its last revision, the average move in mm and how
many shapes it changed (`describeLayout`). Facts, not rules: its prompt says
small and scattered is a decision, not a default. Why: 104 drafts from 10 runs
(6–7 Dec 2026) spanned a median 24 % of the sheet with 6 % black, and a
revision moved shapes a median 6.7 mm.

## Models

Each agent has its own entry in the agent config (Settings, JSON):

| Field | Meaning |
| --- | --- |
| `provider` | `"anthropic"` or `"openaiCompatible"` |
| `model` | model name of that provider |
| `temperature` | sampling temperature; optional, left out of the request when missing |
| `maxTokens` | answer length limit |
| `baseUrl` | only for `openaiCompatible`, e.g. `http://localhost:11434/v1` |
| `effort` | optional, only for `anthropic`; sent as `output_config.effort` (`low` to `max`). Claude Opus 5.5 and Sonnet 5.5 always think and reject `temperature`: leave `temperature` out for them, and give `maxTokens` room for the thinking. |
| `reasoningEffort` | optional, only for `openaiCompatible`; sent as `reasoning_effort`. `"none"` turns hidden thinking off (Ollama), so it cannot use up `maxTokens` and leave an empty answer. |

The config and the filled agent prompts are saved with every run.

**Model switch:** Settings has one select per agent (Ideator, Maker, Critic
model): Local (the default entry), Local gemma3 12b, or Claude Haiku 5.5,
Sonnet 5.5 or Opus 5.5. Choosing one rewrites that agent's entry in the config
and saves it. An entry edited by hand shows as "Custom"; picking a preset again
replaces the edit.

Gemma (`ollama pull gemma3:12b`) is offered as a Critic. On 7 Dec 2026 it
was re-run on six saved drafts, each also shifted 2 % or enlarged 5 %. Its
score for one draft varied by about 11 points, against 22 for qwen3-vl 8b; it
took about 15 s per verdict and fits in 24 GB next to the 8B. It scored near-empty
pages low, but it is strict: its highest score was 82, so 95 may not be
reachable with it.

Claude instead of the local model (per agent):

```json
"maker": {
  "provider": "anthropic",
  "model": "claude-opus-5-5",
  "effort": "medium",
  "maxTokens": 16000
}
```

The Claude API needs a key from the Claude Console (platform.claude.com); it
is billed separately from a claude.ai subscription.

The Maker (in revisions) and the Critic receive images, so they need
a vision model.

### Local models

Ollama, LM Studio and the llama.cpp server speak the OpenAI chat API:

```json
"critic": {
  "provider": "openaiCompatible",
  "baseUrl": "http://localhost:11434/v1",
  "model": "qwen3-vl:8b-instruct",
  "reasoningEffort": "none",
  "temperature": 0,
  "maxTokens": 4000
}
```

- **Ollama:** `ollama pull qwen3-vl:8b-instruct`, then use the config above.
  If the browser reports a CORS error, start Ollama with
  `OLLAMA_ORIGINS=http://localhost:8080`.
- **Use instruct models.** Plain `qwen3-vl:8b` is the thinking variant: it
  spends its tokens on hidden thinking and ignored `reasoningEffort: "none"` in
  our test (4 Dec 2026), leaving an empty answer. Our Ideator thinks in short
  lines instead.
- **Ollama context length:** input and answer share one context window, which
  is often only 4096 tokens. The OpenAI-compatible API cannot change it per
  request, so `maxTokens` alone does not help. Raise it in the Ollama app
  (Settings → context length) or start the server with
  `OLLAMA_CONTEXT_LENGTH=32768 ollama serve`. `ollama ps` shows the value in
  use.
- **LM Studio:** start its local server; the base URL is usually
  `http://localhost:1234/v1`. Enable CORS in its server settings if needed.
- **Unsloth:** fine-tune, export as GGUF, load the GGUF into Ollama or
  LM Studio, then use it as above. A fine-tuned model is a setting like any
  other: name it clearly so the run log shows it.

### Voices

- Every agent answers with `say`: one or two spoken sentences. Ideator and
  Critic speak to the Maker ("Maker, …"); the Maker explains what it made or
  changed, without addressing the Critic. Each agent also voices its key
  thoughts (`* ` lines) as they appear, in the same voice but quieter and a
  little faster (`THOUGHT_VOICE`); detail thoughts, titles and scores are
  never spoken. Mute silences both.
- The page speaks with the browser's built-in voices (Web Speech API), one per
  agent, chosen under Settings and saved with the run (`run.voices`).
- Speech sets the pace: `callModel` waits until everything queued has been
  spoken. **Mute** turns voices off and the loop runs at full speed.
- Spoken lines are for the audience only. The Critic never receives them.
- Better voices: macOS System Settings → Accessibility → Spoken Content →
  System Voice → Manage Voices (German macOS: Bedienungshilfen → Lesen &
  Sprechen → Systemstimme → ⓘ), download "Premium" or "Enhanced"
  ("Erweitert") voices, then restart the browser. The default choice per
  agent prefers Premium, then Enhanced, then the rest; a voice picked by hand
  still wins.
- To swap the engine (Kokoro, Piper, a cloud service), change `sayAloud` only.

### Panels

- On top, the **control bar**: prompt, Run, Stop, Mute, downloads, Load run,
  Replay, timelapse, Invert, Show view, **Open station…** and Settings as a
  fold-out. Open station opens a show window (all stages or one), the station,
  the archive wall or its `#admin` in a new tab, so a run in the studio goes
  on.
- Below it, the **run strip**: prompt, concept, its best score, attempts
  without gain (`2/5`), the agent at work, and while a call runs its model,
  seconds and characters. When the run ends it shows the final and how it was
  chosen.
- Then one **panel** per agent: Ideator | Maker | Critic. Each fills the
  window height and scrolls on its own. Its newest record stands on top, the
  history below it, newest first.
  - Ideator: live key thoughts, the chosen approach, the reason and its `say`;
    the other approaches fold away. Rescues go here too.
  - Maker: while it thinks, its key thoughts live above the last work; then
    the newest work large with its title, stance, `changes` and folded
    thoughts, shown as soon as it is drawn (the score is in the Critic panel);
    after the run, the final. Below, the posters grouped by concept, newest concept on top;
    there the newest work becomes a full poster too.
  - Critic: its key thoughts live while it judges; then one compact critique
    per attempt: score, composition and feel scores with their reasons,
    feedback; the thoughts and the `analysis` fold open. A click
    elsewhere on it opens the viewer.
- **Thinking:** for an agent's whole turn, from the start of its model call
  until it speaks, through its thoughts and results on stage, that panel's
  header turns black and says "thinking..." on the right, its dots counting
  up. **Speaking:** while its `say` is spoken (or, muted, stands as a
  subtitle), the header says "speaking" and the line stands large at the top
  of the speaker's panel. Then the turn is over. An agent without a line
  stays "thinking" until the next agent starts.
- Drag the bar between two panels to move width between them (default
  25/50/25, at least 15 each). The widths stay in this browser's
  `localStorage`; they are not saved with a run. Below 900 px the panels stack.
- Before anything happens, each panel says in one muted line what its agent
  does.

### Show view

For the exhibition: one vertical screen per agent, readable from a distance.
The page as described above is the **studio view**: it runs the loop and is
the operator console.

- **Show view** in the control bar turns the studio window into the show;
  `Escape` returns. `#show` opens a window that only displays all three
  **stages** side by side; `#show=ideator`, `#show=maker`, `#show=critic`
  open one stage alone, for one screen each. Changing the hash reloads the
  page, so a new hash takes effect at once.
- Show windows must run in the same browser and profile as the studio, under
  the same address (`localhost` and `127.0.0.1` do not talk to each other).
- The studio window owns the show state and sends it to every show window on
  the same computer through `BroadcastChannel("vorkurs-show")`. A show window
  greets every 2 s and gets the current state back; it has no controls.
- **Ideator stage:** one key thought at a time, then the approach names under
  "presents n approaches", then "chooses one" while the chosen one stays. A
  rescue shows "steer" or "new concept" with the name. Its instrument band
  holds the **concept clock**. When a run ends, the stage prints the run's
  **receipt** over its whole body, line by line: prompt, each concept with its
  best score and attempts, attempts, rescues, duration, final score against
  the threshold, models, the final's title and how it was chosen. It prints
  once per run; shown again (language changed, show view reopened) it simply
  stands.
- **Maker stage:** while the Maker thinks, one key thought at a time stands
  where the work will appear; then the newest work and title; "Attempt n · time since the run
  started"; a field of thumbnails of every visible attempt that shrinks as it
  fills (at least `THUMBNAIL_MIN_COLUMNS`, 12, columns). A new attempt
  **dithers in**; the final and the thumbnails stand clean. No instrument
  band.
- **Critic stage:** while the Critic judges, one key thought at a time stands
  where the score will appear; then the newest `promptScore`, very large,
  "Composition n · Feel n" under it, and the best of the run. Its instrument
  band holds the **score trace** and the **attempt ledger**.
- Each stage has the prompt on top, with Up next on the right of the same
  line, and the agent's `say` as a subtitle at the bottom. The subtitle field
  has a fixed height sized for about 150 characters; a longer line scrolls up
  once within its reading time.
- A new visitor choice runs on all stages at once: a
  black bar with "Up next: …" right-aligned slides into the prompt line from
  the right, rests, then leaves to the left (`ARRIVAL_MS`). Skipped with
  reduced motion.
- The working, speaking or presenting stage is bright, the others dimmed; a
  stage's header turns black with "thinking · m:ss" for the agent's whole
  turn (the clock counts the turn), then "speaking" while its line is said
  (German: "denkt", "spricht"). After a run
  every stage stays bright until the next run starts.
- **Instruments** (the band between a stage's body and its subtitle, about a
  quarter of its height), drawn from `showState.attempts`, one entry per
  attempt with concept, score (`null` if failed), level and seconds since the
  run started:
  - **Concept clock:** one ring per concept, inside out; one arc per attempt,
    thicker and darker for a higher score; the newest concept cyan; a hand
    on the newest attempt. Room for `CLOCK_MIN_SLOTS` (20), then it grows.
  - **Score trace:** a bar per attempt, the threshold dashed, the best bar
    blue, the newest cyan, concept changes as dotted lines.
  - **Attempt ledger:** the last `LEDGER_ROWS` (6) attempts, newest on top in
    blue: number, time, score, level.
- Key thoughts type in behind a block cursor, within at most 1.5 s, so the
  pace stays the reading time's.
- Show windows start black; `I` switches a show window between black and
  grey, and each one keeps its choice in `localStorage`, keyed by its hash.
- Show and `#choose` drop the common "Visualize" / "Visualisiere" from the
  prompt.
- **Pace:** stage steps and subtitles join the speech queue; each stays for
  its reading time (2.5 words per second, at least 3 s), and `callModel`
  waits for the queue. This pacing applies only while a show is open, so the
  studio alone runs at full speed. The Ideator still writes everything; the
  stage shows only `* ` thoughts and names.

### Exhibition loop

- **Loop** in the control bar keeps runs coming. A run ends at the threshold
  (the struggle is the point), with Stop or at the attempt limit. After each run the
  final stays `FINAL_SECONDS` (60), then the next run starts.
- The next prompt is the visitors' choice waiting in **Up next** (one slot; a
  later choice replaces it), otherwise one the machine picks at random from
  the pool. Up next stands in the prompt line of every stage.
- **Visitors choose by drawing:** the prompt a person starts drawing on at the
  station is posted to `server.py`; the studio asks every 3 s and puts it
  into Up next. Only ids from `PROMPT_POOL` count; a choice made before the
  studio opened is ignored. The older `#choose` page (large buttons, one per
  prompt) still works the same way, but is no longer part of the exhibition.
- For the exhibition, connect the iPad by cable (USB-C Ethernet adapter) or
  through an offline Wi-Fi router of its own, and lock it to the page with
  Guided Access. Plain `python3 -m http.server` still serves the studio, but
  without `/next-prompt` nobody can choose.
- `run.promptSource` records who chose the prompt: `"studio"`, `"visitor"` or
  `"machine"`.
- Stop ends the current run (best-of, as always); the loop goes on after the
  pause. Untick Loop to end it.

### Language

- **Language** in Settings: English or German, kept in this browser. It sets
  `OUTPUT_LANGUAGE` in the agent prompts, the prompt text the agents get
  (`prompt.en` or `prompt.de`), the labels of the show view and the default
  voices: changing it picks the first voices of that language.
- Saved with the run as `run.language` and in `run.settings`. A run keeps the
  language it started with.
- The studio, timelapse and downloads stay English.
- The agents always get the full prompt, also where the show shortens it.

### Attempt posters and the viewer

- Each attempt is a poster: the image, attempt number, title, `promptScore` and
  the Critic's `feedback`. Nothing else. A rule warning adds `· !n` to the
  score; hovering it lists the warnings.
- **View**, or a click anywhere on the poster, opens one attempt in a modal:
  the work large on the left, on the right the three scores with their reasons,
  the agents' lines, the Critic's `analysis` and **Save SVG** / **Save PNG** for
  that one attempt. `Escape`, the X button or a click outside closes it.
- The Critic's `analysis` is therefore never on a poster; it is in the viewer
  and folded in the Critic panel.
- **Look:** an instrument panel. Pale grey ground, ink, thin lines, corner
  brackets, labels like "FIG. 02 / MAKER". `#0057ff` marks what can be pressed
  or stands out, cyan only what is live. The colours are CSS variables in
  `style.css`; labels say only true things, never decorative numbers.
- **Invert** switches the studio to black by swapping those variables. It is
  not saved. The work keeps its own colours: white paper, black shapes, in both
  modes.
- **Dither-in:** a new work resolves from coarse dots into the clean SVG
  (`ditherIn` in `shared.js`, about 1 s), in the studio's Maker panel and on
  the Maker stage. It is a canvas laid over the SVG for display only: the SVG,
  downloads, the Critic's image and the vote are never dithered. Skipped with
  reduced motion and for a loaded run.
- The interface uses Space Grotesk for headings, the prompt and the large
  score, IBM Plex Mono for labels, buttons, numbers, thoughts, the ledger and
  the receipt. Both are in `assets/`.

### Memory

- The page remembers across runs, in this browser's `localStorage`
  (`vorkurs.memory`): the **approaches** every run worked on (per concept:
  prompt, name, strategy, idea, attempts, best score), written when a run
  ends, and people's **judgements**.
- A **judgement** is made in the viewer: a one-line reason, then **Good** or
  **Weak**. One per attempt; judging again replaces it. It is stored with the
  Critic's analysis and score of that work, and on the draft
  (`draft.judgement`), so a downloaded run carries it. Later the voting
  station is meant to add its votes here.
- The **Ideator** gets the earlier approaches for the same prompt, with what
  people said, at the first ideation, at a switch and at a rescue, and must
  not repeat them.
- The **Critic** gets people's judgements of earlier works as text, with its
  own analysis and score of each, to learn where its taste differs. It still
  never sees anything about the work it judges.
- Agents read the newest `MEMORY_LENGTH` (20) entries. Every run saves the
  memory as it read it (`run.memory`).
- Settings shows the count and has **Export memory**, **Clear memory** (a
  debug aid, asks first) and **Import memory**. Import and Clear replace the
  memory in this browser: export first to keep it.

### Timelapse

- **Make timelapse video** turns the current run into a video, rebuilt from the
  run data, not recorded from the screen: a title card, a card per concept
  with the Ideator's line, every attempt (0.5 s) with attempt, concept, score,
  title and the Critic's line, then the final (3 s) with its selection, then
  the run's receipt (6 s).
- It has the show's dark look (`VIDEO_COLORS`): figure labels, corner
  brackets, Plex Mono and Space Grotesk. Each attempt dithers in over its
  first 40 %, the final stands clean, and under every work the score trace
  shows the run up to that attempt.
- 1080 × 1766 px. MP4 where the browser records it, otherwise WebM.
- It records in real time: keep the tab visible, hidden tabs slow down timers.
- No sound: browser voices cannot be recorded.
- **Load run (.json)** opens a saved run, also older ones, and fills the
  panels as if it had just finished; then the video and downloads work on it.
  Older runs with one model-given `matchScore` get a `critique` whose
  `promptScoreSource` says so; they have no composition and feel scores.

### Replay

- **Replay** in the control bar plays the current run again, usually one
  opened with **Load run**: the same steps in the same order (ideation,
  concept, each draft and its critique, rescues, final), with thinking
  headers, key thoughts, voices and show pacing as in a live run. No model is
  called, so Ollama need not run.
- Each model call is stood in for by `REPLAY_THINKING_MS` (2 s) of
  "thinking". The voices and language are the current Settings, not the
  run's. The show clock counts from the replay's start.
- **Stop** jumps to the end and shows the whole run. A replay changes
  nothing: no memory, no new run data.

## Stations and archive

Next to the studio, people draw too, and visitors vote on human against machine
works. Visitors meet two things, both served by the same `server.py` to a
browser on the same network:

- **The station**, one iPad: `http://<mac name>:8080/station.html`. Its home
  has two large buttons, **Draw** (`draw.html`) and **Vote** (`vote.html`),
  and an EN/DE switch; the language goes along as `?lang=de`. Both pages have
  **Home** and go home by themselves when idle, where the home turns back to
  English after 90 s.
- **The archive wall**, its own screen: `/archive.html`.

The studio's **Open station…** opens either in a new tab.

### Draw (`draw.html`)


- iPad (touch) or mouse, pointer events. A3 portrait, the same vocabulary as
  the machine.
- **Start:** the station offers the prompt with the fewest human works;
  "Choose another prompt" lists the pool. The prompt a person starts drawing
  on is posted to `/next-prompt`, so the machine works on it next.
- **Drawing:** Circle, Square, Triangle add a shape in the middle. Drag a
  shape to move it. The selected shape has three handles: the corner for size,
  the top to skew, the one above to turn (snaps to 15°). Black / White, To
  front / To back, Delete, Undo. The controls keep the rules: size within
  `MIN_SIZE`–`MAX_SIZE`, skew within ±`MAX_SKEW`, no mirroring. Shapes may
  leave the paper; the grey room around it shows the cropped parts faintly.
- **Finish** needs at least one black shape. Then a title of at most
  `MAX_TITLE_WORDS` (5) words, required. One work per visitor, no time limit.
- Saved: shapes, title, `promptId`, `language`, `durationSeconds` (from
  Start drawing to Save) and `editCount` (every gesture, button and undo).
- Idle: 3 min without a touch while drawing or titling discards the work and
  goes home; 90 s on the start screen, the prompt list or the end screen goes
  home (not while the Critic works). Close on the end screen goes home. Home stands only before drawing
  starts, so a tap never throws a work away.

### Machine works

Only a run's final goes to the archive. The studio posts it when a run ends.
For an older run: Load run, then **Add final to archive**. The server keeps
one work per run (`run.startedAt`), so sending one twice is harmless. A
stopped run's final is a best-of, by hand or at the attempt limit; the
stations say which (`getSelectionKey` in `shared.js`).

### The Critic on request

- After saving, the end screen offers **Hear the Critic**. Only if the visitor
  asks, the Critic judges the work exactly as it judges the Maker: only the
  rendered image and the prompt, never that a person made it. People's earlier
  judgements stay in the studio's browser, so the station's Critic does not
  get them.
- The iPad cannot reach Ollama on the Mac, so Draw calls `POST /model` and
  `server.py` passes the call on to the local Ollama (`OLLAMA_URL`), never to
  an address from the request. The model is `STATION_CRITIC` in `shared.js`,
  the studio's default Critic: keep the two in step. A Claude Critic is not
  offered here, since the API key stays in the studio's browser.
- Its key thoughts type in, then the score, composition and feel, and its
  `say` (or the feedback), spoken with a browser voice of the station's
  language. Idle waits while the Critic works.
- Ollama answers one call after another, so a run in the studio slows down
  while the station's Critic works. The studio and the show do not change.
- The critique is stored on the work (`POST /works/<id>/critique`), with the
  filled prompt and settings. Without a readable score nothing is stored.
- Keep in mind: a machine final reached the archive only after the Critic
  scored it 95 or more, a human work is one try. The scores are not a fair
  contest. The archive does not show them; Vote's reveal does.

### Vote (`vote.html`)

- One human and one machine work on the same prompt, only for prompts that
  have both. The pair whose works have the fewest votes comes first, never the
  same pair twice in a row unless it is the only one. A/B order is random.
  Titles are always shown. The prompt is the heading; under it the question
  stands in a black band with "Question 1 of 2" / "2 of 2" (then "Reveal").
  A new question flashes the band blue, so the switch to the second one is
  not missed (skipped with reduced motion). Both questions are about answers
  to that prompt.
- Tapping a work answers with its letter, like the A and B buttons. A second
  tap within `ANSWER_PAUSE_MS` (600 ms) is ignored, so a double tap does not
  answer both questions.
- First "Which feels more creative to you? A / Equal / B", then "Which one
  is from the AI? A / Don't know / B", then the reveal: Human or AI under each,
  for the machine with its attempt count and how the final was chosen, and
  the Critic's verdict (`describeCritic`): a final's last score
  (`run.finalScore`; older works have none, and nothing is shown), a human
  work's score if its maker heard the Critic, otherwise "not asked for". Only
  here, after the guess, does the Critic's score stand next to people's
  judgement; the archive wall keeps it hidden.
- The vote is saved at the reveal. The reveal then shows where the voter
  stands: so far n votes, human, AI and equal shares, and how many recognised
  the AI (`countVoteTotals` in `shared.js`, the archive's numbers; the pilot's,
  labelled, while the exhibition has no votes). Next pair takes another one,
  Skip takes a new pair without a vote.
- Idle: 90 s on a question, 30 s on the reveal, then home.

### Archive wall (`archive.html`)

- **Numbers wall:** which side people found more creative (human, AI, equal)
  and how often a guess recognised the AI, each with its count.
- **Gallery** by category and prompt. Within a prompt, works are ranked by
  their share of votes won, once they have `MIN_VOTES_FOR_RANK` (3) votes;
  "equal" counts as half a win. Each work shows title, votes and how often a
  guess took it for the AI. Never who made it, nor the Critic's score (every
  final scored 95 or more): either would spoil Vote's "which one is from the
  AI?". `#admin` shows the origin.
- Refreshes every 10 s. `archive.html#admin` adds **Hide** / **Show again** per
  work. Hidden works leave the gallery, the voting and the numbers; their file
  stays.
- **Pilot:** works and votes made before `PILOT_UNTIL` in `server.py` are
  pilot data (`isPilot`, computed when read). Their numbers never mix with the
  exhibition's; until the exhibition has votes, the wall shows the pilot's,
  labelled. Set `PILOT_UNTIL` before opening day.

### Server and data

| Endpoint | What it does |
| --- | --- |
| `GET /next-prompt`, `POST /next-prompt` | The visitors' choice for the machine's next prompt. |
| `GET /works` | All works, hidden ones left out (`?all` includes them). |
| `POST /works` | Adds a work; checks author, title, prompt id, language and shapes. |
| `GET /votes`, `POST /votes` | All votes; adds one. |
| `POST /works/<id>/hide` | `{ "isHidden": true }` hides a work, `false` shows it again. |
| `POST /works/<id>/critique` | Stores the Critic's critique on a human work. |
| `POST /model` | Passes the station Critic's call on to the local Ollama and streams the answer back. |

A work:

```json
{
  "id": "20261207T100327-4b318d",
  "createdAt": "2026-12-07T10:03:27+00:00",
  "author": "human",
  "promptId": "distance",
  "language": "de",
  "title": "At most five words",
  "shapes": [],
  "durationSeconds": 31,
  "editCount": 7,
  "isHidden": false
}
```

A machine work has no `durationSeconds` or `editCount` but
`run: { startedAt, attemptCount, selection, finalScore, models }`. Its title
may be longer, since the Maker's title is not corrected.

A human work gets `critique` once its visitor has heard the Critic: `promptScore`,
`compositionScore`, `feelScore` with their reasons, `feedback`, `analysis`,
`thoughts`, `say`, `language`, `model`, and what shaped it, as a run keeps
it: the filled `criticPrompt` and `settings`.

A vote: `id`, `createdAt`, `workIds` (A, B in the order shown), `creative`
(`"a"`, `"b"` or `"equal"`), `guess` (`"a"`, `"b"` or `"unknown"`),
`language`. No personal data.

The server checks only the shape of the data. Anyone on the station network
can post works or hide them: keep that network closed.

### Debugging

- The run strip ticks during every call: agent, model, seconds, characters
  received so far, and characters of hidden thinking if the model sends any.
- Every call is logged in `run.calls`: agent, model, seconds, characters,
  `thinkingCount`, `isCutOff`.
- Ollama's own log: `tail -f ~/.ollama/logs/server.log`. `truncated = 1` there
  means the context length cut the answer off.
- An answer cut off by its token limit shows a warning on the page.

## Writing code

Lazy senior developer rules (Ponytail):

- The smallest change that fully solves the task. Skip features nobody asked
  for, and say in one line what you skipped.
- Prefer, in order: nothing; what `index.html` already has; the browser
  platform (DOM, `fetch`, SVG, canvas); then the minimum new code.
- No dependencies, no CDN scripts, no framework, no build step, no bundler,
  no TypeScript.
- No abstraction, wrapper, option or config "for later".
- Comment only the why the code cannot show, one line. A known limit gets
  `// shortcut: <the limit>, <when to upgrade>`.
- New non-trivial logic (a parser, a branch in the loop, geometry) gets a check
  in `runSelfCheck()`.
- One HTML file per page, script and page-only style inside it. What more than
  one page needs goes to `shared.js` or `style.css`, nothing else.

Never cut:

- **Model text goes into the page only via `textContent`** (`appendElement`).
  Only `renderSvg` output, built from validated numbers, may use
  `insertAdjacentHTML`.
- **API keys** live only in `localStorage`. Never in a file, never in a run log,
  never in a commit.
- **Model output is never fixed or replaced silently.** Deviations become
  warnings; failures stay in the log.
- **Every setting that shapes the result** (constants, agent config, agent
  prompts) is saved with the run.

## Formatting

Prettier defaults, without installing Prettier:

- 2 spaces, no tabs
- double quotes; template literals only when interpolating
- semicolons
- trailing commas in multi-line lists and calls
- lines up to 80 characters. Exceptions: long strings, and data rows such as
  `PROMPT_POOL` that read better on one line.
- `"use strict";`, `const` by default, `let` only when reassigned, never `var`
- `async`/`await`, no `.then()` chains
- strict equality: `===`, `!==`

Markdown: one blank line between blocks, lines wrapped near 80 characters,
tables for anything with columns.

## Naming

- Variables and functions: `camelCase`.
- Constants that configure the experiment: `UPPER_SNAKE` (`CANVAS_WIDTH`,
  `SCORE_THRESHOLD`).
- Functions start with a verb: `renderSvg`, `readComposition`, `callModel`,
  `showDraft`.
- Booleans start with `is`, `has` or `can`: `isReadable`, `hasRotation`.
- DOM elements end in their role: `runButton`, `promptSelect`,
  `apiKeyInput`, `statusText`.
- No abbreviations. Allowed: `x`, `y`, `id`, `url`, `svg`, `png`, `json`, and
  `w` only inside one-line arrow functions.
- Plurals for arrays: `shapes`, `drafts`, `warnings`.
- Files and folders: lowercase with hyphens.
- Use the glossary words below, in code and in docs alike.

## Glossary

| Use | Meaning | Avoid |
| --- | --- | --- |
| **prompt** | The task, e.g. "Visualize loneliness." Object with `id`, `category`, `en`, `de`. | task, brief, query |
| **agent** | One of `ideator`, `maker`, `critic`. | bot, assistant, role |
| **approach** | One idea of the Ideator: `name`, `strategy`, `idea`, `principle`, `composition`. | concept, idea (as object), option |
| **ideation** | One Ideator answer: `thoughts`, `approaches`, `chosenIndex`, `reason`. A run has one per concept. | brainstorm |
| **concept** | An approach the Maker works on: `number`, `approach`, `attemptCount`, `bestScore`, `rescueCount`, `isClosed`. | idea, direction |
| **stagnation** | `STAGNATION_LIMIT` attempts in a row without a new best score; closes the concept. | plateau, stuck |
| **stance** | The Maker's answer to feedback and a `steer` note: `follow`, `adapt` or `reject`, with `stanceReason`. | verdict, response |
| **grid** | The Maker's declared grid: `columns`, `rows`, `margin`. | raster, layout |
| **level** | How far a revision must go: `refine`, `bold` or `radical`, set by the code from attempts without gain. | mode, intensity |
| **changes** | The Maker's list of what it changed in a revision, one line each. | diff, edits |
| **rescue** | An Ideator answer while the Maker is stuck: thoughts, then `mode` (`steer` or `switch`), `note`, `say`, and `approach` for a switch. At most two per concept. | help, intervention |
| **thoughts** | The Ideator's short lines before its JSON: `* ` lines are key and shown live, `- ` lines are detail for the log. | reasoning, chain of thought, log |
| **shape** | One placed form: `kind`, `x`, `y`, `width`, `height`, `skew`, `rotation`, `fill`. | element, item, figure, object |
| **kind** | `"circle"`, `"square"` or `"triangle"`. | type, form |
| **inventory** | The kinds available (`KINDS`). | palette, set |
| **composition** | The list of shapes of one draft. | artwork, piece, layout |
| **title** | The work's name, at most `MAX_TITLE_WORDS` words, set by the Maker. | caption, name |
| **draft** | One attempt of the Maker with everything about it: shapes, title, warnings, SVG, critique, `conceptNumber`. | version, iteration, sketch |
| **control bar** | The row of controls at the top of the page. | toolbar, menu |
| **run strip** | The full-width line under the control bar: where the run stands and which agent works. | status bar, header |
| **panel** | One agent's column: newest record on top, history below. | window, pane, column |
| **studio view** | The page with control bar, run strip and panels: runs the loop. | admin, dashboard |
| **show view** | The exhibition display: one stage per agent, fed by the studio. | presentation, kiosk |
| **stage** | One agent's area in the show view: prompt, its current step, subtitle. | screen (that is the hardware), slide |
| **instrument band** | The strip on a stage between its body and its subtitle, holding the stage's instruments. | HUD, widget area |
| **concept clock** | The Ideator stage's dial: a ring per concept, an arc per attempt. | radar, gauge |
| **score trace** | The Critic stage's bars of every attempt's score against the threshold. | chart, waveform |
| **attempt ledger** | The Critic stage's table of the newest attempts. | log, list |
| **receipt** | The run's summary, printed on the Ideator stage after a run. | report, bill |
| **dither-in** | A new work resolving from dots into the clean SVG; display only. | glitch, fade |
| **poster** | The grid block for one draft: image, attempt number, title, score, feedback and a View button. | card, tile, preview |
| **viewer** | The modal with one draft large, its `analysis`, and Save SVG / Save PNG. | lightbox, popup, modal |
| **attempt** | The number of a draft within the run, from 1. | round, step, try |
| **warning** | A rule deviation found while reading a composition. | error (that is for failures) |
| **critique** | The Critic's answer: `analysis`, `compositionScore`, `feelScore`, their reasons, `feedback`, and the computed `promptScore`. | match, rating, evaluation |
| **promptScore** | 0–100, computed by the code as the mean of `compositionScore` and `feelScore`. | score, matchScore, grade |
| **feedback** | What the Critic tells the Maker to change. | notes, critique (that is the whole answer) |
| **say** | An agent's spoken line to the next agent, for the audience only. | speech, message, dialogue |
| **fill** | `"black"` or `"white"`. | colour, color |
| **timelapse** | The video built from a run's drafts. | recording, movie |
| **final** | The draft that counts, with `selection` saying how it was chosen. | result, best, output |
| **run** | One pass of the loop for one prompt, saved as JSON. | session, job, experiment |
| **author** | `"human"` or `"machine"`: who made a work. | origin, source |
| **work** | One finished composition in the archive: a person's drawn at the station or a run's final. | entry, submission, piece |
| **station** | The visitors' iPad: a home with Draw and Vote (`station.html`, `draw.html`, `vote.html`). | kiosk, terminal |
| **archive wall** | The archive on its own screen: numbers and gallery. | gallery, kiosk |
| **pair** | One human and one machine work on the same prompt, shown at Vote. | match, duel |
| **vote** | One visitor's answers on a pair: `creative` and `guess`. | rating |
| **pilot** | Works and votes from before `PILOT_UNTIL`; counted apart. | test data, beta |
| **memory** | What the page keeps across runs: `approaches` and `judgements`. | history, knowledge |
| **judgement** | A person's verdict on one attempt in the viewer: `verdict` (`good` or `weak`), `reason`, with the Critic's `analysis` and `promptScore`. | rating, like, review |

## Deviations from the concept

The concept (Notion V4, 2 Dec 2026) says otherwise in eight points. These are
decisions for the prototype, made on 4 Dec 2026:

1. **A3 portrait canvas** instead of a square one.
2. **Kinds may repeat, without an upper limit.** The concept allowed each form
   at most once. This also makes prompts such as repetition and similarity
   possible.
3. **The machine revises until the Critic gives 95**, or for at most
   `MAX_ATTEMPTS` (20) attempts (changed on 4 Dec 2026 from "at most two
   revisions, like a human"; the limit added on 9 Dec 2026). The
   concept gives both sides the same two revisions; the number of attempts is
   therefore logged with every run and must be shown next to machine drafts.
4. **Lenient reading.** Rule breaks are drawn and logged as warnings; an
   unreadable answer and an all-white one count as a failed attempt.
5. **Shapes may extend beyond the canvas** and are cropped by its edge. The
   concept required every shape to stay fully inside.
6. **The machine may change its concept.** After 5 attempts without a better
   score the Ideator picks another approach. A human keeps one idea. Within
   a concept the Maker interprets the approach freely in form (7 Dec 2026).
7. **Stopping by hand picks the best attempt.** The concept rules out any
   best-of; here it happens only when a run is stopped below the threshold,
   and the final says so.
8. **Vocabulary 1.3: stretch, skew and white.** The concept forbade
   distortion and allowed black only. Now shapes may be stretched and skewed
   (affine, no mirroring, no perspective) and filled black or white, so space
   can be suggested in axonometry. The human drawing station gets the same
   means.

## Git

One commit per prototype step, message in the imperative, e.g.
`Add concept switch`. Never commit `.env`, keys or run files with
personal data.
