$ErrorActionPreference = "Stop"
$Root = (Resolve-Path (Join-Path $PSScriptRoot "..\..\..\..")).Path
$FfmpegBin = Join-Path $Root ".tools\ffmpeg\bin"
if (Test-Path $FfmpegBin) {
  $env:PATH = "$FfmpegBin;$env:PATH"
}

Write-Output "=== Lemo-Opuscar Windows Environment Check ==="
Write-Output "Repo root: $Root"

function Check-Tool($name, $cmd) {
  $found = Get-Command $cmd -ErrorAction SilentlyContinue
  if ($found) { Write-Output "[OK] $name -> $($found.Source)" }
  else { Write-Output "[MISSING] $name ($cmd)" }
}

Check-Tool "Node.js 20+" "node"
Check-Tool "npm" "npm"
Check-Tool "FFmpeg 7+" "ffmpeg"
Check-Tool "FFprobe" "ffprobe"
Check-Tool "Git Bash sh" "C:\DucSmile\Git\bin\sh.exe"

$venvPy = Join-Path $Root ".venv\Scripts\python.exe"
if (Test-Path $venvPy) {
  Write-Output "[OK] Python .venv -> $venvPy"
  & $venvPy -c "
for mod in ('numpy','scipy','soundfile','soxr','PIL','fontTools','edge_tts','faster_whisper','vieneu','onnxruntime','sea_g2p'):
    try:
        __import__(mod)
        print(f'  [OK] py module: {mod}')
    except Exception as e:
        print(f'  [MISSING] py module: {mod} ({e})')
"
} else {
  Write-Output "[MISSING] Python .venv at $venvPy"
}

$nodeOk = Test-Path (Join-Path $Root "node_modules\playwright-core")
Write-Output ($(if ($nodeOk) { "[OK] node_modules/playwright-core" } else { "[MISSING] node_modules/playwright-core" }))
