#!/usr/bin/env python3
"""Vietnamese TTS pipeline for Lemo-Opuscar (Gemini 4 Neon Edition).

Compatible with core/tts/tts_zh.py & core/tts/tts.py outputs:
  python tools/tts_vi.py lines.json out_dir [--preset explainer] [--engine edge]
  python tools/tts_vi.py --text "Xin chào" --out sample.wav [--preset tiktok]
  python tools/tts_vi.py --list-presets

Outputs:
  out_dir/<id>.wav   (24 kHz for Edge, 48 kHz for VieNeu-TTS v3 Turbo; mono float32 WAV, silence trimmed)
  out_dir/dur.json   ({ "<id>": seconds })
  out_dir/asr_report.json (optional, when --verify-asr is enabled)

Engines:
  - edge (default, free, 0 API key): Microsoft Neural Vietnamese voices
      vi-VN-HoaiMyNeural, vi-VN-NamMinhNeural + 6 tailored presets
  - vieneu (recommended open-source local 48 kHz ONNX, zero eSpeak NG/torch): pnnbao97/VieNeu-TTS v3 Turbo
      25 Northern/Central/Southern preset voices + 3-5s zero-shot cloning + emotion tags + En-Vi bilingual
  - elevenlabs (optional, requires ELEVENLABS_API_KEY env var)
  - vbee (optional, requires VBEE_TOKEN and VBEE_APP_ID env vars)
"""
import argparse
import asyncio
import hashlib
import io
import json
import os
import re
import shutil
import subprocess
import sys
import urllib.request

import numpy as np
import soundfile as sf

SR = 24000
REPO_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))

PRESETS = {
    'explainer': {
        'label': 'Ngọc Huyền / Hoài Mỹ · Explainer (Giải thích / Giáo dục)',
        'engine': 'edge',
        'voice': 'vi-VN-HoaiMyNeural',
        'vieneu_voice': 'Ngọc Huyền',
        'rate': '+4%',
        'pitch': '+0Hz',
        'desc': 'Giọng nữ chuẩn, rõ chữ, nhịp độ vừa phải cho video giải thích & kiến thức.',
    },
    'tiktok': {
        'label': 'Trúc Ly / Hoài Mỹ · TikTok / Shorts (Nhanh, cuốn)',
        'engine': 'edge',
        'voice': 'vi-VN-HoaiMyNeural',
        'vieneu_voice': 'Trúc Ly',
        'rate': '+12%',
        'pitch': '+2Hz',
        'desc': 'Nhịp nhanh, năng lượng cao cho video dọc 9:16 và review ngắn.',
    },
    'news': {
        'label': 'Mai Anh / Hoài Mỹ · Bản tin (News / Broadcast)',
        'engine': 'edge',
        'voice': 'vi-VN-HoaiMyNeural',
        'vieneu_voice': 'Mai Anh',
        'rate': '+8%',
        'pitch': '+0Hz',
        'desc': 'Rõ ràng, dứt khoát như phát thanh viên truyền hình.',
    },
    'documentary': {
        'label': 'Thiện Minh / Nam Minh · Phim tài liệu (Trầm ấm)',
        'engine': 'edge',
        'voice': 'vi-VN-NamMinhNeural',
        'vieneu_voice': 'Thiện Minh',
        'rate': '-4%',
        'pitch': '-2Hz',
        'desc': 'Giọng nam trầm, chậm rãi, uy tín cho phim lịch sử & điều tra.',
    },
    'storytelling': {
        'label': 'Thiền Tâm Đức / Nam Minh · Kể chuyện (Ấm áp, sâu lắng)',
        'engine': 'edge',
        'voice': 'vi-VN-NamMinhNeural',
        'vieneu_voice': 'Thiền Tâm Đức',
        'rate': '-2%',
        'pitch': '-1Hz',
        'desc': 'Giọng kể truyền cảm cho hội họa, thủ công & tản văn.',
    },
    'tech': {
        'label': 'Hải Đăng / Nam Minh · Tech Keynote (Hiện đại)',
        'engine': 'edge',
        'voice': 'vi-VN-NamMinhNeural',
        'vieneu_voice': 'Hải Đăng',
        'rate': '+5%',
        'pitch': '+0Hz',
        'desc': 'Nhịp gọn gàng, chuyên nghiệp cho công nghệ, HUD, keynote.',
    },
}

VIENEU_FEATURED_VOICES = [
    'Ngọc Huyền', 'Hải Đăng', 'Trúc Ly', 'Thiện Minh', 'Mai Anh',
    'Thùy Dung', 'Thiền Tâm Đức', 'Quang Sơn', 'Ngọc Trân', 'Adam bựa',
    'Minh Đức', 'Ngọc Linh', 'Đoan Trang', 'Quỳnh Anh', 'Thục Đoan',
    'Minh Triết', 'Mỹ Duyên', 'Thái Sơn', 'Adam', 'Kim Thanh',
]


def find_ffmpeg():
    """Find ffmpeg on PATH or in repo's local .tools/ffmpeg/bin."""
    exe = shutil.which('ffmpeg')
    if exe:
        return exe
    local = os.path.join(REPO_ROOT, '.tools', 'ffmpeg', 'bin', 'ffmpeg.exe' if os.name == 'nt' else 'ffmpeg')
    if os.path.isfile(local):
        return local
    return None


def rate_of(line, default):
    r = line.get('rate')
    if r is None and 'speed' in line:
        r = float(line['speed'])
    if isinstance(r, (int, float)):
        r = f'{round((float(r) - 1) * 100):+d}%'
    return r or default


def to_wav(audio_path):
    """Read WAV natively (preserving 48 kHz VieNeu audio) or decode MP3/audio via ffmpeg at 24 kHz."""
    if audio_path.lower().endswith('.wav') and os.path.isfile(audio_path):
        try:
            a, sr = sf.read(audio_path, dtype='float32')
            if a.ndim > 1:
                a = a.mean(axis=1).astype(np.float32)
            return (a.astype(np.float32), int(sr)) if len(a) else None
        except Exception:
            pass
    ff = find_ffmpeg()
    if not ff:
        sys.exit('tts_vi.py: ffmpeg is required (not found on PATH or .tools/ffmpeg/bin)')
    try:
        r = subprocess.run(
            [ff, '-y', '-loglevel', 'error', '-i', audio_path, '-ar', str(SR), '-ac', '1', '-f', 'wav', '-'],
            capture_output=True,
            check=True,
        )
    except subprocess.CalledProcessError:
        return None
    try:
        a, sr = sf.read(io.BytesIO(r.stdout), dtype='float32')
    except Exception:
        return None
    return (a, int(sr)) if len(a) else None


def plausible(decoded):
    if decoded is None:
        return False
    a, sr = decoded
    return len(a) >= 0.12 * sr and float(np.abs(a).max()) > 1e-3


def trim_silence(y, sr):
    peak = float(np.abs(y).max()) if len(y) else 0.0
    nz = np.where(np.abs(y) > peak * 0.02)[0]
    if len(nz):
        return y[max(0, nz[0] - int(0.03 * sr)): nz[-1] + int(0.10 * sr)]
    return y


async def synth_edge(text, voice, rate, pitch, out_mp3):
    import edge_tts
    part = out_mp3 + '.part'
    last = None
    try:
        for attempt in range(4):
            try:
                await edge_tts.Communicate(text, voice, rate=rate, pitch=pitch).save(part)
                if os.path.getsize(part) == 0:
                    raise OSError('edge-tts returned an empty file')
                os.replace(part, out_mp3)
                return
            except Exception as e:
                last = e
                if type(e).__name__ == 'NoAudioReceived':
                    break
                await asyncio.sleep(2.0 * (attempt + 1))
        raise last
    finally:
        if os.path.exists(part):
            os.remove(part)


def get_vieneu_engine():
    try:
        from vieneu import Vieneu
    except ImportError:
        sys.exit(
            'tts_vi.py: VieNeu-TTS (vieneu) is not installed yet.\n'
            'Install torch-free 48 kHz ONNX runtime into .venv:\n'
            '  uv pip install --python .venv\\Scripts\\python.exe vieneu\n'
            'Or use --engine edge (lightweight fallback).'
        )
    try:
        return Vieneu(backend='onnx')
    except Exception as e:
        sys.exit(f'tts_vi.py: could not initialize VieNeu-TTS ONNX backend: {e}')


def _resolve_vieneu_voice(tts_engine, voice):
    if not voice:
        return 'Ngọc Huyền'
    try:
        presets = tts_engine.list_preset_voices() or []
    except Exception:
        presets = []
    v_low = str(voice).strip().lower()
    for item in presets:
        vid = item[1] if isinstance(item, (list, tuple)) and len(item) >= 2 else str(item)
        label = item[0] if isinstance(item, (list, tuple)) and len(item) >= 1 else vid
        if vid.lower() == v_low or label.lower() == v_low:
            return vid
    return voice


def synth_vieneu(tts_engine, text, voice, ref_audio, ref_text, out_wav):
    kwargs = {}
    if ref_audio:
        kwargs['ref_audio'] = ref_audio
    else:
        kwargs['voice'] = _resolve_vieneu_voice(tts_engine, voice)
    audio = tts_engine.infer(text, **kwargs)
    part = out_wav + '.part.wav'
    try:
        tts_engine.save(audio, part)
        os.replace(part, out_wav)
    finally:
        if os.path.exists(part):
            os.remove(part)


def synth_elevenlabs(text, voice_id, out_mp3):
    key = os.environ.get('ELEVENLABS_API_KEY')
    if not key:
        sys.exit('tts_vi.py: ELEVENLABS_API_KEY is not set in environment')
    vid = voice_id or '21m00Tcm4TlvDq8ikWAM'
    url = f'https://api.elevenlabs.io/v1/text-to-speech/{vid}'
    body = json.dumps({
        'text': text,
        'model_id': 'eleven_multilingual_v2',
        'voice_settings': {'stability': 0.45, 'similarity_boost': 0.78},
    }).encode('utf-8')
    req = urllib.request.Request(
        url,
        data=body,
        headers={'xi-api-key': key, 'Content-Type': 'application/json', 'Accept': 'audio/mpeg'},
    )
    with urllib.request.urlopen(req, timeout=60) as resp:
        with open(out_mp3, 'wb') as f:
            f.write(resp.read())


def synth_vbee(text, voice_code, out_mp3):
    token = os.environ.get('VBEE_TOKEN')
    app_id = os.environ.get('VBEE_APP_ID')
    if not token or not app_id:
        sys.exit('tts_vi.py: VBEE_TOKEN and VBEE_APP_ID must be set to use --engine vbee')
    payload = json.dumps({
        'app_id': app_id,
        'input_text': text,
        'voice_code': voice_code or 'hn_female_ngochuyen_full_48k-fhg',
        'audio_type': 'mp3',
        'bitrate': 128,
        'response_format': 'binary',
    }).encode('utf-8')
    req = urllib.request.Request(
        'https://vbee.vn/api/v1/tts',
        data=payload,
        headers={'Authorization': f'Bearer {token}', 'Content-Type': 'application/json'},
    )
    with urllib.request.urlopen(req, timeout=60) as resp:
        with open(out_mp3, 'wb') as f:
            f.write(resp.read())


def synthesize_line(line, args, cache_dir, vieneu_holder):
    preset = PRESETS.get(args.preset, PRESETS['explainer'])
    engine = line.get('engine') or args.engine or preset['engine']
    if engine == 'vieneu':
        default_voice = preset.get('vieneu_voice', 'Ngọc Huyền')
    else:
        default_voice = preset['voice']
    voice = line.get('voice') or args.voice or default_voice
    rate = rate_of(line, args.rate or preset['rate'])
    pitch = line.get('pitch') or args.pitch or preset['pitch']
    say = line.get('say', line['text'])
    ref_audio = line.get('ref_audio') or args.ref_audio
    ref_text = line.get('ref_text') or args.ref_text

    if engine == 'edge':
        if not re.fullmatch(r'[+-]\d+%', rate):
            sys.exit(f"tts_vi.py: rate must look like '+10%' or '-5%', got {rate!r}")
        if not re.fullmatch(r'[+-]\d+Hz', pitch):
            sys.exit(f"tts_vi.py: pitch must look like '-2Hz' or '+0Hz', got {pitch!r}")

    key = hashlib.sha1(
        json.dumps([engine, voice, rate, pitch, say, ref_audio or '', ref_text or ''], ensure_ascii=False).encode('utf-8')
    ).hexdigest()[:16]
    ext = '.wav' if engine == 'vieneu' else '.mp3'
    cached = os.path.join(cache_dir, key + ext)

    decoded = to_wav(cached) if os.path.exists(cached) else None
    if not plausible(decoded):
        decoded = None
        if os.path.exists(cached):
            os.remove(cached)

    if decoded is None:
        if engine == 'edge':
            try:
                import edge_tts  # noqa: F401
            except ImportError:
                sys.exit('tts_vi.py: edge-tts is missing in .venv; install with: uv pip install edge-tts')
            try:
                asyncio.run(synth_edge(say, voice, rate, pitch, cached))
            except Exception as e:
                print(f"tts_vi.py: edge-tts error for '{line['id']}': {type(e).__name__}: {e}", file=sys.stderr)
                sys.exit(2)
        elif engine == 'vieneu':
            if vieneu_holder[0] is None:
                vieneu_holder[0] = get_vieneu_engine()
            synth_vieneu(vieneu_holder[0], say, voice, ref_audio, ref_text, cached)
        elif engine == 'elevenlabs':
            synth_elevenlabs(say, voice, cached)
        elif engine == 'vbee':
            synth_vbee(say, voice, cached)
        else:
            sys.exit(f'tts_vi.py: unknown engine {engine!r}')

        decoded = to_wav(cached)
        if decoded is None:
            sys.exit(f"tts_vi.py: ffmpeg could not decode audio for line '{line['id']}'")

    y, sr = decoded
    y = trim_silence(y, sr)
    return y, sr


def verify_asr_batch(lines, out_dir, asr_model_name):
    """Run faster-whisper (language='vi') over generated WAVs and save out_dir/asr_report.json."""
    try:
        from faster_whisper import WhisperModel
        import soxr
    except ImportError as e:
        print(f'tts_vi.py: --verify-asr skipped (missing module: {e})', file=sys.stderr)
        return

    print(f'\n--- ASR Verification (faster-whisper:{asr_model_name}, lang=vi) ---')
    model = WhisperModel(asr_model_name, device='cpu', compute_type='int8')
    report = []
    for line in lines:
        wav_path = os.path.join(out_dir, f"{line['id']}.wav")
        y, sr = sf.read(wav_path, dtype='float32')
        if y.ndim > 1:
            y = y.mean(axis=1).astype(np.float32)
        pad = np.zeros(int(0.5 * sr), dtype=np.float32)
        padded = np.concatenate([pad, y, pad])
        audio_16k = soxr.resample(padded, sr, 16000) if sr != 16000 else padded
        segs, _ = model.transcribe(audio_16k, language='vi')
        heard = ' '.join(s.text.strip() for s in segs).strip()
        expected = line.get('say', line['text'])
        exp_nums = re.findall(r'\d+(?:[.,]\d+)?', expected)
        hrd_nums = re.findall(r'\d+(?:[.,]\d+)?', heard)
        row = {
            'id': line['id'],
            'dur': round(len(y) / sr, 3),
            'sr': int(sr),
            'text': line['text'],
            'say': expected,
            'heard': heard,
            'expected_numbers': exp_nums,
            'heard_numbers': hrd_nums,
        }
        report.append(row)
        print(f"[{line['id']}] {row['dur']:.2f}s @ {sr}Hz")
        print(f"  expected: {expected}")
        print(f"  heard   : {heard}")

    report_path = os.path.join(out_dir, 'asr_report.json')
    with open(report_path, 'w', encoding='utf-8') as f:
        json.dump(report, f, ensure_ascii=False, indent=2)
    print(f'Saved ASR report -> {report_path}')


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('lines', nargs='?', help='Input lines.json path')
    ap.add_argument('out_dir', nargs='?', help='Output directory for <id>.wav and dur.json')
    ap.add_argument('--preset', default='explainer', choices=sorted(PRESETS.keys()))
    ap.add_argument('--engine', choices=['edge', 'vieneu', 'elevenlabs', 'vbee'])
    ap.add_argument('--voice', help='Override voice name/ID')
    ap.add_argument('--rate', help='Edge-TTS rate override, e.g. +8%% or -4%%')
    ap.add_argument('--pitch', help='Edge-TTS pitch override, e.g. +0Hz or -2Hz')
    ap.add_argument('--ref-audio', help='Reference WAV path for VieNeu zero-shot cloning')
    ap.add_argument('--ref-text', help='Transcript of --ref-audio (kept for CLI compatibility)')
    ap.add_argument('--text', help='Single-line text synthesis mode')
    ap.add_argument('--out', help='Output WAV path for --text mode')
    ap.add_argument('--verify-asr', action='store_true', help='Verify synthesized lines via faster-whisper (language=vi)')
    ap.add_argument('--asr-model', default='base', help='Whisper model for --verify-asr (default: base)')
    ap.add_argument('--list-presets', action='store_true', help='Print presets and VieNeu voices as JSON')
    ap.add_argument('--list-vieneu-voices', action='store_true', help='Load VieNeu ONNX and print all built-in voices')
    args = ap.parse_args()

    if args.list_presets:
        print(json.dumps({'presets': PRESETS, 'vieneu_featured': VIENEU_FEATURED_VOICES}, ensure_ascii=False, indent=2))
        return

    if args.list_vieneu_voices:
        eng = get_vieneu_engine()
        voices = [{'label': lbl, 'id': vid} for (lbl, vid) in (eng.list_preset_voices() or [])]
        print(json.dumps({'count': len(voices), 'voices': voices}, ensure_ascii=False, indent=2))
        return

    vieneu_holder = [None]

    if args.text:
        if not args.out:
            sys.exit('tts_vi.py: --out is required when using --text')
        out_abs = os.path.abspath(args.out)
        os.makedirs(os.path.dirname(out_abs), exist_ok=True)
        cache_dir = os.path.join(os.path.dirname(out_abs), '.cache')
        os.makedirs(cache_dir, exist_ok=True)
        line = {'id': 'preview', 'text': args.text}
        y, sr = synthesize_line(line, args, cache_dir, vieneu_holder)
        sf.write(out_abs, y, sr)
        print(json.dumps({'out': out_abs, 'sr': int(sr), 'duration': round(len(y) / sr, 3)}, ensure_ascii=False))
        return

    if not args.lines or not args.out_dir:
        ap.error('lines and out_dir are required (or use --text ... --out ..., or --list-presets)')

    with open(args.lines, encoding='utf-8') as f:
        lines = json.load(f)

    cache_dir = os.path.join(args.out_dir, '.cache')
    os.makedirs(cache_dir, exist_ok=True)
    for name in os.listdir(cache_dir):
        if name.endswith('.part') or name.endswith('.part.wav'):
            os.remove(os.path.join(cache_dir, name))

    dur = {}
    for line in lines:
        y, sr = synthesize_line(line, args, cache_dir, vieneu_holder)
        out_wav = os.path.join(args.out_dir, f"{line['id']}.wav")
        sf.write(out_wav, y, sr)
        dur[line['id']] = round(len(y) / sr, 3)
        print(line['id'], dur[line['id']], f'{sr}Hz', line['text'])

    with open(os.path.join(args.out_dir, 'dur.json'), 'w', encoding='utf-8') as f:
        json.dump(dur, f, ensure_ascii=False, indent=1)

    if args.verify_asr:
        verify_asr_batch(lines, args.out_dir, args.asr_model)


if __name__ == '__main__':
    main()
