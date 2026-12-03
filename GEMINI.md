# Lemo-Opuscar · Gemini 4 Neon (Extra High) / Antigravity Workspace Rules

This workspace is the **Lemo-Opuscar** code-rendered video library upgraded for **Gemini 4 Neon (Extra High)** in Antigravity, with native **Vietnamese narration & typography** support and a **Trạm AI-inspired web visualizer** (`webapp/`).

Follow [`AGENTS.md`](AGENTS.md), [`DIRECTOR.md`](DIRECTOR.md), [`TECHNIQUE.md`](TECHNIQUE.md), and [`core/README.md`](core/README.md), with the Antigravity & Vietnamese upgrades below taking precedence where they improve on the original Claude Code instructions.

## 1. Antigravity & Gemini 4 Neon Tool Mapping

| Original Claude Code / `AGENTS.md` | Antigravity / Gemini 4 Neon Equivalent |
|---|---|
| `AskUserQuestion` | Use `ask_question` for structured brief choices (or plain text when listing all 99 styles). |
| Progress tracking | Use `update_steps` + `update_focus` across the 6 production phases (Brief → Treatment → Look → Produce → Check → Deliver). |
| Image generation for `✦` styles (`text-flash-cuts`, `comic-history`, `manga-panels`) | Use Antigravity's built-in `image-generator` subagent directly (no Codex CLI or external key required). Keep `core/image/gen_image.py` only as a fallback if the user explicitly prefers Codex CLI. |
| Parallel audio / verification | Run TTS + `asr_check.py` and music/foley prep in parallel via `invoke_subagent` or background tasks. |
| Visual self-review (`DIRECTOR.md §11`, `TECHNIQUE.md §8`) | **Always** inspect rendered `styleframe.jpg`, `core/render/sheet.py` contact sheets, and `0.2s` key-action strips directly with `read_file` (multimodal vision) to catch clipped text, broken Vietnamese diacritics, low contrast, or overlap before final `mux.sh`. |

## 2. Windows Execution Environment (Important)

- **Shell:** PowerShell 5.1 is the default terminal (`;` instead of `&&` or `||`). Use Git Bash (`C:\DucSmile\Git\bin\sh.exe`) when running `.sh` scripts (`setup.sh`, `mux.sh`, `build.sh`).
- **FFmpeg 7+:** Installed locally at `.tools\ffmpeg\bin\ffmpeg.exe` and `.tools\ffmpeg\bin\ffprobe.exe` (prepending `.tools\ffmpeg\bin` to `PATH` when invoking `mux.sh` or `video.mjs`).
- **Python `.venv`:** Always run `.venv\Scripts\python.exe` (or `.venv/bin/python` inside Git Bash), never bare `python` if it resolves to the Windows Store stub.
- **Keep upstream clean:** Never edit `core/` or `styles/` for a user film — build inside `films/<name>/` and keep all new helpers in `tools/`, `webapp/`, or `.agents/`.

## 3. Vietnamese Video Production Standards

When the user writes in Vietnamese or asks for a Vietnamese film:
- **Voice (`tools/tts_vi.py`):**
  - **Recommended Local High-Naturalness Engine (`--engine vieneu`):** **VieNeu-TTS v3 Turbo (`vieneu 3.8.6`, 48 kHz torch-free ONNX/CPU, En–Vi bilingual via `sea-g2p`, zero API key, zero eSpeak NG/torch)**. Supports 25 Northern/Central/Southern preset voices (`Ngọc Huyền`, `Hải Đăng`, `Trúc Ly`, `Thiện Minh`, `Mai Anh`, `Thiền Tâm Đức`, `Thùy Dung`, `Quang Sơn`, `Ngọc Trân`, `Adam bựa`, ...), 3–5s zero-shot voice cloning (`--ref-audio`), and emotion tags (`[cười]`, `[thở dài]`). Use default fp32 ONNX (`Vieneu(backend="onnx")`) on non-VNNI CPUs.
  - **Fast Lightweight Fallback (`--engine edge`, default):** Microsoft Edge Neural (`vi-VN-HoaiMyNeural`, `vi-VN-NamMinhNeural`) via `.venv\Scripts\python.exe tools\tts_vi.py lines.json out_dir --preset explainer` (presets: `explainer`, `tiktok`, `news`, `documentary`, `storytelling`, `tech`).
  - See [`.agents/skills/lemo-opuscar/references/vietnamese-voices.md`](.agents/skills/lemo-opuscar/references/vietnamese-voices.md) for full details and font pairings.
- **ASR Pronunciation Check (`--verify-asr`):** Pass `--verify-asr` to `tools/tts_vi.py` (or run `core/tts/asr_check.py`) to transcribe each WAV with `faster-whisper` (`language="vi"`) and save `voices/asr_report.json` before rendering video. Use a per-line `"say"` field in `lines.json` **only** as a targeted override if Whisper reveals a specific mispronounced term.
- **Vietnamese Storytelling & Retention Structure (Mandatory 4-Beat Arc):**
  Every `TREATMENT.md` and `lines.json` must follow this 4-beat structure (recommend `55–65s` for analytical/explainer topics so insights breathe):
  1. **Hook (0–4s):** Open with a curiosity question, startling number, or visual paradox synced to the first camera or graphic move.
  2. **Substantive Body (2–3 cause-and-effect beats):** Never just list raw stats — pair every number or event with *why it matters*.
  3. **Climax Contrast:** Hold a crisp `0.5–0.9s` breath of silence before the sharpest visual/data comparison.
  4. **Bookend Ending & End Card (last 6–8s):** Directly answer the opening Hook, deliver one memorable takeaway sentence, and leave `1.5–2.2s` of settling music with a clean End Card (never cut abruptly right after the last spoken word).
- **Vietnamese Typography:** Always pick a Vietnamese-complete OFL typeface (`Be Vietnam Pro`, `Plus Jakarta Sans`, `Lora`, `Merriweather`, `Space Grotesk`, `JetBrains Mono`, `Patrick Hand`) — never rely on `core/fonts/` subsets for Vietnamese diacritics (`ă, â, đ, ê, ô, ơ, ư` + 5 tone marks).
- **Reading Speed (`readcheck.mjs`):** Vietnamese uses Latin script with diacritics; target ~14–15 characters/sec + 1.5 s pad (`--latin-cps 14`).
- **Maps (`DIRECTOR.md §13` override):** For Vietnamese or international films, draw coastlines/terrain without disputed political borders unless the user explicitly specifies map boundaries.
