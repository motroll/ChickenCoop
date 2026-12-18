"""Rebuild the album's pixel art with Pillow, after yard-art.py. One texel = two UI units."""
from pathlib import Path
import json
from random import Random
import uuid
from PIL import Image, ImageDraw, ImageOps

YARD = Path(__file__).resolve().parents[1] / 'assets/resources/yard'
INK = '#321e20'
BRASS = '#e5a447'
LIGHT = '#ffdf89'

def save(im, name):
    path = YARD / ('board_' + name + '.png')
    im.save(path, optimize=True)
    meta = path.with_suffix('.png.meta')
    if not meta.exists():
        template = (YARD / 'card_trap.png.meta').read_text('utf-8-sig')
        old_id = json.loads(template)['uuid']
        meta.write_text(template.replace(old_id, str(uuid.uuid4())).replace('card_trap', path.stem), 'utf-8')


def cut(d, box, color, r=2):
    x, y, u, v = box
    d.polygon([(x+r,y),(u-r,y),(u,y+r),(u,v-r),(u-r,v),(x+r,v),(x,v-r),(x,y+r)], color)


def rim(d, box, colors, r=3):
    x, y, u, v = box
    for i, color in enumerate(colors):
        cut(d, (x+i,y+i,u-i,v-i), color, max(1,r-i//2))


def pin(d, x, y):
    cut(d, (x-2,y-2,x+2,y+2), '#633423', 1)
    d.rectangle((x-1,y-1,x+1,y+1), BRASS)
    d.line((x-1,y-1,x,y-1), '#fff3ad')
    d.point((x+1,y+1), '#ae602d')


def wood(w, h, rng, dark=False):
    colors = ['#6c3724','#83432a','#9b5230','#572b21'] if dark else ['#aa5831','#c87438','#e79849','#8a4129']
    plank = Image.new('RGBA', (w,h), colors[0]); d = ImageDraw.Draw(plank)
    for y in range(h):
        if y < h//2: d.line((0,y,w,y), colors[1])
        x = rng.randint(-18,0)
        while x < w:
            length = rng.randint(4,35)
            d.line((x,y,x+length,y), rng.choice(colors[:3] if y < h//2 else colors[::3]))
            x += length + rng.randint(3,24)
    for x in range(27,w-10,66):
        y = rng.randint(3,h-4)
        d.ellipse((x-7,y-2,x+7,y+2), colors[0], colors[3]); d.line((x-3,y,x+3,y), colors[3])
        d.line((x-4,y-2,x+3,y-2), colors[2])
    d.line((0,0,w,0), '#f2b65d' if not dark else '#ae6133')
    d.line((0,h-1,w,h-1), '#572c22')
    return plank


def sprite(im, key, center, size, flip=False):
    sample = Image.Resampling.LANCZOS if key.startswith('hen_') else Image.Resampling.NEAREST
    art = Image.open(YARD / (key+'.png')).convert('RGBA').resize((size,size), sample)
    im.alpha_composite(ImageOps.mirror(art) if flip else art, (center[0]-size//2,center[1]-size//2))


def ear(d, x, y, sign, color, shine):
    for j in range(4):
        u, v = x + 3*j*sign, y - j*2
        d.line((u,v,u+3*sign,v-2), color)
        d.line((u,v-2,u-sign,v-5), color, 2)
        d.line((u+2*sign,v+1,u+5*sign,v+1), color, 2)
        d.point((u-sign,v-5), shine); d.point((u+4*sign,v), shine)
    d.line((u+3*sign,v-3,u+6*sign,v-5), color, 2)


def bracket():
    im = Image.new('RGBA',(30,30)); d = ImageDraw.Draw(im)
    for i,c in enumerate([INK,'#9b5128',LIGHT,BRASS]):
        a=27-i; b=10-i
        d.polygon([(i,4),(4,i),(a-2,i),(a,i+2),(a,b-2),(a-2,b),(18,b),(b,18),(b,a-2),(b-2,a),(i+2,a),(i,a-2)],c)
    d.line([(3,25),(3,4),(4,3),(25,3)], '#ffed9d')
    for x,y in [(22,5),(5,22)]: pin(d,x,y)
    for r,c in [(7,'#693921'),(6,'#ffdb75'),(5,INK),(4,'#156260'),(3,'#279888')]:
        d.polygon([(8-r,8),(8,8-r),(8+r,8),(8,8+r)],c)
    d.line((6,8,8,6),'#d0ffd4'); d.point((9,9),'#125154')
    return im


def frame(w, h, rng, ears):
    im = Image.new('RGBA',(w,h)); d=ImageDraw.Draw(im)
    rim(d,(0,0,w-1,h-1),[INK,INK,'#773b25','#532d21'],6)
    for y in (3,h-14): im.alpha_composite(wood(w-8,11,rng),(4,y))
    for x in (3,w-14): im.alpha_composite(wood(h-8,11,rng).transpose(Image.Transpose.ROTATE_90),(x,4))
    rim(d,(12,12,w-13,h-13),[INK,'#ebac53','#814725',INK,'#122d2d','#173d38','#1a4840'],5)
    # Woven lozenges and four-petal motifs, with dark selvedges.
    for x in range(18,w-18):
        for y in range(18,h-18):
            u,v = (x-w//2)%20, y%20
            m = abs(u-10)+abs(v-10)
            if m == 10: d.point((x,y),'#255347')
            elif m > 10: d.point((x,y),'#1d4c43')
            if (abs(u-10),abs(v-10)) in [(0,2),(0,3),(2,0),(3,0)]: d.point((x,y),'#306052')
    for x in range(18,w-19,5):
        for y in [19,h-20]: d.line((x,y,x+2,y),'#809360')
    for y in range(19,h-20,5):
        for x in [18,w-19]: d.line((x,y,x,y+2),'#809360')
    for j in range(2): im.alpha_composite(wood(w-32,15,rng,True),(16,17+j*15))
    for y,c in enumerate([INK,'#d79747','#72412a','#122d2d'],47): d.line((16,y,w-17,y),c)
    for x,s in ears: ear(d,x,37,s,'#e79639',LIGHT)
    for x,y in [(0,0),(w-30,0),(0,h-30),(w-30,h-30)]:
        cap=bracket()
        if x: cap=ImageOps.mirror(cap)
        if y: cap=ImageOps.flip(cap)
        im.alpha_composite(cap,(x,y))
    for x in (8,w-9):
        for y in (60,h//2-1,h-61):
            rim(d,(x-6,y-6,x+6,y+6),[INK,'#e5a447','#994d29'],2); pin(d,x,y)
    return im


def notice():
    rng = Random(17)
    im = frame(468,320,rng,[(248,1),(380,-1)])
    paper(im, rng)
    save(im,'oak')


def paper(im, rng):
    d=ImageDraw.Draw(im)
    rim(d,(23,231,444,296),['#112927',INK,'#945733','#c18a4b'],5)
    rim(d,(23,229,444,293),[INK,'#b6753b','#ffedac','#f4d18b','#ffe4a9'],4)
    for _ in range(620):
        x,y=rng.randint(28,436),rng.randint(233,289)
        d.line((x,y,x+rng.randrange(4),y),rng.choice(['#f9d899','#ffedb9','#f9dc9e']))
    for y in (235,287):
        d.line((32,y,435,y),'#c68b4e')
        for x in range(35,435,5): d.line((x,y+(2 if y==235 else -2),x+2,y+(2 if y==235 else -2)),'#e4b46f')
    for x in (29,438):
        d.line((x,237,x,285),'#c68b4e')
        for y in (235,287): pin(d,x,y)
    # The hen delivers the note, the other end carries a wheat-and-paw wax seal.
    ear(d,50,274,-1,'#ca8737','#ffe784')
    sprite(im,'hen_common',(57,260),36)
    cut(d,(59,262,76,273),'#713922',1);d.rectangle((60,263,75,272),'#fff7d4')
    d.line([(60,263),(68,269),(75,263)],'#bb733d');d.rectangle((67,268,69,270),'#b7472d')
    for x,y in [(390,268),(396,257),(404,249)]:
        d.line([(x-2,y-1),(x,y+1),(x+2,y-1)],'#d9a45d');d.line((x,y-2,x,y+2),'#d9a45d')
    ear(d,414,269,1,'#c58035','#fff2bb')
    d.polygon([(406,266),(413,268),(409,281),(406,277),(401,278)],'#95352b')
    d.polygon([(412,265),(418,264),(424,277),(419,275),(417,280)],'#b74028')
    for r,c in [(11,'#873a29'),(10,'#dc5432'),(8,'#f6944f'),(7,'#b43626')]: d.ellipse((412-r,262-r,412+r,262+r),c)
    d.line([(408,260),(412,263),(416,260)],LIGHT,2);d.line((412,257,412,267),LIGHT,2)


def landscape(index):
    rng = Random(51+index)
    im=Image.new('RGBA',(126,40),['#ffdb8c','#9bd6cd','#8ac9e6'][index]);d=ImageDraw.Draw(im)
    sun=[94,52,31][index]
    d.ellipse((sun-7,3,sun+7,17),'#fff6c9')
    for x,y in [(4,6),(61,9),(104,4)]:
        cut(d,(x,y,x+18,y+2),'#fff4cb',1); cut(d,(x+5,y-2,x+13,y+1),'#fff4cb',1)
    for j,c in enumerate([['#df9660','#9b8340'],['#75ada0','#467b59'],['#729ab0','#4c8383']][index]):
        for x in range(-5,149,23):
            y=rng.randint(9,16)+6*j
            d.polygon([(x-25,28),(x-6,y+2),(x,y),(x+5,y+1),(x+22,28)],c)
    d.rectangle((0,24,125,39),['#ecad47','#a7c051','#95bc62'][index]);d.line((0,24,125,24),'#ffe279')
    for _ in range(110):
        x,y=rng.randrange(126),rng.randint(26,39)
        d.line((x,y,x+rng.randint(0,3),y),rng.choice(['#f5df7d','#fff6bb','#bf7e32' if index==0 else '#668c48']))
    # The three landmarks deliberately line up with the practice households.
    if index==0:
        for x in range(32,127,2):
            y=rng.randrange(18,26)
            d.line((x,y,x,31),'#b16a31'); d.line((x,y,x,y+4),'#ffde66',2);d.point((x,y),'#fff29a')
        for x,y in [(98,14),(108,21),(88,23)]:
            for i in range(19):
                dx=int(i*.65);d.line((x-dx,y+i,x+dx,y+i),['#ffd569','#ec9a33','#bc632f'][i//7]);d.point((x-dx,y+i),'#84432a');d.point((x+dx,y+i),'#84432a')
                if i%3==0:d.line((x-dx+1,y+i,x-dx+3,y+i),'#fff192')
            d.line((x-5,y+8,x+5,y+8),'#9b4526',2)
    if index==1:
        for x,y in [(6,12),(37,16),(69,15),(93,12),(117,9)]:
            d.rectangle((x-2,y,x+2,31),'#613922');d.line((x-1,y,x-1,31),'#a36837')
            for a,b,r in [(0,1,10),(-7,5,7),(6,5,7),(-2,-3,7)]:
                for off,c in [(0,'#244f3a'),(2,'#487839'),(5,'#84a536')]: d.ellipse((x+a-r+off//2,y+b-r+1,x+a+r-off,y+b+r-off),c)
            for a,b in [(-8,3),(-2,6),(6,1),(1,-4),(8,6)]:
                cut(d,(x+a-1,y+b-1,x+a+2,y+b+2),'#942c1e',1); d.rectangle((x+a-1,y+b-1,x+a+1,y+b+1),'#ef5430');d.point((x+a-1,y+b-1),'#ffe174')
    if index==2:
        d.rectangle((0,25,125,29),'#5fa7ad');d.line((0,26,80,26),'#a3ddd0');d.line((33,28,70,28),'#dfefc4')
        d.polygon([(25,10),(36,10),(40,33),(21,33)],'#633632');d.polygon([(26,11),(35,11),(38,32),(23,32)],'#fff0b8')
        d.polygon([(21,13),(30,4),(40,13)],'#8c3826'); d.line((27,10,31,6),'#fe8050',2)
        d.rectangle((28,26,32,32),'#70362c');d.rectangle((29,20,31,22),'#865337')
        for a,b in [(1,1),(1,-1),(-1,1),(-1,-1)]:
            def turn(u,v):
                return (30+a*u,15+b*v) if a==b else (30+a*v,15+b*u)
            d.polygon([turn(u,v) for u,v in [(2,5),(10,14),(14,10),(5,2)]],'#fffad8','#883f26')
            d.line([turn(0,0),turn(13,10)],'#873a21')
            d.line([turn(6,10),turn(10,6)],'#c78146')
        pin(d,30,15)
    for y in [29,32]: d.line((0,y,125,y),'#7c432c',2);d.line((0,y-1,125,y-1),'#efbd67')
    for x in range(1,126,11):
        d.rectangle((x,26,x+2,34),'#703a25');d.line((x+1,26,x+1,32),'#f1b35b')
    sprite(im,'house_'+str(index),(84 if index==2 else 23,19),44)
    sprite(im,'hen_common',(51 if index==0 else 55 if index==1 else 108,29),18,index!=0)
    for x in [3,7,10,114,120,124]:
        y=rng.randint(33,39);d.line((x,y,x,39),'#407044');d.rectangle((x-1,y-1,x+1,y+1),'#fff7d7');d.point((x,y),'#ff922f')
    return im


def postcard(index):
    im=Image.new('RGBA',(134,108)); d=ImageDraw.Draw(im)
    rim(d,(0,1,133,107),['#102724',INK,'#78462c'],4)
    rim(d,(0,0,133,105),[INK,'#f4b957','#a75b2e','#5a3527','#f2c880','#ffeab6'],4)
    im.alpha_composite(landscape(index),(4,4))
    for y,c in [(44,'#543328'),(45,'#b35927'),(46,'#ffc863')]: d.line((4,y,129,y),c)
    for x in range(8,127,5): d.line((x,76,x+2,76),'#daaa67')
    for x in [6,127]:
        for y in [6,100]: pin(d,x,y)
    rim(d,(27,35,106,53),[INK,BRASS,'#873e22','#633125'],3)
    for x in (33,100): pin(d,x,44)
    for x,s in [(10,1),(123,-1)]:
        for y in [55,59,63,67]:
            d.line((x,y,x+3*s,y+3),'#edc882',2);d.line((x,y+4,x+3*s,y+1),'#edc882')
    save(im,'yard_'+str(index))


def ledger():
    im=Image.new('RGBA',(424,146)); d=ImageDraw.Draw(im)
    rim(d,(0,0,423,145),[INK,'#cd7833','#803b26','#542d21'],5)
    for side in range(2):
        leaf=Image.new('RGBA',(208,138)); f=ImageDraw.Draw(leaf)
        rim(f,(0,0,207,137),['#733c27','#ffd080','#ae7139','#fff0bb','#d19952','#ffe9b4'],3)
        for x,c in enumerate(['#f6d9a1','#f5d394','#e6ba76','#dba965','#c7894c','#a95c33','#7e472c'],201):
            f.line((x,3,x,134),c)
        for y in (10,127):
            f.line((11,y,193,y),'#d5a466')
            for x in range(13,192,4): f.point((x,y+(2 if y==10 else -2)),'#cc9357')
        for x in [11,193]:
            for y in [10,127]: cut(f,(x-2,y-2,x+2,y+2),'#ad6a35',2)
        if side: leaf=ImageOps.mirror(leaf)
        im.alpha_composite(leaf,(4+208*side,4))
    for y in [23,36,109,122]:
        for x in [205,218]: cut(d,(x-2,y-2,x+2,y+2),'#7d482b',1)
        cut(d,(204,y-2,219,y+2),'#583021',1);d.rectangle((205,y-1,218,y+1),'#d88433');d.line((206,y-1,217,y-1),LIGHT)
    for x,c in [(26,'#b2412b'),(385,'#25705c')]:
        d.polygon([(x,1),(x+12,1),(x+12,23),(x+6,18),(x,23)],c,INK)
        d.line((x+2,2,x+2,19),'#ffce7c');d.line((x+10,2,x+10,19),'#ffce7c')
    save(im,'ledger')


def growth():
    rng=Random(54)
    im=frame(392,320,rng,[(91,1),(301,-1)])
    d=ImageDraw.Draw(im)
    # Pinned level record, four breed portraits and the save slip.
    for top,bot in [(54,108),(239,296)]:
        rim(d,(24,top,367,bot),[INK,'#b36b34','#ffeebc','#d89f56','#ffe6ae'],4)
        for x in (30,361):
            for y in (top+6,bot-6):pin(d,x,y)
        for _ in range(235):
            x,y=rng.randint(34,355),rng.randint(top+5,bot-5)
            d.line((x,y,x+rng.randrange(3),y),'#f7d89b')
    for x,accent in zip([67,153,239,325],['#915735','#c37823','#b24b75','#38799a']):
        rim(d,(x-41,112,x+40,188),['#132828',INK,BRASS,'#773d28','#ffedbb'],4)
        cut(d,(x-36,117,x+35,155),'#f9d697',2)
        for j in range(10):
            k=x+rng.choice([-1,1])*rng.randint(21,32); y=rng.randint(122,150)
            d.line((k-1,y,k+1,y),'#ffefbe');d.line((k,y-1,k,y+1),'#ffefbe')
        d.line((x-36,155,x+35,155),accent)
        for k in (x-36,x+35):pin(d,k,117)
    # Prize rosette on the summary ticket.
    for x in [331,340]:d.polygon([(x-4,84),(x+4,84),(x+6,100),(x,96),(x-5,100)],'#c33e28','#813224')
    for r,c in [(13,'#723b22'),(12,BRASS),(10,'#fff3ab'),(9,'#e78c28')]:
        d.ellipse((335-r,77-r,335+r,77+r),c)
    d.polygon([(335,69),(337,74),(343,75),(339,79),(340,84),(335,81),(330,84),(331,79),(327,75),(333,74)],'#fff6c2')
    for x,sign in [(96,1),(296,-1)]:ear(d,x,285,sign,'#c57f2b',LIGHT)
    for x in (32,359):
        d.line((x,213,x+(-1 if x==359 else 1)*24,213),'#a97c40');pin(d,x,213)
    save(im,'progress')
    save(frame(408,208,rng,[(110,1),(298,-1)]),'draft')
    chest=frame(256,196,rng,[(73,1),(183,-1)]); d=ImageDraw.Draw(chest)
    d.ellipse((92,95,164,104),'#142f2b')
    rim(d,(99,60,157,101),[INK,'#ffcc62','#924420','#522d26'],5)
    for y in (64,74,84,94):chest.alpha_composite(wood(51,7,rng),(103,y-1))
    for x in (107,144):
        rim(d,(x,60,x+6,101),[INK,'#ffd978','#de8c2c'],2)
        for y in (66,96):pin(d,x+3,y)
    rim(d,(99,75,157,81),[INK,'#ffdb75','#e19237'],1)
    rim(d,(121,73,135,87),[INK,'#fff3a5',BRASS],3);d.ellipse((126,77,130,81),INK);d.rectangle((127,79,129,84),INK)
    for x,y in [(86,76),(94,60),(171,84),(162,64)]:
        d.polygon([(x,y-5),(x+1,y-1),(x+4,y),(x+1,y+1),(x,y+5),(x-1,y+1),(x-4,y),(x-1,y-1)],LIGHT)
    save(chest,'chest')




def timber(w,h,seed):
    rng=Random(seed)
    im=Image.new('RGBA',(w,h)); d=ImageDraw.Draw(im)
    rim(d,(0,0,w-1,h-1),[INK,INK,'#f4ad58','#8c462a'],5)
    for y in range(4,h-4,16):
        im.alpha_composite(wood(w-8,min(16,h-4-y),rng,True),(4,y))
    for x in (3,w-7):
        im.alpha_composite(wood(h-10,8,rng).transpose(Image.Transpose.ROTATE_90).crop((0,0,4,h-10)),(x,5))
    for x in (5,w-6):
        for y in (5,h-6):pin(d,x,y)
    return im


def coin(d,x,y):
    for dx,dy,c in [(0,1,INK),(0,0,'#b85419'),(0,-1,BRASS),(0,-2,LIGHT)]:
        r=8 if c==INK else 7
        d.ellipse((x+dx-r,y+dy-r,x+dx+r,y+dy+r),c,INK if c==INK else '#8d421b')
    d.ellipse((x-5,y-7,x+5,y+3),'#ffbc24','#c77e1b')
    d.rectangle((x-2,y-4,x+2,y),'#9b4716');d.rectangle((x-1,y-3,x+1,y-1),'#753718')
    d.line((x-4,y-7,x-6,y-5),'#fff6c2',2);d.point((x+4,y+2),'#fffabd')


def enamel(d,box):
    rim(d,box,[INK,'#c58039','#49292a','#153434','#225248'],4)


def ticket(d,box):
    rim(d,box,[INK,'#c57334','#ffefb3','#f7d597'],3)


def counter():
    im=timber(502,40,15);d=ImageDraw.Draw(im)
    ticket(d,(8,5,90,34));ticket(d,(93,5,195,34));enamel(d,(198,5,311,34))
    for y in [23,20,17,14]:
        cut(d,(12,y,25,y+4),INK,1);d.rectangle((13,y+1,24,y+2),'#d47421');d.line((13,y+1,23,y+1),LIGHT)
    coin(d,26,21)
    for x,y in [(15,13),(32,23)]:
        d.line((x-1,y,x+1,y),'#fffef8');d.line((x,y-2,x,y+2),'#fffef8')
    d.polygon([(107,27),(98,19),(98,14),(101,11),(105,11),(107,13),(110,11),(114,11),(117,14),(117,19)],INK)
    d.polygon([(107,25),(99,18),(99,15),(102,12),(105,12),(107,15),(110,12),(113,12),(116,15),(116,18)],'#b72c27')
    d.polygon([(106,22),(100,17),(101,14),(104,13),(107,16),(111,13),(114,15),(111,19)],'#ff5843')
    d.line((101,16,103,14),'#ffeed2',2)
    for x in (203,306):
        for y in (10,29):d.point((x,y),'#ccac64')
    save(im,'counter')
    im=timber(126,40,32);d=ImageDraw.Draw(im);enamel(d,(8,5,117,34))
    d.polygon([(14,22),(16,32),(20,29),(24,32),(25,22)],'#de4733',INK)
    for r,c in [(9,INK),(8,BRASS),(7,LIGHT),(6,'#c4602c')]: d.ellipse((20-r,17-r,20+r,17+r),c)
    d.polygon([(20,11),(22,15),(26,16),(23,19),(24,23),(20,21),(16,23),(17,19),(14,16),(18,15)],'#fff3a1')
    save(im,'level')
    im=timber(132,32,42);d=ImageDraw.Draw(im);enamel(d,(7,4,124,27))
    rim(d,(10,5,28,25),[INK,'#ffdda1','#973725','#cc5434'],2)
    d.rectangle((12,7,13,22),'#742427');d.line((13,23,26,23),'#ffde9a');d.ellipse((17,10,23,18),'#fff2c7','#732a20')
    d.polygon([(21,21),(25,21),(25,28),(23,26),(21,28)],'#ffbf2d',INK)
    save(im,'album')


def stall():
    rng=Random(118)
    im=Image.new('RGBA',(126,306));d=ImageDraw.Draw(im)
    rim(d,(0,0,125,305),[INK,INK,'#ed9945','#8e4a2c','#4c2724','#163931','#225147'],5)
    for x in [2,118]:im.alpha_composite(wood(298,8,rng).transpose(Image.Transpose.ROTATE_90).crop((0,0,6,298)),(x,4))
    for x in range(8,118):
        for y in range(15,299):
            if (x+y)%16==0 or (x-y)%16==0:d.point((x,y),'#2e5d4e')
    for y in [38,231,297]:
        im.alpha_composite(wood(116,8,rng).crop((0,0,116,5)),(5,y))
        d.line((5,y+5,120,y+5),INK)
    # Curved striped canvas, individually hemmed scallops, brass tacks on posts.
    for i in range(9):
        x=i*14; body,light,shade=('#ba3f2c','#ee6742','#762a26') if i%2==0 else ('#ffedb8','#fff9df','#cb8143')
        cut(d,(x,0,x+13,15),INK,3);cut(d,(x+1,1,x+12,14),shade,2)
        d.rectangle((x+1,2,x+12,9),body); d.rectangle((x+2,2,x+4,8),light)
        d.line((x+1,8,x+12,8),light);cut(d,(x+2,10,x+11,13),body,2)
    for x in (5,120):
        for y in (20,41,124,204,233,300):pin(d,x,y)
    ticket(d,(7,236,118,296))
    for x in (12,113):
        for y in (241,291):pin(d,x,y)
    for x in range(15,112,4):d.line((x,254,x+1,254),'#c78b50')
    save(im,'stall')
    im=frame(246,162,rng,[(62,1),(184,-1)]);d=ImageDraw.Draw(im)
    ticket(d,(22,54,223,107))
    for x in [27,218]:
        for y in [59,102]:pin(d,x,y)
    save(im,'quote')


def goods():
    for key in ('eggs','hatch','raise','nest','auto','feed','fortify','speed','sound','mute','egg'):
        im=Image.new('RGBA',(20,20));d=ImageDraw.Draw(im)
        def egg(x,y):
            d.ellipse((x-4,y-5,x+4,y+5),'#ebaa58',INK);d.ellipse((x-3,y-4,x+2,y+3),'#fff6db')
            d.line((x-2,y-2,x-1,y-3),'white')
        if key in ('eggs','nest','egg','hatch'):
            if key=='eggs':egg(5,9);egg(14,9)
            if key=='nest':
                for y,c in [(2,INK),(3,'#df8543'),(4,'#ffe398')]:cut(d,(y,y,19-y,17),c,2)
            egg(10,9)
            if key=='hatch':
                d.ellipse((4,2,16,13), '#ffd63b',INK);d.point((9,7),INK);d.point((14,7),INK);d.rectangle((11,8,13,9),'#be5821')
                d.polygon([(3,9),(8,13),(11,10),(14,13),(17,10),(15,16),(10,18),(5,16)],'#fff8e1',INK)
            elif key!='egg':
                d.polygon([(0,10),(19,10),(16,17),(4,17)],'#aa5729',INK);d.line((2,11,17,11),LIGHT)
                for x in range(4,16,4):d.line((x,13,x+1,15),BRASS)
        elif key=='raise':
            d.polygon([(9,17),(8,12),(3,11),(1,5),(6,5),(10,9),(13,4),(19,2),(18,9),(12,12),(11,17)],'#75bc3c',INK)
            d.line((11,10,16,6),'#e4ee65');cut(d,(4,15,15,18),INK,1);d.line((6,16,13,16),BRASS)
        elif key=='auto':
            for j in range(0,360,45):
                from math import cos, sin, radians
                a=radians(j);d.line((10,10,10+8*cos(a),10+8*sin(a)),INK,5);d.line((10,10,10+8*cos(a),10+8*sin(a)),'#86c2b9',3)
            d.ellipse((3,3,16,16),'#5c9298',INK);d.ellipse((6,6,13,13),LIGHT,INK)
        elif key=='feed':
            d.polygon([(6,5),(4,1),(15,1),(13,6),(17,11),(17,16),(14,18),(5,18),(2,16),(2,11)],'#d17d38',INK)
            cut(d,(4,7,14,16),'#ffe2a2',3)
            d.line((5,5,14,5),'#a32b20',2)
            d.line((9,15,9,10),'#487435');d.polygon([(8,13),(5,10),(8,10),(9,12),(11,9),(14,9),(12,12)],'#659333')
        elif key=='fortify':
            d.polygon([(2,4),(10,1),(18,4),(17,13),(10,19),(3,13)],BRASS,INK)
            d.polygon([(4,6),(10,3),(16,6),(15,12),(10,16),(5,12)],'#288177',INK);d.line((9,5,9,13),LIGHT,2);d.line((6,9,13,9),LIGHT,2)
        elif key=='speed':
            for x in [1,9]:d.polygon([(x,3),(x+9,10),(x,17)],LIGHT,INK)
        else:
            d.polygon([(1,7),(5,7),(10,3),(10,17),(5,13),(1,13)],LIGHT,INK)
            if key=='sound':
                for r in (5,8):d.arc((10-r,10-r,10+r,10+r),315,405,LIGHT,2)
            else:
                for y in (7,13):d.line((13,y,18,20-y),'#ff9269',2)
        save(im,'icon_'+key)


if __name__ == '__main__':
    counter()
    stall()
    goods()
    growth()
    ledger()
    notice()
    for i in range(3): postcard(i)
