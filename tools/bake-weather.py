"""Draw the four ChickenCoop maps at 3x and downsample. Run with Pillow and numpy."""
from pathlib import Path
from math import sin, cos, pi, hypot, tau
import random, re
from PIL import Image, ImageDraw, ImageColor
import numpy as np

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT/'assets/resources/weather'
OUT.mkdir(parents=True, exist_ok=True)
CONFIG = (ROOT/'assets/scripts/Config.ts').read_text(encoding='utf8')
W,H,S = 1280,720,3

def route(key):
    data = re.search(key+r':\s*\[(.*?)\]',CONFIG,re.S).group(1)
    return [(640+int(x),360-int(y)) for x,y in re.findall(r'x:\s*(-?\d+),\s*y:\s*(-?\d+)',data)]

# Coordinates below are in game pixels, with the origin at the upper left.
def rgb(c):
    return ImageColor.getrgb('#'+c) if isinstance(c,str) else c

def alpha(c,a): return (*rgb(c)[:3],int(a))
def mix(c,b,t): return tuple(round(i*(1-t)+j*t) for i,j in zip(rgb(c),rgb(b)))
def pts(p): return [(round(x*S),round(y*S)) for x,y in p]
def oval(x,y,w,h,c):
    d.ellipse(pts([(x-w,y-h),(x+w,y+h)]),fill=rgb(c))
def box(x,y,w,h,r,c):
    d.rounded_rectangle(pts([(x,y),(x+w,y+h)]),radius=round(r*S),fill=rgb(c))
def poly(p,c): d.polygon(pts(p),fill=rgb(c))
def line(p,w,c,rounded=True):
    d.line(pts(p),fill=rgb(c),width=max(1,round(w*S)),joint='curve')
    if rounded:
        for x,y in (p[0],p[-1]): oval(x,y,w/2,w/2,c)

def soften(p,n=2,loop=False):
    for _ in range(n):
        out=[] if loop else [p[0]]
        for (x,y),(u,v) in zip(p,p[1:]+(p[:1] if loop else [])):
            out.extend([(.75*x+.25*u,.75*y+.25*v),(.25*x+.75*u,.25*y+.75*v)])
        p=out if loop else out+[p[-1]]
    return p

def blob(x,y,rx,ry,c,seed=3,rough=.2):
    r=random.Random(seed)
    a=[i*tau/18 for i in range(18)]
    poly(soften([(x+rx*cos(t)*r.uniform(1-rough,1+rough),y+ry*sin(t)*r.uniform(1-rough,1+rough)) for t in a],2,True),c)

def leaf(x,y,dx,dy,w,c):
    v=hypot(dx,dy) or 1
    a,b=-w*dy/v,w*dx/v
    p=[(x,y),(x+.35*dx+a,y+.35*dy+b),(x+.8*dx+.45*a,y+.8*dy+.45*b),(x+dx,y+dy),(x+.7*dx-.6*a,y+.7*dy-.6*b),(x+.32*dx-a,y+.32*dy-b)]
    poly(soften(p,1,True),c)

def shadow(x,y,w,h):
    oval(x+3,y+2,w*1.07,h*1.08,alpha(shadowc,36))
    oval(x,y,w,h,alpha(shadowc,62))

def tuft(x,y,s=1):
    colors=('739bc3','9bbbd1','ffffff') if snow else ('659c47','79b64a','daef79')
    for i,(dx,dy) in enumerate([(-5,-5),(1,-8),(6,-4)]):
        leaf(x,y,s*dx,s*dy,1.8*s,colors[i])

def flower(x,y,s,color):
    shadow(x,y+1,4*s,1.5*s)
    line([(x,y),(x+1,y-8*s)],1.6*s,'558b39')
    leaf(x,y,-6*s,-4*s,2.5*s,'70a53a')
    for j in range(5):
        t=j*tau/5
        oval(x+1+cos(t)*3*s,y-8*s+sin(t)*3*s,2.35*s,2.35*s,color)
    oval(x+1,y-8*s,2.1*s,2.1*s,'ffa931')

def ground():
    global canvas,d
    gen=np.random.default_rng(123)
    y,x=np.mgrid[:H,:W]
    def noise(w,h):
        tile=Image.fromarray(gen.integers(0,255,(h,w),dtype=np.uint8))
        return np.array(tile.resize((W,H),Image.Resampling.BICUBIC),float)/255-.5
    t=np.clip(.9-((x-525)/735)**2-((y-347)/405)**2+.32*noise(12,9)+.16*noise(40,30)+.05*noise(95,65),0,1)
    a,b=('a3cde6','f5faff') if snow else ('456e4b','b8c874')
    arr=np.array(rgb(a))+(np.array(rgb(b))-rgb(a))*t[:,:,None]
    canvas=Image.fromarray(np.uint8(arr)).resize((W*S,H*S),Image.Resampling.BICUBIC)
    d=ImageDraw.Draw(canvas,'RGBA')
    r=random.Random(414)
    for i in range(2100):
        x,y=r.randrange(W),r.randrange(H)
        w=r.uniform(4,36)
        blob(x,y,w,w*.36,alpha(r.choice(['ffffff','6ba9ce'] if snow else ['448e48','f5ff96']),r.randint(9,32)),i,.35)
    for i in range(2200):
        x,y=r.randrange(W),r.randrange(H)
        if r.random()<.37: tuft(x,y,r.uniform(.48,1.1))
        else:
            for _ in range(3): oval(x+r.randrange(13),y+r.randrange(6),r.uniform(.8,3),1,alpha('ffffff' if snow else 'fcffac',108))

def trail(cx,cy):
    # Smooth only a short distance either side of a turn to keep units on the track.
    path=[(-45,360)]+route('PATH_LEFT')+[(cx,cy-3)]+route('PATH_RIGHT')[::-1]+[(1100,350),(1210,370),(1320,334)]
    p=[]
    for a,b in zip(path,path[1:]):
        n=max(1,int(hypot(b[0]-a[0],b[1]-a[1])/45))
        p.extend([(a[0]+(b[0]-a[0])*j/n,a[1]+(b[1]-a[1])*j/n) for j in range(n)])
    p=soften(p+[path[-1]],3)
    edges=[[],[]]
    r=random.Random(929)
    for i,(x,y) in enumerate(p):
        u,v=p[max(0,i-1)]; a,b=p[min(len(p)-1,i+1)]
        dx,dy=a-u,b-v
        for j,k in enumerate((-1,1)):
            width=37+sin(i*.18+j)*2.5+cos(i*.35)*1.3+r.uniform(-1.4,1.4)
            edges[j].append((x-k*dy*width/hypot(dx,dy),y+k*dx*width/hypot(dx,dy)))
    rim=edges[0]+edges[1][::-1]
    colors=('faffff','9ab9ce','bad3df','dae6eb','a2bac9') if snow else ('92a853','85603f','bf8e59','d5a96e','a3774e')
    for w,c in zip([15,8,5],colors):
        line(rim,w,c,False)
    poly(rim,colors[2])
    for inset,color in [(.85,colors[3]),(.66,'e6eff1' if snow else 'e0b879')]:
        bands=[]
        for edge in edges:
            bands.append([(x+(a-x)*inset,y+(b-y)*inset) for (x,y),(a,b) in zip(p,edge)])
        poly(bands[0]+bands[1][::-1],color)
    for i,(x,y) in enumerate(p):
        for j in (0,1):
            a,b=edges[j][i]
            if r.random()<.26: tuft(a,b+1,r.uniform(.5,1.2))
            if r.random()<.4:
                q=r.uniform(.55,.94)
                oval(x+(a-x)*q,y+(b-y)*q,r.uniform(1,4),r.uniform(.6,1.6),alpha(colors[4],122))
        if r.random()<.35:
            q=r.uniform(-14,14)
            oval(x+q*.4,y+q,r.uniform(2,7),1.2,alpha('fff9d8',150))
    for x,y,s in [(113,354,1),(240,356,.72),(303,311,.85),(350,427,.7),(445,355,.8),(654,372,.66),(753,405,1),(810,292,.78),(913,384,.74),(946,330,.85)]:
        for j in range(3):
            a=x+r.randint(-11,11); b=y+r.randint(-4,5); w=s*r.uniform(3,9)
            oval(a,b,w,w*.63,'7899ae' if snow else 'a78c59')
            oval(a-1,b-2,w*.95,w*.57,'d7eeff' if snow else 'ded1a3')
            oval(a-2,b-3,w*.55,w*.23,'ffffff' if snow else 'fff1be')
    if rain:
        for i,(x,y,w) in enumerate([(81,383,28),(219,322,20),(308,355,13),(394,408,30),(640,388,16),(698,412,24),(867,324,32),(978,382,19),(193,455,37),(815,480,29),(347,235,28),(655,258,23),(474,485,18),(1101,352,32)]):
            blob(x,y+2,w+2,w*.34,alpha('fff4c3',116),i,.36)
            blob(x,y,w,w*.33,alpha('8bcadb',198),i,.36)
            oval(x-4,y-1,w*.42,1.5,'caf9fa')
            for rad in [3,6]: d.arc(pts([(x+3-rad,y+2-rad/2),(x+3+rad,y+2+rad/2)]),5,316,'white',S)
    if snow:
        for i in list(range(12,68,3))+list(range(len(p)-78,len(p)-18,3)):
            x,y=p[i];y+=(-1)**i*4
            oval(x,y,3.2,2.7,'96b9cd')
            for k in (-1,0,1): oval(x+3.8*(1 if i<68 else -1),y+k*2.7,1.2,1.2,'96b9cd')

def fence(x,y,end,dy=0):
    n=round((end-x)/57)
    posts=[(x+i*(end-x)/n,y+dy*i/n+2*sin(i*1.83)) for i in range(n+1)]
    for (a,b),(u,v) in zip(posts,posts[1:]):
        line([(a+3,b+1),(u+3,v+1)],7,alpha(shadowc,65))
        for h in (10,24):
            line([(a,b-h),(u,v-h)],10,'8b502e')
            line([(a,b-h-1),(u,v-h-1)],7,'e49b4e')
            line([(a,b-h-4),(u,v-h-4)],2,'ffd882')
            if snow and h==24:
                line([(a,b-h-5),(u,v-h-5)],5,'c2e1f4')
                line([(a,b-h-7),(u,v-h-7)],4,'ffffff')
                oval(a+13,b-h-4,5,5,'f7fdff')
    for i,(a,b) in enumerate(posts):
        shadow(a+3,b,10,3.5)
        h=36+sin(i*2)*2
        box(a-7,b-h,15,h,3,'804630'); box(a-5,b-h,10,h-3,2,'d58842')
        box(a-5,b-h,4,h-6,2,'f4b964');box(a-7,b-h-1,14,6,2,'ffda89')
        for z in (11,25): oval(a+1,b-z,1.55,1.7,'824731')
        if snow:
            oval(a,b-h,9,5,'c2e0f5');oval(a-1,b-h-2,8,4,'ffffff')
        tuft(a-5,b+3,.8)

def foliage(x,y,s,kind,seed):
    # Each lobed crown has a cool underside, a sun-facing volume and loose leaf marks.
    pal=[('173d36','2e5941','537c3c','839f42','c0c661'),('163d3b','2d6048','548749','80a857','bdd27b'),('273f32','486534','798d38','adac43','e2d476')][kind%3]
    if snow: pal=('254254','345865','5b8291','a8c9d6','e9f5ff')
    r=random.Random(seed)
    clumps=[]
    for i in range(20):
        theta=i*2.4; rad=(i/20)**.5
        a,b=cos(theta)*rad*.78,sin(theta)*rad*.64
        clumps.append((x+a*s,y+b*s,r.uniform(.24,.44)*s))
    for u,v,w in clumps: blob(u,v,w,w*.83,pal[0],int(u),.18)
    for u,v,w in sorted(clumps,key=lambda pt:-pt[1]-.35*pt[0]):
        k=min(2.65,max(.4,1.5-(v-y)/s*1.55-(u-x)/s*.8+r.uniform(-.55,.45)))
        for j in range(48):
            t=r.random()*tau;rad=r.random()**.5
            a=cos(t)*rad;b=sin(t)*rad
            level=max(0,min(3.99,k-.52*b-.42*a+r.uniform(-.55,.65)))
            tone=mix(pal[int(level)],pal[int(level)+1],level%1)
            p=u+w*a;q=v+.8*w*b;size=w*r.uniform(.08,.36)
            oval(p,q,size,size*r.uniform(.55,1),tone)
            if j>21: leaf(p,q,r.choice([-1,1])*size,-size*.85,.36*size,mix(tone,pal[4],.24))
    if snow:
        for a,b,w in [(-.52,.04,.44),(.56,-.03,.38),(.06,.27,.48),(.29,-.35,.56),(-.26,-.38,.62)]:
            u=x+a*s;v=y+b*s;w*=s
            oval(u,v,w,.59*w,'b6dcee');oval(u-w*.05,v-w*.15,w*.95,w*.51,'f5fcff');oval(u-w*.25,v-w*.32,w*.5,w*.25,'ffffff')

def tree(x,y,s,seed,apple=False):
    shadow(x+12*s,y,54*s,14*s)
    for w,c in [(16,'693e32'),(11,'aa6236'),(5,'db8944')]:
        line([(x-w*.16,y-4*s),(x-w*.18,y-43*s)],s*w,c)
    for k in (-1,1): line([(x,y-19*s),(x+20*k*s,y-46*s)],6*s,'86512e')
    tuft(x-8*s,y+1,s*1.2);tuft(x+11*s,y+1,s*1.4)
    foliage(x,y-66*s,54*s,seed%3,seed)
    if apple and not snow:
        for a,b in [(-32,-62),(-11,-88),(25,-75),(8,-50),(37,-52)]:
            u=x+a*s;v=y+b*s
            oval(u,v,6*s,6*s,'b83e30');oval(u-1*s,v-1*s,5.1*s,5*s,'fc5b35')
            oval(u-2*s,v-3*s,1.65*s,1.4*s,'fff6be');leaf(u,v-5*s,6*s,-5*s,3*s,'407d36')

def bush(x,y,s,seed):
    shadow(x+2,y,s,s*.24);foliage(x,y-s*.47,s,seed%3,seed)
    if not snow and seed%3==1:
        for i in range(5):
            oval(x+sin(i*4)*s*.6,y-s*(.4+.32*cos(i*5)),2.8,2.6,'ff8970')

def mill(x,y):
    shadow(x+10,y,71,16)
    poly([(x-47,y),(x-32,y-99),(x+32,y-99),(x+47,y)],'975834')
    poly([(x-44,y-4),(x-30,y-96),(x+30,y-96),(x+44,y-4)],'e6ab6b')
    poly([(x-44,y-6),(x-30,y-96),(x+12,y-96),(x+21,y-6)],'ffecb0')
    for i in range(16):
        a=x-32+i*17%58;b=y-7-(i*23)%68
        box(a,b,9,4,1.5,'e9ba79')
    box(x-48,y-9,96,10,3,'985338'); box(x-47,y-10,94,4,2,'cc8442')
    for w,c in [(15,'9d5531'),(12,'602f2b'),(9,'b66336')]:
        box(x-w,y-20,2*w,19,1,c); oval(x,y-20,w,w,c)
    for k in (-5,0,5): line([(x+k,y-25),(x+k,y-3)],1,'81422e')
    oval(x+6,y-12,2,2,'ffda69')
    for k in (-1,1):
        u=x+k*26;v=y-47
        box(u-7,v-9,14,19,6,'915131');box(u-5,v-7,10,14,4,'ffcf53' if rain or snow else '70bdca')
        line([(u-7,v),(u+7,v)],2,'fff2cf');line([(u,v-7),(u,v+7)],2,'fff2cf')
    for i in range(4):
        w=48-i*9;v=y-83-i*11
        poly(soften([(x-w,v),(x-w+5,v-11),(x,v-34+i*4),(x+w-5,v-11),(x+w,v),(x,v+5)],1,True),'943732')
        poly(soften([(x-w,v-4),(x-w+5,v-13),(x,v-36+i*4),(x+w-5,v-13),(x+w,v-4),(x,v+1)],1,True),'eb5540' if not snow else 'cce8f8')
        line([(x-w*.73,v-7),(x-w*.23,v-6)],3,'ff9062' if not snow else 'ffffff')
    if snow: line([(x-43,y-84),(x+43,y-84)],4,'f7fcff')
    u,v=x,y-85
    for i in range(4):
        t=i*pi/2+.63
        def rot(a,b): return (u+a*cos(t)-b*sin(t),v+a*sin(t)+b*cos(t))
        poly([rot(17,-2),rot(66,-2),rot(63,14),rot(23,10)],'a45a31')
        poly([rot(19,0),rot(64,0),rot(61,12),rot(24,8)],'fff3cf')
        for a in (28,39,50,61): line([rot(a,0),rot(a,7+a*.08)],1.7,'efbc7a')
        line([rot(0,-2),rot(67,-2)],5,'813f29');line([rot(0,-3),rot(67,-3)],2,'e39955')
    for w,c in [(11,'783926'),(8,'ffd57a'),(5,'c26734')]: oval(u,v,w,w,c)


def garden(x,y):
    # Raised planting beds, carrots, young cabbages and ripe pumpkins.
    for j in range(3):
        a=x-j*8;b=y+j*35
        box(a,b,215,35,15,'8b5031');box(a,b-2,215,32,13,'cc8545');box(a+4,b+2,207,24,11,'985b37')
        if snow: box(a+1,b-3,212,32,14,'dcedfa')
        for i in range(7):
            u=a+18+30*i;v=b+16+sin(i)*2
            shadow(u,v+3,12,4)
            if snow:
                oval(u,v,13,7,'b2d5ea');oval(u-1,v-3,12,7,'ffffff')
                if i%3==1: tuft(u,v-3,.92)
            elif j==1:
                oval(u,v,8,5,'ff902f');oval(u-2,v-2,4,2,'ffcb5a')
                for k in (-1,0,1): leaf(u,v-2,k*10,-16+6*abs(k),5,('a4d740','62b744','88d449')[k])
            elif j==0:
                oval(u,v,12,8,'448143');oval(u,v-4,9,8,'8fc943');oval(u,v-6,6,5,'d3ec74')
                for k in [-1,1]: leaf(u,v+5,k*13,-12,6,'66b849')
            else:
                for k in (-1,1,0):
                    oval(u+k*5,v,7,9,'c35621');oval(u+k*5,v-2,6,8,'ff9d22' if k==0 else 'f88124')
                oval(u-3,v-6,2,3,'ffd664');line([(u,v-10),(u+2,v-14)],3,'4c8139');leaf(u,v-9,-10,-4,4,'8ec741')

def pond():
    p=soften([(669,598),(727,575),(776,578),(806,538),(901,531),(939,559),(1019,576),(1057,632),(1001,699),(923,709),(878,668),(811,687),(734,655),(687,661)],3,True)
    for width,color in [(25,'c8e566' if not snow else 'ffffff'),(16,'a47843' if not snow else '86acc1'),(10,'e2b867' if not snow else 'abd0ec'),(5,'fff6bb' if not snow else 'ffffff')]:
        line(p+p[:1],width,color)
    poly(p,'41b7ba' if not snow else '90c9e8')
    for w,c in [(11,'6adaCE'),(4,'b2f3d8')]: line(p+p[:1],w,c if not snow else 'ddf7ff')
    blob(838,612,133,39,'39a6c0' if not snow else 'addff0',8,.22)
    r=random.Random(56)
    for i in range(65):
        u=r.uniform(722,1010);v=r.uniform(583,646)
        w=r.uniform(2,17)
        line([(u-w,v),(u+w,v-2 if snow else v)],r.uniform(.8,2.5),alpha('e7ffff',r.randrange(35,160)))
    if not snow:
        for i,(x,y,s) in enumerate([(750,615,14),(775,632,10),(820,589,11),(890,568,15),(914,579,10),(940,643,16),(920,627,11),(982,613,9)]):
            oval(x+2,y+2,s,s*.6,'268691')
            d.pieslice(pts([(x-s,y-s*.59),(x+s,y+s*.59)]),65+i*50,385+i*50,fill='#a6dd59')
            if i in [0,3,5]:
                for k in [-1,1,0]:leaf(x,y,k*9,-10+abs(k)*4,4,'fff3f0' if k==0 else 'ff91af')
                oval(x,y-2,3,1.5,'ffe67f')
    else:
        for x,y in [(780,615),(880,575),(930,642)]:
            for i in (0,8):line([(x+i,y),(x+40+i,y-20)],4 if not i else 1.5,'e6fcff')
    for x,y in [(698,652),(731,661),(789,575),(960,687),(1019,606),(939,566)]:
        for i in range(7):
            a=x+r.uniform(-13,13);h=r.uniform(14,33)
            leaf(a,y,r.uniform(-10,10),-h,4,'508a55' if not snow else '88a7b4')
            if i%3==0:
                line([(a,y),(a+3,y-h-5)],2,'79793c');line([(a+3,y-h-1),(a+5,y-h-12)],4,'a65a2c')
        if snow: oval(x,y,20,6,'ffffff')

def bale(x,y):
    shadow(x+6,y,35,9)
    box(x-30,y-36,60,36,7,'aa6b2f');box(x-28,y-35,54,31,6,'eeaa34');box(x-28,y-36,56,13,6,'ffda5d')
    for i in range(32):
        a=x-26+i*17%45;b=y-6-i*13%28
        line([(a,b),(a+5,b-1)],1.5,'ffec95' if i%2 else 'df8b2a')
    for k in (-16,16):
        line([(x+k,y-35),(x+k-3,y-26),(x+k-3,y-3)],4,'a55d30');line([(x+k,y-35),(x+k-3,y-26),(x+k-3,y-3)],1.5,'d7914d')
    if snow: box(x-29,y-40,58,12,6,'ffffff')

def landscape():
    r=random.Random(3645)
    # The coop and its health bar stay live in the game. Only paint the ground here.
    pos=re.search(r'COOP_POS:\s*\{\s*x:\s*(-?\d+),\s*y:\s*(-?\d+)',CONFIG)
    cx,cy=640+int(pos[1]),360-int(pos[2])+25
    ground(); trail(cx,cy)
    shadow(cx+4,cy+3,84,26)
    straw=random.Random(134)
    for i in range(110):
        t=straw.random()*tau
        a=cx+cos(t)*straw.uniform(68,91);b=cy+sin(t)*straw.uniform(19,29)
        line([(a,b),(a+straw.uniform(-6,6),b+straw.uniform(-3,3))],1.6,straw.choice(['c68d44','ffcc56','fff0a3']))
    for k in (-1,1):
        tuft(cx+77*k,cy-9,1.2); tuft(cx+70*k,cy-13,.92)
    for i in range(78):
        x=r.randrange(W);y=r.choice([r.randrange(165,275),r.randrange(465,650)])
        if 439<x<627 and 209<y<280: continue
        for j in range(r.randrange(2,6)):
            a=x+r.uniform(-23,23);b=y+r.uniform(-9,9)
            if snow: oval(a,b,3,1.7,alpha('ffffff',180))
            else: flower(a,b,r.uniform(.45,.97),r.choice(['fffbe3','fffbe3','ff9180','ffcc37','fffbe3']))
    # Back orchard and perimeter frame. HUD ends at y=90, shop begins at x=1020.
    for i in range(25):tree(i*56,79+r.randrange(-15,23),r.uniform(.89,1.28),i+7)
    for i in range(18):tree(i*81-16,145+r.randrange(-15,12),r.uniform(.8,1.24),i+5,i%3==2)
    for i in range(40):bush(i*34,157+r.randrange(-7,9),r.uniform(16,31),i+10)
    for x in (12,1065,1250):
        for i in range(3): tree(x+sin(i*18)*20,186+i*58,1.07,i+2,i%2==0)
    fence(61,192,210,-6);fence(334,175,727,7);fence(757,181,1014,16)
    mill(249,240)
    for a,b,s in [(115,209,1.06),(72,247,.93),(940,235,1.1),(1000,278,1.23),(1167,240,1.45)]: tree(a,b,s,int(a),True)
    for i,(x,y,w) in enumerate([(32,323,35),(71,277,19),(158,217,28),(188,235,18),(304,235,21),(331,221,27),(430,188,16),(695,193,18),(877,213,24),(1012,300,18),(1125,267,38)]): bush(x,y,w,i+35)
    for x,y in [(793,229),(852,231),(821,199),(1116,301)]: bale(x,y)
    pond();garden(171,564)
    fence(102,535,312,8);fence(370,569,592,8);fence(865,506,1036,-12)
    for x,y in [(478,622),(538,626),(507,592),(1100,520),(1160,524)]:bale(x,y)
    for i,(x,y,s) in enumerate([(4,508,1.15),(64,563,1.08),(109,633,1.22),(17,663,1.46),(1041,558,1.23),(1122,610,1.45),(1208,560,1.13),(1277,620,1.6),(627,705,1.27),(420,746,1.04),(1070,735,1.68)]):tree(x,y,s,i,i%2==1)
    for i in range(36): bush(i*38,743+r.randrange(-9,22),r.uniform(27,52),i+110)
    for i,(x,y,w) in enumerate([(65,464,20),(103,502,23),(147,551,22),(401,568,23),(570,663,19),(687,693,19),(966,523,20),(1017,556,24),(1160,505,34)]):bush(x,y,w,i+106)

def finish(key):
    im=canvas.resize((W,H),Image.Resampling.LANCZOS)
    arr=np.asarray(im,dtype=float)
    y,x=np.mgrid[:H,:W]
    n=np.random.default_rng(142)
    light=np.array(Image.fromarray(n.integers(0,255,(7,10),dtype=np.uint8)).resize((W,H),Image.Resampling.BICUBIC))/255
    vignette=np.clip(((x-549)/755)**2+((y-355)/480)**2,0,1)
    if key=='sunny':
        arr=arr*(1.055-.105*vignette[:,:,None])+np.array([7,3,0])*(1-light[:,:,None])
    elif key=='cloudy':
        gray=arr.mean(axis=2)[:,:,None]
        arr=(.75*arr+.25*gray)*[.85,.93,1.03]*(.83+.23*light[:,:,None])+[10,15,26]
    elif rain:
        gray=arr.mean(axis=2)[:,:,None]
        arr=(.8*arr+.2*gray)*[.55,.73,.89]*(.9+.18*light[:,:,None])+[13,23,42]
    else:
        arr=arr*[.91,.96,.999]+[7,10,10]
    # Low winter light and broken orchard shadows across the meadow.
    grain=0
    for k,amp in [(15,.24),(45,.13),(146,.08),(420,.052)]:
        tile=Image.fromarray(n.integers(0,255,(k//2,k),dtype=np.uint8))
        grain=grain+amp*(np.asarray(tile.resize((W,H),Image.Resampling.BICUBIC))/255-.5)
    arr=(arr*.8+arr.mean(axis=2)[:,:,None]*.2)*(1+grain[:,:,None])
    arr+=n.normal(0,2.7,(H,W,1))
    im=Image.fromarray(np.uint8(np.clip(arr,0,255)))
    im.save(OUT/(key+'.jpg'),quality=95,subsampling=0,optimize=True)

if __name__=='__main__':
    for key in ('sunny','cloudy','rain','snow'):
        rain,snow=key=='rain',key=='snow'
        shadowc='406998' if snow else '22563c'
        landscape(); finish(key)
        print(key,flush=True)
