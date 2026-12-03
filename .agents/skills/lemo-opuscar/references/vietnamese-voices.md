# Vietnamese TTS Engines & Typography Guide

## 1. Lightweight Engine: Microsoft Edge Neural (`tools/tts_vi.py --engine edge`)

Free, zero API key, fast (~1s/line), internet required, outputs 24 kHz mono trimmed `.wav` + `dur.json` directly compatible with `mix.py`.

| Preset (`--preset`) | Edge Voice | VieNeu Voice | Rate | Best For |
|---|---|---|---|---|
| `explainer` | `vi-VN-HoaiMyNeural` | `Ngọc Huyền` | `+4%` | Giải thích kiến thức, giáo dục, SaaS, infographic |
| `tiktok` | `vi-VN-HoaiMyNeural` | `Trúc Ly` | `+12%` | Video dọc 9:16, review nhanh, hook mạnh |
| `news` | `vi-VN-HoaiMyNeural` | `Mai Anh` | `+8%` | Bản tin, caption-news, broadcast |
| `documentary` | `vi-VN-NamMinhNeural` | `Thiện Minh` | `-4%` | Phim tài liệu, lịch sử, điều tra, archive |
| `storytelling` | `vi-VN-NamMinhNeural` | `Thiền Tâm Đức` | `-2%` | Kể chuyện, hội họa, thủ công, thơ/tản văn |
| `tech` | `vi-VN-NamMinhNeural` | `Hải Đăng` | `+5%` | Dark tech keynote, HUD, sản phẩm công nghệ |

## 2. Recommended Open-Source Local Engine: VieNeu-TTS v3 Turbo (`--engine vieneu`)

- **Package & Repo:** `pnnbao97/VieNeu-TTS` (`vieneu 3.8.6`), **48 kHz high-fidelity torch-free ONNX Runtime on CPU** using `sea-g2p` (no `eSpeak NG`, no `llama-cpp-python`, no PyTorch required on CPU!). Supports natural **English–Vietnamese bilingual code-switching** (reads `"3D"`, `"API key"`, `"Gemini"`, etc. cleanly), 25 built-in Northern/Central/Southern preset voices, 3–5s zero-shot voice cloning (`--ref-audio`), and emotion cues (`[cười]`, `[thở dài]`, `[hắng giọng]`).
- **Highlighted 25 preset voices:**
  - Featured North / Neutral: `Ngọc Huyền`, `Hải Đăng`, `Trúc Ly`, `Thiện Minh`, `Mai Anh`, `Thiền Tâm Đức`, `Adam bựa`
  - Central: `Quang Sơn`, `Ngọc Trân`
  - South: `Thùy Dung`, `Thục Đoan`, `Minh Triết`, `Mỹ Duyên`, `Thái Sơn`, `Đức Trí`, `Kim Thanh`, `Adam`
  - Additional North: `Minh Đức`, `Phạm Tuyên`, `Xuân Vĩnh`, `Thanh Bình`, `Ngọc Linh`, `Đoan Trang`, `Quỳnh Anh`, `Quốc Tuấn`
- **Installation into `.venv` (Windows CPU / ONNX):**
  ```powershell
  uv pip install --python .venv\Scripts\python.exe vieneu
  ```
- **Recommended synthesis & ASR audit command:**
  ```powershell
  .venv\Scripts\python.exe tools\tts_vi.py lines.json voices --engine vieneu --preset documentary --verify-asr
  ```
  Review `voices/asr_report.json` after synthesis; if Whisper detects an unusual mispronunciation on a specific word, add a targeted `"say"` field on that line only.
- **Other optional engines:** `ElevenLabs Multilingual v2` (`ELEVENLABS_API_KEY`) and `Vbee` (`VBEE_TOKEN` + `VBEE_APP_ID`).

## 3. Vietnamese Font Pairings by Style Family (Google Fonts OFL)

Never use `core/fonts/` subsets for Vietnamese copy (missing `ă, â, đ, ê, ô, ơ, ư` and tone marks). Always load Vietnamese-full OFL fonts:

| Style Family | Recommended Vietnamese OFL Fonts |
|---|---|
| Graphic, Keynote, Screens, Data | `Be Vietnam Pro`, `Plus Jakarta Sans`, `Inter`, `Space Grotesk` |
| Code, Terminal, Blueprint, HUD | `JetBrains Mono`, `IBM Plex Mono`, `Geist Mono` |
| Editorial, Documentary, Print, Book | `Lora`, `Newsreader`, `Playfair Display`, `EB Garamond` |
| Sketch, Whiteboard, Comic, Crayon | `Patrick Hand`, `Mali`, `Pangolin`, `Baloo 2` |
