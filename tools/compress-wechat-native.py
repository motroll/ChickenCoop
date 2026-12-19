from pathlib import Path
import argparse, os, tempfile
from PIL import Image

def replace_image(path: Path, keep_png: bool) -> None:
    suffix = path.suffix.lower()
    try:
        image = Image.open(path)
        original = path.stat().st_size
        if suffix == '.png':
            has_alpha = 'A' in image.getbands() and image.getchannel('A').getextrema()[0] < 255
            pixels = image.width * image.height
            if has_alpha:
                if pixels < 120000:
                    return
                out = image.convert('RGBA').quantize(colors=64, method=Image.Quantize.FASTOCTREE, dither=Image.Dither.NONE).convert('RGBA')
                with tempfile.NamedTemporaryFile(dir=path.parent, suffix='.png', delete=False) as tmp: temp = Path(tmp.name)
                out.save(temp, format='PNG', optimize=True, compress_level=9)
            elif keep_png:
                out = image.convert('RGB')
                if pixels > 160000: out = out.quantize(colors=64, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE)
                with tempfile.NamedTemporaryFile(dir=path.parent, suffix='.png', delete=False) as tmp: temp = Path(tmp.name)
                out.save(temp, format='PNG', optimize=True, compress_level=9)
            else:
                with tempfile.NamedTemporaryFile(dir=path.parent, suffix='.jpg', delete=False) as tmp: temp = Path(tmp.name)
                image.convert('RGB').save(temp, format='JPEG', quality=50, optimize=True, progressive=True)
        elif suffix in ('.jpg', '.jpeg'):
            with tempfile.NamedTemporaryFile(dir=path.parent, suffix='.jpg', delete=False) as tmp: temp = Path(tmp.name)
            image.convert('RGB').save(temp, format='JPEG', quality=50, optimize=True, progressive=True)
        else:
            return
        if temp.stat().st_size < original: os.replace(temp, path)
        else: temp.unlink(missing_ok=True)
    except Exception as exc:
        print(f'[compress] skip {path}: {exc}')

def main():
    parser = argparse.ArgumentParser(); parser.add_argument('native'); parser.add_argument('--keep-png', action='store_true'); args = parser.parse_args()
    root = Path(args.native); before = after = count = 0
    for path in root.rglob('*'):
        if not path.is_file(): continue
        before += path.stat().st_size
        if path.suffix.lower() in ('.png', '.jpg', '.jpeg'):
            replace_image(path, args.keep_png); count += 1
        after += path.stat().st_size
    print(f'[compress] images={count} native_before={before / 1048576:.2f}MiB native_after={after / 1048576:.2f}MiB')

if __name__ == '__main__': main()


