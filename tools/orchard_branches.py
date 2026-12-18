"""Rebuild branch B portraits and six-pose strips from the original Orchard actors."""
import json, uuid
from PIL import Image, ImageDraw
from orchard import f, start, joint, head, Q, E, L, path, ellipse as dot
from orchard_evolution import blade, cape, jewel, INK, IVORY, BRASS

BLUE='#214573'; TEAL='#168b92'; CYAN='#80ffff'; RED='#c03938'; PLUM='#512558'; GOLD='#ffdc64'

def plate(x,y,r,tone):
    Q(BRASS,(x-r,y-r*.6),(x,y-r),(x+r,y-r*.6),(x+r,y+.48*r),(x,y+1.18*r),(x-r,y+.48*r),o=INK,w=2.6)
    Q(tone,(x-r*.78,y-r*.46),(x,y-r*.76),(x+r*.78,y-r*.46),(x+r*.78,y+.35*r),(x,y+.92*r),(x-r*.78,y+.35*r),o=INK,w=1.4)
    path([(x,y-r*.7),(x+r*.73,y-r*.42),(x+r*.73,y+.32*r),(x,y+.86*r)],TEAL)
    L([(x-r*.51,y+.15*r),(x,y-.29*r),(x+r*.51,y+.15*r)],IVORY,2.8)

def behind(k,h,v):
    if k=='bull':
        for i in range(2+h):blade(26+i*8,53,8+i*10,14-i*4,12,BLUE,CYAN)
    elif k=='laser':
        cape(50,45,BLUE,CYAN)
        for i in range(2+h):blade(33,55,4+9*i,26-i*9-4*v,10,TEAL,CYAN)
    elif k=='fox':
        for i in range(2+h):blade(45,67,6+9*i,29-i*11+6*v,14,PLUM,'#da77f9')
    elif k=='slingshot':
        for d in [-1,1]:
            for i in range(2+h):blade(50+d*18,53,50+d*(47-3*i),14+17*i-10*v,13,TEAL,CYAN)
    elif k=='frost':
        for i in range(3+2*h):blade(37,68,7+10*i,12+abs(i-2)*7-5*v,12,'#7559be','#e4caff')
    elif k=='trap':
        for d in [-1,1]:
            for col,width in [(INK,9),('#6e336c',5)]:
                Q(None,(50+20*d,72),(50+53*d,64,50+47*d,24-7*v,50+29*d,19-7*v),o=col,w=width)
            blade(50+34*d,20-7*v,50+19*d,9-5*v,9,RED,'#ffb875')
    elif k=='tesla':
        for x in [12,34] if h else [15]:
            L([(x,16),(x+4,51)],INK,8);L([(x,16),(x+4,51)],BRASS,4)
            for y in [21,28,35]:L([(x-5,y),(x+9,y-2)],INK,6);L([(x-5,y),(x+9,y-2)],'#fc8e40',3)
            E(x,12-3*v,8,8,GOLD,INK,2);dot(x-2,10-3*v,3,3,'#ffffec')
    elif k=='popcorn':
        for d in [-1,1]:blade(50+22*d,67,50+43*d,16-7*v,13,BLUE,'#69cabc')

def finish(k,h,v):
    if k=='bull':
        with joint(30,57,7*v,2*v):
            plate(28,55,24 if h else 20,BLUE)
            if h: jewel(28,62,6,CYAN)
        with head(k,v):
            Q(BLUE,(52,32),(68,23),(85,30),(79,35),(69,43),(62,34),o=INK,w=2)
            if h:jewel(68,31,6,CYAN)
    elif k=='laser':
        with joint(38,59,-8*v,-2*v):
            Q(BLUE,(50,45),(25,52),(12,69),(34,65),(30,75),(54,62),o=INK,w=2)
            L([(24,64),(40,57),(48,59)],CYAN,3)
            jewel(44,56,6,'#009ebb')
        L([(44,36),(57,31),(69,32)],INK,6);L([(44,36),(57,31),(69,32)],TEAL,3)
        if h:
            for j in [0,1]:blade(56,32,39+j*10,15-j*10,8,BRASS,IVORY)
            jewel(59,32,6,CYAN);f.sparkle(85,25,6)
    elif k=='fox':
        Q(PLUM,(38,49),(57,57),(76,48),(70,62),(53,73),(27,72),(42,63),o=INK,w=2)
        L([(34,69),(53,68),(67,60)],'#ed99fe',2.5);jewel(58,61,6,'#e37cff')
        if h:
            L([(48,27),(60,31),(76,25)],PLUM,4);jewel(60,29,5,'#da80ff')
            for x,y in [(15,76),(86,71)]:
                Q('#9341bf',(x,y-20-4*v),(x-1,y-8,x-14,y-4,x-3,y+4),(x+10,y+6,x+9,y-7,x,y-20-4*v),o=INK,w=2);dot(x,y,3,4,'#ffcefb')
    elif k=='slingshot':
        Q(TEAL,(32,46),(50,56),(68,46),(64,61),(50,73),(36,61),o=INK,w=2)
        L([(40,57),(50,64),(60,57)],IVORY,3)
        E(62,33,11,11,None,INK,5);E(62,33,10,10,None,BRASS,2.5)
        if h:
            for d in [-1,1]:blade(50,20,50+d*22,5,10,BLUE,CYAN)
            jewel(50,18,6,CYAN)
    elif k=='trap':
        L([(28,54),(49,62),(70,54)],PLUM,7)
        for dx in [-12,0,12]:E(49+dx,63-abs(dx)*.27,6,4,None,BRASS,2)
        if h:
            with head('trap',v):
                Q(PLUM,(37,27),(33,12),(50,21),(68,12),(62,28),o=INK,w=2);jewel(50,23,6,'#fb5561')
    elif k=='frost':
        with joint(54,55,-45*v if v>0 else -21*v,-8*min(v,0)):
            for i in range(3):blade(53,54+i*4,9+i*8,37+i*10,11,'#6345ab','#d09afa')
            if h:jewel(40,54,9,'#e7ccff')
        L([(55,42),(68,49),(76,45)],PLUM,6);jewel(65,50,5,'#cf8bff')
        if h:
            for d in [-1,1,0]:blade(64,22,64+d*17,3+abs(d)*7,10,'#704da7','#fbe6ff')
    elif k=='tesla':
        L([(16,64),(33,72),(53,71),(64,59)],RED,6);jewel(49,70,7,GOLD)
        if h:
            with head(k,v):
                for col,w in [(INK,11),(RED,7),(GOLD,3)]:Q(None,(75,27),(68,4,43,17,51,36),(56,51,73,39,65,31),o=col,w=w)
        Q(GOLD,(24,39),(37,39),(30,51),(40,50),(19,71),(26,56),(17,56),o=INK,w=2)
    elif k=='popcorn':
        L([(28,36),(50,40),(72,36)],BLUE,6);jewel(50,39,6,CYAN)
        for d in [-1,1]:
            with joint(50+d*24,67,12*v*d):
                x=50+d*29
                for n in range(1+h):
                    y=57+n*11
                    L([(x-6*d,y),(x+14*d,y)],INK,12);L([(x-6*d,y),(x+14*d,y)],BLUE,8)
                    E(x+14*d,y,5,6,BRASS,INK,2);dot(x+14*d,y,2.5,3,INK)
                E(x,70,10,11,TEAL,INK,2);jewel(x,70,5,GOLD)
        if h:blade(48,18,26,3,9,TEAL,CYAN)

def generate():
    root=f.ROOT/'guards'
    for key in ('popcorn','trap','slingshot','tesla','laser','frost','bull','fox'):
        idle=Image.open(root/(key+'.png')).convert('RGBA')
        poses=Image.open(root/(key+'_poses.png')).convert('RGBA');w=poses.height
        for rank in (3,5):
            sheet=Image.new('RGBA',(192*6,192));name=f'{key}_b_{rank}'
            for i,v in enumerate([-1,-2/3,-1/3,1/3,2/3,1,0]):
                actor=idle if not v else poses.crop((w*i,0,w*(i+1),w))
                start();behind(key,rank==5,v)
                f.im.alpha_composite(actor.resize((500,500),Image.Resampling.LANCZOS));f.d=ImageDraw.Draw(f.im)
                finish(key,rank==5,v)
                if v:sheet.paste(f.im.resize((192,192),Image.Resampling.LANCZOS),(192*i,0))
                else:f.save(name,192,'guards')
            dest=root/(name+'_poses.png');sheet.save(dest,optimize=True)
            meta=dest.with_suffix('.png.meta')
            if not meta.exists():
                template=(root/(name+'.png.meta')).read_text('utf8')
                meta.write_text(template.replace(json.loads(template)['uuid'],str(uuid.uuid4())).replace('"'+name+'"','"'+dest.stem+'"'),encoding='utf8')
if __name__=='__main__':generate()
