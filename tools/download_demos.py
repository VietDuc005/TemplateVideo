#!/usr/bin/env python3
"""Optional offline downloader for pre-rendered 720p demo MP4s listed in styleboard/films_repo.json.

Saves files into .release/web/<slug>.mp4 with SHA-256 verification so the local web app
can stream them offline without hitting GitHub Pages.

Usage:
  python tools/download_demos.py --slug impasto
  python tools/download_demos.py --slug impasto --slug brick-toy
  python tools/download_demos.py --all
"""
import argparse
import hashlib
import json
import os
import sys
import urllib.request

REPO_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
FILMS_JSON = os.path.join(REPO_ROOT, 'styleboard', 'films_repo.json')
OUT_DIR = os.path.join(REPO_ROOT, '.release', 'web')


def sha256_file(path):
    h = hashlib.sha256()
    with open(path, 'rb') as f:
        for chunk in iter(lambda: f.read(1 << 20), b''):
            h.update(chunk)
    return h.hexdigest()


def download_one(base_url, slug, meta):
    os.makedirs(OUT_DIR, exist_ok=True)
    dest = os.path.join(OUT_DIR, f'{slug}.mp4')
    if os.path.isfile(dest) and os.path.getsize(dest) == meta['bytes'] and sha256_file(dest) == meta['sha256']:
        print(f'[OK] {slug}.mp4 (cached)')
        return True
    url = f"{base_url}{slug}.mp4"
    part = dest + '.part'
    print(f'[DL] {slug}.mp4 ({meta["bytes"] / 1e6:.1f} MB) ...')
    try:
        with urllib.request.urlopen(url, timeout=120) as resp, open(part, 'wb') as out:
            while True:
                chunk = resp.read(1 << 16)
                if not chunk:
                    break
                out.write(chunk)
        digest = sha256_file(part)
        if digest != meta['sha256']:
            os.remove(part)
            print(f'[ERR] {slug}.mp4 sha256 mismatch', file=sys.stderr)
            return False
        os.replace(part, dest)
        print(f'[OK] {slug}.mp4')
        return True
    except Exception as e:
        if os.path.exists(part):
            os.remove(part)
        print(f'[ERR] {slug}.mp4: {e}', file=sys.stderr)
        return False


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument('--slug', action='append', default=[], help='Style slug to download (repeatable)')
    ap.add_argument('--all', action='store_true', help='Download all 99 demo MP4s (~820 MB)')
    args = ap.parse_args()

    manifest = json.load(open(FILMS_JSON, encoding='utf-8'))
    films = manifest['films']
    targets = sorted(films.keys()) if args.all else args.slug
    if not targets:
        ap.error('Pass --slug <slug> or --all')

    unknown = [s for s in targets if s not in films]
    if unknown:
        sys.exit(f'Unknown slugs: {", ".join(unknown)}')

    ok = sum(download_one(manifest['base'], s, films[s]) for s in targets)
    print(f'Done: {ok}/{len(targets)} videos in {OUT_DIR}')


if __name__ == '__main__':
    main()
