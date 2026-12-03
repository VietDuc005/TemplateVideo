---
name: lemo-opuscar
description: Direct and produce a short film or promo video made entirely in code in any of the 99 styles of Lemo-Opuscar, optimized for Gemini 4 Neon (Extra High) in Antigravity with native Vietnamese TTS voices and local FFmpeg/Playwright rendering. Use when the user asks to create a video, short, reel, explainer, or animation from a topic or script, asks to preview templates, or wants to customize or create a film style.
---

# Lemo-Opuscar · Gemini 4 Neon Edition

Produce deterministic, code-rendered films (`16:9` or `9:16`) across **99 visual styles in 15 categories** (`styles/README.md`) without video generation models or external API keys (96/99 styles run 100% locally; the 3 `✦` styles use Antigravity's built-in `image-generator` subagent).

## 1. Environment Check (Windows & Cross-Platform)

1. Verify local tools from the repository root:
   - Windows PowerShell: `powershell -ExecutionPolicy Bypass -File .agents/skills/lemo-opuscar/scripts/setup-win.ps1`
   - Git Bash / Linux / macOS: `sh plugin/skills/lemo-opuscar/scripts/setup.sh`
2. Ensure `.tools/ffmpeg/bin` (FFmpeg 7+) is on `PATH` before running `video.mjs` or `mux.sh`.
3. Never edit `core/` or `styles/` for a user's film. Build every new film inside `films/<slug>/`.

## 2. Production Workflow (6 Steps)

Follow `AGENTS.md` + `DIRECTOR.md` + `TECHNIQUE.md`, enhanced for **Gemini 4 Neon (Extra High)**:

1. **Brief (1 round via `ask_question` or plain text):**
   - Confirm **topic/script**, **style** (from `styles/README.md`, or propose 2–3 fitting styles), **aspect ratio** (`1920x1080` default or `1080x1920` for Shorts/TikTok), **duration** (`30–60s`), and **voice/language** (default: Vietnamese via `tools/tts_vi.py` if user writes in Vietnamese).
   - For `✦` styles (`text-flash-cuts`, `comic-history`, `manga-panels`), use Antigravity's `image-generator` subagent directly (skip `codex` check unless user asks for Codex CLI).
2. **Treatment (`films/<name>/TREATMENT.md`):**
   - Write 3 candidate story structures and justify the chosen one **before** reading `styles/<slug>/DEMO.md` or `demo/`. (Exception: Edit & Documentary styles inspect `demo/tools/` material helpers first.)
   - Follow the mandatory **4-Beat Retention Arc**: (1) **Hook (0–4s)** synced to the opening visual → (2) **Cause-and-Effect Body** (stats paired with *why they matter*) → (3) **Climax Contrast** after a short breath → (4) **Bookend Ending & End Card** (answering the Hook + `1.5–2.2s` musical settle tail; target `55–65s` for analytical topics).
3. **Look & Visual Self-Check:**
   - Implement `index.html` adhering to the Page Contract (`window.READY`, `window.DUR`, `window.render(t)`, optional `window.EV`, `window.TEXTS(t)`).
   - Render style frames via `node core/render/still.mjs films/<name> ...` and **inspect the actual JPEG images with `read_file`** using Gemini 4 Neon vision to verify Vietnamese diacritics, contrast, framing, and subtitle safe zones.
4. **Storyboard (only if user requested approval):**
   - Tile 6–9 frames via `.venv/Scripts/python.exe core/render/sheet.py`, inspect with `read_file`, and pause for approval.
5. **Produce (Parallel Audio + Video):**
   - **Vietnamese Voice:** Run `.venv/Scripts/python.exe tools/tts_vi.py films/<name>/lines.json films/<name>/voices --engine vieneu --preset <preset> --verify-asr` (or `--engine edge` for lightweight fallback; see [references/vietnamese-voices.md](./references/vietnamese-voices.md)).
   - **Verify Voice & Text:** Review `voices/asr_report.json` (use targeted `"say"` per line only if needed) and run `node core/render/readcheck.mjs films/<name> --latin-cps 14`.
   - **Render Picture:** `node core/render/video.mjs films/<name> --fps 24 --workers 3 --out films/<name>/out/video.mp4`.
   - **Score, Foley & Mix:** Export cues via `node core/render/events.mjs films/<name>`, synthesize/mix with `core/audio/sfx.py` / `sampler.py` / `pluck.py` in `mix.py`, and master to `-14 LUFS` via Git Bash `sh core/render/mux.sh`.
6. **Final Review & Deliver:**
   - Run contact-sheet check (`sheet.py`) + `ffmpeg` `blackdetect` / `ebur128`, inspect the contact sheet with `read_file`, verify `films/<name>/<name>.mp4`, `poster.jpg`, `.srt`, `TREATMENT.md`, `CREDITS`, and `build.sh`.

## References & Helpers

- Vietnamese TTS engines, trending voices, and Vietnamese OFL Google Fonts map: [references/vietnamese-voices.md](./references/vietnamese-voices.md)
- Windows environment verification script: [scripts/setup-win.ps1](./scripts/setup-win.ps1)
- Local web visualizer (99 templates + live TTS tester): `node webapp/server.mjs` (`http://127.0.0.1:4173`)
