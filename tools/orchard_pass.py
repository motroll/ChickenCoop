"""Season album illustrations. Uses the existing orchard ink, timber and tile templates."""
import random
from math import sin,cos,pi
from PIL import Image,ImageDraw,ImageOps
import orchard as o
import orchard_market as m
from orchard import f,L,E,Q,ellipse,box,path,tone

INK='#522920'
def flower(x,y,r):
    for i in range(5):
        a=i*2*pi/5
        E(x+cos(a)*r*.64,y+sin(a)*r*.64,r*.52,r*.52,'#ffadc4','#b24765',r*.1)
    ellipse(x,y,.33*r,.33*r,'#ffdc59')
def flake(x,y,r):
    for i in range(6):
        a=i*pi/3;u=cos(a)*r;v=sin(a)*r
        L([(x,y),(x+u,y+v)],'#fff9dd',.19*r)
        L([(x+.58*u+.3*v,y+.58*v-.3*u),(x+.8*u,y+.8*v),(x+.58*u-.3*v,y+.58*v+.3*u)],'#fff9dd',r*.12)
def ear(x,y,r):
    L([(x-r*.7,y+r*.9),(x+.6*r,y-r)],'#95401e',r*.19)
    for i in range(4):
        u=x+r*(i*.27-.44);v=y+r*(.45-i*.37)
        for d in [1,-1]:
            Q('#ffd247',(u,v),(u+d*r*.1,v-r*.4,u+d*r*.46,v-r*.35),(u+d*r*.46,v,u,v),o='#8d4823',w=r*.09)

def decorate(key,baby,low):
    i=int(key[-1]);x,y=(40,56) if baby else (39,53)
    accent=['#224973','#277658','#a0321e'][i]
    if not baby:
        for k in range(4):
            L([(11+k,26+k*5),(20+k*2,35+k*4)],['#c4efff','#ffe2c4','#ffca46'][i],1.25)
    Q(accent,(x-10,y-7),(x-3,y-4,x+9,y-6,x+12,y-10),(x+11,y+6,x+4,y+9,x,y+12),(x-10,y+7,x-10,y-7),o='#773921',w=1.1)
    L([(x-9,y-6),(x,y-4),(x+11,y-9)],'#ffdd7f',1.35)
    [flake,flower,ear][i](x+1,y+1,5.6)
    if not baby and not low:
        L([(57,35),(66,39),(77,36)],accent,3.6)
        E(69,41,2.9,3.3,'#ffd25f','#763721',.9);box(68.4,41,1,2,'#813c20')

def house(i):
    o.start();rng=random.Random(301+i)
    src=Image.open(m.YARD/('house_'+str([2,3,1][i])+'.png')).convert('RGBA')
    f.im.alpha_composite(src.resize((500,500),Image.Resampling.LANCZOS))
    if i==0:
        for x in (9,91):
            box(x-1,39,2,32,INK)
            for k in range(3):
                y=31+k*9;w=6+k
                Q('#276058',(x,y-10),(x-w,y+6),(x,y+8),(x+w,y+6),o='#153e39',w=.7)
                path([(x,y-11),(x-w+.4,y+5),(x-1,y+2),(x+4,y+5),(x+w,y+4)],'#e8fbff')
        Q('#cedfee',(22,24),(78,24),(87,43),(72,40,49,44,14,43),o='#406280',w=1)
        path([(21,24),(38,20,55,26,78,23),(84,38),(46,34,26,41,15,39)],'#f1fbff')
        for j in range(15):
            x=17+j*4.7;y=40+1.4*sin(j)
            ellipse(x,y,3.6,2.2,'#ffffff');L([(x,y),(x,y+rng.uniform(2,6))],'#deffff',1.7)
        for x in [30,68]:
            L([(x,31),(x,43)],INK,.8);E(x,38,4.3,5.3,'#c82824',INK,.75)
            ellipse(x,38,2.4,3.9,'#ff8733');box(x-2,32,4,1.4,'#764126');box(x-2,43,4,1.3,'#ffcb50')
        for x in (30,69):
            box(x-4,51,9,9,'#ffc852');box(x,51,.85,9,'#713d25');box(x-4,55,9,.8,'#713d25')
        for x in (14,24,74,84):ellipse(x,68,7,2.7,'#e2fcff')
    if i==1:
        for sign in [-1,1]:
            x=50+sign*36
            L([(x,66),(x+sign*5,42),(x+sign*2,25)],INK,3)
            for j in range(64):
                a=rng.random()*6.28;d=rng.random();u=x+13*cos(a)*d;v=30+17*sin(a)*d
                ellipse(u,v,3.8,3.1,rng.choice(['#ffbac3','#d16381','#f2829c','#ffdbcb']))
            for j in range(16):flower(x+rng.uniform(-9,9),rng.uniform(18,43),rng.uniform(1.4,2.7))
        L([(18,36),(33,40),(50,41),(67,40),(82,36)],'#693728',1)
        for j in range(7):flower(26+j*8,38+3*sin(pi*j/6),2.9)
    if i==2:
        for x in (9,88):
            for j in range(9):ear(x+rng.uniform(-5,6),rng.uniform(48,63),3.6)
            box(x-7,63,14,6,'#d68a2a');box(x-6,64,12,2,'#fed472');box(x-1,63,2,6,'#724529')
        for j in range(4):
            a=j*pi/2+.55
            def at(r,t):return (74+cos(a)*r+sin(a)*t,27+sin(a)*r-cos(a)*t)
            Q('#ffe4ae',at(4,0),at(19,0),at(19,5),at(4,2),o=INK,w=.78)
            for u in range(7,19,4):L([at(u,0),at(u,1.3+u*.19)],'#bf8035',.62)
            L([at(0,0),at(20,0)],INK,1.45)
        E(74,27,3,3,'#ffc34b',INK,1)
    E(50,35,6.8,6.8,['#315a7b','#295f4c','#9b3b27'][i],'#f3ad3c',1.25)
    [flake,flower,ear][i](50,35,4.4)
    o.finish('lodge_'+str(i),384,grain=3)

def plate(i):
    w,h=332,145;m.walnut(w,h)
    bg=Image.open(m.YARD.parent/'weather'/(['snow','spring','autumn'][i]+'.jpg')).convert('RGBA')
    a=ImageOps.fit(bg,(2*w-24,2*h-24),centering=(.55,.55));m.im.alpha_composite(a,(12,12))
    def actor(key,x,y,size,flip=False):
        a=Image.open(m.YARD/(key+'.png')).convert('RGBA').resize((size*2,size*2),Image.Resampling.LANCZOS)
        m.im.alpha_composite(ImageOps.mirror(a) if flip else a,(2*x-size,2*y-size))
    actor('lodge_'+str(i),104,72,157)
    actor('rare_festival_'+str(i),249,77,104,True)
    actor('rare_chick_festival_'+str(i),185,104,55)
    for x in [9,w-10]:
        for y in [9,h-10]:m.pin(x,y,3.3)
    m.save('pass_'+str(i))

if __name__=='__main__':
    for i,colors in enumerate([('#e3f3ff','#759cc6','#11325c','#4688a6'),('#ffaeac','#d76776','#224835','#358373'),('#ee9c38','#b44924','#50222c','#b75722')]):
        key='festival_'+str(i);o.plumage[key]=colors
        for baby in [False,True]:
            for low in [False,True]:o.bird(key,baby,low,decorate)
        house(i);plate(i)
