#!/usr/bin/env python3
"""Makes the small copies of the site's big pictures (site/_fast), so that pages open faster on phones.

The pictures themselves are never changed. server.mjs sends the small copy under the same address, and only while the original is
the one the copy was made from: a new picture goes out as it is until this script has run again.

    python3 scripts/fast-images.py           makes what is missing, removes what is no longer used
    python3 scripts/fast-images.py --check   says which pictures have no small copy yet

Each copy is as large as the picture is ever shown on a phone (3 pixels per point) or a computer (2 per point), and its quality is
raised until it looks the same as the original. Needs Pillow, numpy and scikit-image.
"""
import hashlib, io, json, re, sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

SITE = Path(__file__).resolve().parent.parent / 'site'
FAST = SITE / '_fast'
# The first line that fits a picture counts: the largest width it is shown at (None keeps the size), and how much of its light is seen
# (the court behind the Settings and Challenge Center pages always has a dark layer on top, the spray in the menu is mostly see-through).
RULES = [
    ('court-kings/heads/*.webp', 480, 1),
    ('gemini/design-art/ck-logo-*-2k.webp', 384, 1),
    ('gemini/design-art/ck-fx-spray-accent-2k.webp', 1360, .26),
    ('gemini/design-art/ck-bg-*.webp', None, .42),
    ('court-kings/scorecard-art/*-Signal-Scorecard.webp', 1152, 1),
    ('court-kings/scorecard-art/*.webp', None, 1),
    ('court-kings/court-art/*.webp', None, 1),
    ('court-kings/king-props-badge.webp', None, 1),
    ('art/ladder/token-chest.webp', 700, 1),
    ('art/**/*.webp', None, 1),
    ('bg/*.webp', None, 1),
    ('brand/ck-logo.png', None, 1),
]
SMALLEST = 20_000  # smaller pictures stay as they are
EXACT = re.compile(r'/heads/\d+\.[0-9a-f]{16}\.webp$')  # the 58 approved portraits go out exactly as they were approved


def pictures():
    seen = set()
    for pattern, width, light in RULES:
        for file in sorted(SITE.glob(pattern)):
            if file not in seen and file.stat().st_size >= SMALLEST and not EXACT.search(file.as_posix()):
                seen.add(file)
                yield file, width, light


def alike(a, b, light):
    """How much two pictures look the same (1 is no difference), on a dark page and on a lighter one."""
    import numpy as np
    from skimage.metrics import structural_similarity
    worst = 1.0
    for ground in (8, 120):
        grey = []
        for im in (a, b):
            p = np.asarray(im.convert('RGBA'), dtype=np.float32)
            alpha = p[..., 3:] / 255
            grey.append(light * (p[..., :3] * alpha + ground * (1 - alpha)) @ np.array([.299, .587, .114], dtype=np.float32))
        worst = min(worst, structural_similarity(grey[0], grey[1], data_range=255))
    return worst


def shrink(job):
    from PIL import Image
    file, width, light = Path(job[0]), job[1], job[2]
    original = file.read_bytes()
    im = Image.open(io.BytesIO(original))
    im = im.convert('RGBA' if im.mode in ('RGBA', 'LA', 'P') else 'RGB')
    if width and im.width > width:
        im = im.resize((width, round(im.height * width / im.width)), Image.LANCZOS)
    if file.suffix == '.png':
        out = io.BytesIO()
        im.quantize(256, method=Image.Quantize.FASTOCTREE, dither=Image.Dither.FLOYDSTEINBERG).save(out, 'PNG', optimize=True)
        best, score = out.getvalue(), 1
    else:
        for quality in (40, 50, 60, 72, 78, 84, 89, 93) if light < 1 else (72, 78, 84, 89, 93):
            out = io.BytesIO()
            im.save(out, 'WEBP', quality=quality, method=6, alpha_quality=90)
            best = out.getvalue()
            score = alike(im, Image.open(io.BytesIO(best)), light)
            if score >= .98:
                break
    name = hashlib.sha256(original).hexdigest()[:12]
    if len(best) > len(original) * .75:
        return '/' + file.relative_to(SITE).as_posix(), name, None, len(original), len(original), score
    (FAST / (name + file.suffix)).write_bytes(best)
    return '/' + file.relative_to(SITE).as_posix(), name, name + file.suffix, len(original), len(best), score


def main():
    FAST.mkdir(exist_ok=True)
    listed = FAST / 'manifest.json'
    had = json.loads(listed.read_text()) if listed.exists() else {}
    keep, jobs = {}, []
    for file, width, light in pictures():
        address = '/' + file.relative_to(SITE).as_posix()
        name = hashlib.sha256(file.read_bytes()).hexdigest()[:12]
        old = had.get(address)
        if old and old[0] == name and (old[1] is None or (FAST / old[1]).exists()):
            keep[address] = old
        else:
            jobs.append((str(file), width, light))
    if '--check' in sys.argv:
        print(f'{len(jobs)} pictures have no small copy yet')
        for file, *_ in jobs:
            print(' ', file)
        return
    before = after = 0
    with ProcessPoolExecutor() as pool:
        for address, name, small, was, now, score in pool.map(shrink, jobs, chunksize=4):
            keep[address] = [name, small]
            before, after = before + was, after + now
            print(f'{was // 1024:6d} KB -> {now // 1024:4d} KB  {score:.4f}  {address}')
    listed.write_text(json.dumps(dict(sorted(keep.items())), separators=(',', ':')).replace('],', '],\n') + '\n')
    used = {small for _, small in keep.values() if small}
    for file in FAST.iterdir():
        if file.name != 'manifest.json' and file.name not in used:
            file.unlink()
    print(f'{len(jobs)} made: {before / 1e6:.1f} MB -> {after / 1e6:.1f} MB')


if __name__ == '__main__':
    main()
