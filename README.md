# VORKURS · machine loop

Prototype, step 1 of VORKURS (TNB3, Truly New Bauhaus), formerly PRIMITIVES.
Three AI agents answer a prompt with circles, squares and triangles on an A3
portrait canvas.

- **Ideator** (divergent) thinks in short lines, finds five approaches and
  chooses one.
- **Maker** (convergent) turns it into a composition of black and white shapes.
- **Critic** sees only the rendered image and the prompt, and scores it.

The loop runs until the Critic gives 95 or the run is stopped by hand. The
Ideator rescues a stuck concept, or switches it when the idea is exhausted.

A memory in the browser keeps the approaches of earlier runs, so the Ideator
does not repeat itself, and people's judgements from the viewer, so the Critic
learns where its taste differs.

## Run

```sh
cd "/Volumes/KD HTW/BK30 Hauptprojekt 01 – Truly New Bauhaus/vorkurs"
python3 server.py
```

Or double-click `start.command` in Finder: it starts the same server and
opens the page. Close its Terminal window to stop the server.

Open <http://localhost:8080>. All three agents use a local model through Ollama
by default: `ollama pull qwen3-vl:8b-instruct`. An Anthropic API key can be
added under Settings; it stays in this browser's `localStorage`.

Self-check: <http://localhost:8080/#selfcheck>

For visitors, from the same server: `station.html`, one iPad with Draw (people
draw a work) and Vote (human against machine: which is more creative, which is
the AI), and `archive.html`, a wall with all works and the numbers. After
drawing, a visitor can hear the Critic judge their work. Works and votes are
stored in `data/`, outside git.

`AGENTS.md` is the full documentation: the loop, the composition format, the
model config, the vocabulary and the decisions behind them.

## Font

Space Grotesk is bundled in `assets/` under the SIL Open Font License
(`assets/OFL.txt`).
