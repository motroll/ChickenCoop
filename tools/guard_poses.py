"""Run python tools/guard_poses.py. Originals stay untouched; columns match guardPose()."""
import json
import uuid
from PIL import Image, ImageDraw, ImageEnhance
import orchard
import orchard_cast as cast
import orchard_evolution as gear
from orchard import f


def generate():
    sheets = {}
    for column, step in enumerate((-3,-2,-1,1,2,3)):
        v = step / 3

        def emit(key, size, folder):
            src = orchard.shaded().resize((size,size), Image.Resampling.LANCZOS)
            enlarged = src.resize((500,500), Image.Resampling.LANCZOS)
            for rank in (1,3,5):
                name = key if rank == 1 else f'{key}_{rank}'
                frame = src
                if rank > 1:
                    high = rank == 5
                    orchard.start()
                    gear.before(key,high,v)
                    f.im.alpha_composite(ImageEnhance.Color(enlarged).enhance(1.14 if high else 1.03))
                    f.d = ImageDraw.Draw(f.im)
                    gear.decorate(key,high,v)
                    frame = f.im.resize((192,192), Image.Resampling.LANCZOS)
                w = frame.width
                if name not in sheets:
                    sheets[name] = Image.new('RGBA',(w*6,w))
                sheets[name].paste(frame,(column*w,0))

        for draw in (orchard.sentries,cast.fox,cast.sheep,cast.rabbit,cast.duck,cast.bull):
            draw(v,emit)

    for name, strip in sheets.items():
        dest = f.ROOT / 'guards' / (name+'_poses.png')
        strip.save(dest, optimize=True)
        meta = dest.with_suffix('.png.meta')
        if not meta.exists():
            template = (dest.parent/'tesla.png.meta').read_text('utf-8-sig')
            data = template.replace(json.loads(template)['uuid'],str(uuid.uuid4())).replace('"tesla"',json.dumps(dest.stem))
            meta.write_text(data,encoding='utf-8')


if __name__ == '__main__':
    generate()
