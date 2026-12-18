"""Pillow: python tools/season-proof.py OUTPUT [--textures DIR]
Supply four 16:9 grass-only PNGs: spring, sunny, autumn, snow. Output is lossless;
never re-encode as JPEG when checking protected pixels. Only for the base farm.
"""
import argparse
import re
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter, ImageChops

ASSETS = Path(__file__).resolve().parents[1] / 'assets'
SIZE = (1280, 720)
SEASONS = ('spring', 'sunny', 'autumn', 'snow')


def routes():
    code = (ASSETS / 'scripts/Config.ts').read_text(encoding='utf-8-sig')
    for side in ('LEFT', 'RIGHT'):
        segment = code.split('PATH_' + side + ':', 1)[1].split(']', 1)[0]
        points = [(640 + int(x), 360 - int(y)) for x, y in
                  re.findall(r'x:\s*(-?\d+),\s*y:\s*(-?\d+)', segment)]
        if len(points) < 2:
            raise ValueError('No route: ' + side)
        yield points


def mask_for(paths):
    # Inset turf boundaries keep the orchard, pond, garden, shadows and fences intact.
    turf = Image.new('L', SIZE)
    pen = ImageDraw.Draw(turf)
    pen.polygon([(72,267),(164,243),(325,252),(365,190),(751,190),(761,240),
                 (873,241),(953,288),(984,321),(967,450),(838,468),(838,507),
                 (698,548),(614,560),(585,523),(338,519),(286,496),(135,492),(81,390)],255)
    lock = Image.new('L', SIZE)
    pen = ImageDraw.Draw(lock)
    for path in paths:
        pen.line(path,255,116,joint='curve')
        for x,y in path:
            pen.ellipse((x-58,y-58,x+58,y+58),255)
    pen.ellipse((437,281,650,410),255)
    pen.rectangle((0,318,92,433),255)
    pen.rectangle((939,303,1280,424),255)
    turf = ImageChops.subtract(turf, lock)
    # Feather inwards only. Even a pure magenta input cannot leak across the lock.
    soft = turf.filter(ImageFilter.MinFilter(15)).filter(ImageFilter.GaussianBlur(6))
    return ImageChops.darker(soft,turf), lock


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('output', type=Path)
    parser.add_argument('--textures', type=Path)
    args = parser.parse_args()
    out = args.output.resolve()
    if out == ASSETS or ASSETS in out.parents:
        parser.error('Use a preview folder outside assets')
    out.mkdir(parents=True, exist_ok=True)
    paths = list(routes())
    mask, lock = mask_for(paths)
    mask.save(out/'grass-mask.png')
    sheet = Image.new('RGB',SIZE)
    for i,key in enumerate(SEASONS):
        plate = Image.open(ASSETS/'resources/weather'/f'{key}.jpg').convert('RGB')
        if plate.size != SIZE:
            raise ValueError(f'Unexpected plate size: {key}')
        if args.textures:
            grass = Image.open(args.textures/f'{key}.png').convert('RGB')
            if grass.width*9 != grass.height*16:
                raise ValueError('Expected 16:9 texture: '+key)
            fill = grass.resize(SIZE,Image.Resampling.LANCZOS)
        else:
            fill = Image.new('RGB',SIZE,'#ff00ff')
        result = Image.composite(fill,plate,mask)
        delta = ImageChops.difference(result,plate)
        if any(ImageChops.multiply(channel,lock).getbbox() for channel in delta.split()):
            raise ValueError('Changed protected pixels: '+key)
        print(key, 'locked pixels unchanged:',lock.histogram()[255])
        if args.textures:
            result.save(out/f'{key}.png')
        else:
            result = Image.composite(Image.new('RGB',SIZE,'#25dcc4'),plate,mask.point(lambda v:v*.43))
            pen = ImageDraw.Draw(result)
            for path in paths:
                pen.line(path,'#623b26',6,joint='curve')
                pen.line(path,'#ffda70',3,joint='curve')
                for x,y in path:
                    pen.ellipse((x-7,y-7,x+7,y+7),'#fff8dc','#653524',3)
            result.save(out/f'{key}-proof.png')
        sheet.paste(result.resize((640,360),Image.Resampling.LANCZOS),(640*(i%2),360*(i//2)))
    sheet.save(out/('textures.png' if args.textures else 'season-proof.png'))


if __name__ == '__main__':
    main()
