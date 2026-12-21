from pathlib import Path
from PIL import Image
import argparse, shutil, tempfile, os

ROOT = Path(__file__).resolve().parents[1]
SRC = ROOT / 'assets' / 'resources'
EXTRA = [ROOT / 'assets' / 'candidate_farm_1.jpg', ROOT / 'assets' / 'candidate_farm_2.jpg']
BACKUP = ROOT / 'temp' / 'art-originals'
EXTS = {'.png', '.jpg', '.jpeg'}

def sources():
    return [*sorted(p for p in SRC.rglob('*') if p.is_file() and p.suffix.lower() in EXTS), *(p for p in EXTRA if p.exists())]

def key(path):
    try:
        return path.relative_to(SRC)
    except ValueError:
        return Path('_root') / path.name

def copy_backup(source):
    out = BACKUP / key(source)
    out.parent.mkdir(parents=True, exist_ok=True)
    shutil.copy2(source, out)

def backup():
    current = sources()
    missing = [p for p in current if not (BACKUP / key(p)).exists()]
    for source in missing: copy_backup(source)
    print(f'backup={BACKUP} files={len(current)} new={len(missing)}')

def encode(source, target):
    im = Image.open(source)
    target.parent.mkdir(parents=True, exist_ok=True)
    if source.suffix.lower() == '.png':
        has_alpha = 'A' in im.getbands() and im.getchannel('A').getextrema()[0] < 255
        if has_alpha:
            encoded = im.convert('RGBA').quantize(colors=128, method=Image.Quantize.FASTOCTREE, dither=Image.Dither.NONE)
        else:
            encoded = im.convert('RGB').quantize(colors=128, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE)
        encoded.save(target, format='PNG', optimize=True)
    else:
        quality = 75 if source.parent.name == '_root' else 85
        im.convert('RGB').save(target, format='JPEG', quality=quality, subsampling=0, optimize=True)

def apply():
    backup()
    current = sources(); before = sum(p.stat().st_size for p in current)
    with tempfile.TemporaryDirectory(prefix='chicken-art-', dir=ROOT / 'temp') as tmp:
        staged = Path(tmp)
        for source in current:
            original = BACKUP / key(source)
            encode(original if original.exists() else source, staged / key(source))
        for source in current:
            candidate = staged / key(source)
            if candidate.stat().st_size < source.stat().st_size: os.replace(candidate, source)
    after = sum(p.stat().st_size for p in current)
    print(f'images={len(current)} before_bytes={before} after_bytes={after} before_mib={before/1048576:.3f} after_mib={after/1048576:.3f}')

def restore():
    current = sources()
    restored = 0
    for source in current:
        saved = BACKUP / key(source)
        if saved.exists(): shutil.copy2(saved, source); restored += 1
    if restored != len(current): raise SystemExit(f'backup incomplete: restored {restored}/{len(current)}')
    total = sum(p.stat().st_size for p in current)
    print(f'restored_images={restored} restored_mib={total/1048576:.3f}')

def main():
    parser = argparse.ArgumentParser(description='Reversible ChickenCoop image compression')
    parser.add_argument('--apply', action='store_true', help='backup original files and replace them with compressed files')
    parser.add_argument('--restore', action='store_true', help='restore the local backup made by --apply')
    args = parser.parse_args()
    if args.apply == args.restore: parser.error('choose exactly one of --apply or --restore')
    (apply if args.apply else restore)()

if __name__ == '__main__': main()
