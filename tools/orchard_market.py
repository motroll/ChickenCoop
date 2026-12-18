"""Walnut, brass and linen frames for the orchard. Draw at 2x logical game units.
Run after orchard.py. All prices, labels and state remain live in Cocos.
"""
from pathlib import Path
from PIL import Image,ImageDraw,ImageColor
from math import sin,cos,pi,hypot
import random,json,uuid
import numpy as np

YARD=Path(__file__).resolve().parents[1]/'assets/resources/yard'
S=2
INK='#39251e';WOOD='#7b492d';BRASS='#c49250';LIGHT='#ffe4a2';IVORY='#fff2cd'

def pts(p):return [(round(x*S),round(y*S)) for x,y in p]
def rect(box,c,r=0,o=None,w=1):d.rounded_rectangle(pts([box[:2],box[2:]]),int(r*S),fill=c,outline=o,width=int(w*S))
def oval(x,y,w,h,c,o=None,b=1):d.ellipse(pts([(x-w,y-h),(x+w,y+h)]),c,o,width=int(b*S))
def line(p,c,w=1):d.line(pts(p),fill=c,width=max(1,round(w*S)),joint='curve')
def poly(p,c,o=None,w=1):
    d.polygon(pts(p),fill=c)
    if o:line(p+[p[0]],o,w)

def canvas(w,h):
    global im,d,W,H,rng
    W,H=w,h;rng=random.Random(w*29+h);im=Image.new('RGBA',(S*w,S*h));d=ImageDraw.Draw(im,'RGBA')

def save(key,name='board_'):
    # Canvas fibre. Render once offline, never synthesize textures during a wave.
    pixels=np.array(im);r=np.random.default_rng(125)
    grain=r.normal(0,2,(H*S,W*S))+r.normal(0,.95,(H*S,1))
    pixels[:,:,:3]=np.uint8(np.clip(pixels[:,:,:3].astype(float)+grain[:,:,None],0,255))
    p=YARD/(name+key+'.png');Image.fromarray(pixels).save(p,optimize=True)
    m=p.with_suffix('.png.meta')
    if not m.exists():
        template=(YARD/'hen_common.png.meta').read_text('utf-8-sig')
        m.write_text(template.replace(json.loads(template)['uuid'],str(uuid.uuid4())).replace('hen_common',p.stem),'utf8')
    info=json.loads(m.read_text('utf-8-sig'));tex=info['subMetas']['6c48a']['userData']
    if tex['minfilter']!='linear' or tex['magfilter']!='linear':
        tex.update(minfilter='linear',magfilter='linear');m.write_text(json.dumps(info,ensure_ascii=False,indent=2)+'\n','utf8')

def pin(x,y,r=3):
    oval(x,y+.6,r+.7,r+.7,'#41231c');oval(x,y,r,r,BRASS);oval(x-.4,y-.7,r*.73,r*.62,'#f4cf82');line([(x-r*.52,y+r*.45),(x+r*.52,y-r*.45)],'#79502d',.9)

def wheat(x,y,k=1,scale=1):
    def at(a,b):return (x+k*a*scale,y+b*scale)
    line([at(0,0),at(14,-4),at(32,-18)],'#ddb564',1.1)
    for i in range(5):
        u=6+i*4.5;v=-2-i*3
        for sign in (-1,1):
            a,b=(2,-9) if sign<0 else (9,0)
            poly([at(u,v),at(u+a*.5-1,v+b*.5-1.5),at(u+a,v+b),at(u+a*.5+1.2,v+b*.5+1)],'#e5b55f')
            line([at(u+.5,v-1),at(u+a*.88,v+b*.9)],'#fff1ba',.65)

def surround(x,y,u,v,colors,r):
    for i,c in enumerate(colors):rect((x+i,y+i,u-i,v-i),c,max(1,r-i))

def walnut(w,h):
    canvas(w,h);surround(0,1,w-1,h-1,['#37241e','#43271e','#5c3424','#be8651','#e7b26a','#73432e','#663922'],14)
    rect((6,5,w-7,h-8),'#855336',9)
    for i in range(int(h*1.7)):
        y=7+rng.random()*(h-17);x=rng.uniform(8,w-10);length=rng.uniform(12,122)
        line([(min(w-9,x+j*length/18),y+sin(j*.32+x)*.8+sin(j*.8+y)*.32) for j in range(19)],rng.choice(['#74442b','#995e36','#a16a42','#673c2b']),rng.uniform(.4,1.4))
    for i in range(6,w-40,92):
        x=i+28;y=rng.randint(12,h-15)
        for r in (4,9,12):oval(x,y,r,r*.24,None,'#683d2a',.6)
    for x in (9,w-10):
        for y in (10,h-12):pin(x,y,2.8)

def tile(x,y,u,v,light=False):
    colors=[INK,'#e4bc79','#684126','#d1a76b','#f6e5b8'] if light else [INK,'#dbb373','#795330','#122f2c','#254d41']
    surround(x,y,u,v,colors,11)
    for j in range(int(y+5),int(v-5),2):
        line([(x+6,j),(u-6,j)],('#f9e9c2' if j<(y+v)/2 else '#eddbab') if light else ('#295144' if j<(y+v)/2 else '#24483f'),.55)
    rect((x+5,y+5,u-5,v-5),None,6,'#c79a59' if light else '#8e9264',.65)

def coin(x,y,r):
    for offset,tint in [(2,'#6f3920'),(.5,'#d38725'),(-1,'#ffdd7b')]:oval(x,y+offset,r,r,tint,'#7d4920',1)
    oval(x,y-1,r*.76,r*.76,'#eb9e27','#b5681e',1.2);oval(x,y-1,r*.61,r*.61,'#f5b73b','#ffe497',1)
    rect((x-r*.26,y-1-r*.26,x+r*.26,y-1+r*.26),'#844324',1,'#ffdd74',1)
    line([(x-r*.85,y-r*.34),(x-r*.58,y-r*.74),(x-r*.17,y-r*.94)],'#fff5cc',1.6)

def counter():
    walnut(1004,80);tile(15,10,181,68,True);tile(187,10,392,68,True);tile(398,10,620,68)
    for j in range(4):
        y=52-j*5;rect((26,y-5,50,y+1),'#c57620',2,'#794423');oval(38,y-5,11.5,2.6,'#ffdf85','#955120')
    coin(52,42,14.3)
    # Coop in a painted roundel, paired with the live durability gauge.
    oval(212,39,17,17,'#ae7738','#774124',1.2);oval(212,38,15,15,'#436450','#ffe4a4',1)
    rect((202,36,222,48),'#f1cf8f',1,INK);rect((209,40,215,48),INK,1)
    poly([(198,37),(212,25),(226,37)],'#c04d30',INK,1.4);line([(199,36),(212,25),(225,36)],'#ffcc81',1.3)
    for x in (409,609):
        for y in (21,57):pin(x,y,1.6)
    save('counter')
    walnut(252,80);tile(15,10,236,68)
    poly([(27,40),(51,40),(54,61),(41,54),(30,62)],'#a03e26',INK,1)
    for r,c in [(17,INK),(16,'#e7b66a'),(14,'#975625'),(12,'#d78b38'),(11,'#8a412a')]:oval(40,35,r,r,c)
    poly([(40+sin(i*pi/5)*(10 if i%2==0 else 5),35-cos(i*pi/5)*(10 if i%2==0 else 5)) for i in range(10)],'#ffdf7e','#fff1b2',.7)
    save('level')
    walnut(264,64);tile(9,7,254,55)
    rect((21,14,53,49),'#f4d9a3',4,INK,1.4);rect((21,12,53,45),'#92412b',3,'#ce9250',1.2);line([(27,13),(27,44)],INK,2)
    oval(40,27,6,8,'#ffe8b5','#733720');poly([(38,43),(46,43),(46,53),(42,49),(38,53)],'#ecad47',INK,.9);save('album')

def linen(x,y,u,v):
    rect((x,y,u,v),'#1e443b',7,'#392718',2)
    for j in range(y+5,v-4,3):line([(x+3,j),(u-3,j)],'#21493f',.55)
    for i in range(x+5,u-4,3):line([(i,y+4),(i,v-4)],'#244c41',.5)
    for j in range(y+19,v-14,32):
        for i in range(x+17,u-15,32):
            line([(i-15,j),(i,j-15),(i+15,j),(i,j+15),(i-15,j)],'#315548',.65)
            for k in (-1,1):
                line([(i,j+3*k),(i,j+6*k)],'#3c6251',1);line([(i+3*k,j),(i+6*k,j)],'#3c6251',1)
    rect((x+3,y+3,u-3,v-3),None,4,'#b49a62',1)

def paper(x,y,u,v):
    surround(x,y,u,v,['#462916','#bb8447','#f7d897','#f8e6bb'],8)
    for i in range(int((u-x)*(v-y)*.01)):
        a=rng.uniform(x+5,u-9);b=rng.uniform(y+5,v-5);line([(a,b),(a+rng.uniform(1,4),b+.3)],rng.choice(['#f4dead','#fff0c8','#eed5a5']),.5)
    rect((x+6,y+6,u-6,v-6),None,4,'#b68951',.8)
    for a in (x+9,u-9):
        for b in (y+9,v-9):pin(a,b,2)

def stall():
    walnut(252,612);linen(10,18,241,600)
    # Individually folded linen awning. Keep a clear 36 px touch band for the tabs.
    for i in range(9):
        x=i*28;rgb=ImageColor.getrgb('#a7442c' if i%2==0 else '#eed5a0')
        for j in range(56):
            t=j/55;u=x+j/2;v=22+8*sin(pi*t)
            c=tuple(min(255,int(z*(.83+.23*sin(pi*t)+.11*sin(2*pi*t)))) for z in rgb)
            line([(u,2),(u,16),(u,v)],c,.55)
        for dy,c in [(1,INK),(-1,'#e7b574')]:line([(x+j,22+dy+8*sin(pi*j/28)) for j in range(29)],c,1.2)
        line([(x+1,16),(x+27,16)],'#865333',1);line([(x+2,15),(x+26,15)],'#f2c887',.9)
    line([(3,2),(249,2)],'#452620',3);line([(4,3),(248,3)],'#f6c46c',1.4)
    for y in (78,465):
        rect((5,y,246,y+7),'#97572e',3,INK);line([(8,y+2),(242,y+2)],'#e7b06c',1);pin(10,y+3,2);pin(241,y+3,2)
    paper(14,472,237,595)
    for x in range(32,217,6):line([(x,510),(x+2.4,510)],'#b69564',.7)
    for x,k in [(32,1),(220,-1)]:wheat(x,499,k,.67)
    save('stall')
    walnut(492,324);linen(14,14,477,308);paper(35,105,457,218)
    for x,k in [(136,1),(356,-1)]:wheat(x,76,k,1.1)
    save('quote')
    walnut(936,640);linen(16,16,919,623)
    rect((20,21,915,96),'#5d3726',7,'#ca924e',1.6)
    for y in range(23,94):
        x=rng.randint(26,730);line([(x,y),(x+80,y-.7),(x+175,y)],rng.choice(['#6e4229','#522f20','#643929']),.75)
    line([(27,93),(908,93)],'#a57540',1)
    for x,k in [(58,1),(876,-1)]:wheat(x,76,k,1.4);wheat(x+7*k,79,k,.93)
    paper(43,460,893,594)
    for x,k in [(66,1),(869,-1)]:wheat(x,565,k,1.15)
    for x in [10,925]:
        for y in [70,310,571]:pin(x,y,3.6)
    save('oak')

def egg(x,y,r):
    oval(x,y,r*.8,r,'#c69557','#73401d',1.6);oval(x-.6,y-1,r*.69,r*.87,'#f4dfaf');oval(x-2,y-2,r*.47,r*.62,'#fff6d9')

def icons():
    for key in ['egg','eggs','hatch','nest','auto','feed','raise','fortify','repair','speed','sound','mute','barn','workshop','orders','lantern']:
        canvas(48,48)
        if key in ['eggs','nest','hatch','egg']:
            if key=='egg':egg(24,25,18)
            elif key=='hatch':
                egg(22,25,17);line([(10,21),(17,25),(22,21),(28,27),(34,23)],'#a46536',2)
                poly([(31,4),(35,12),(43,15),(35,18),(32,25),(29,18),(21,15),(29,12)],'#f5b52b','#915522',1.5)
            else:
                if key=='eggs':
                    for x,y in [(23,16),(13,21),(33,21)]:egg(x,y,10)
                else:egg(23,20,13)
                poly([(4,23),(44,23),(38,40),(10,40)],'#bb7133',INK,2)
                for y in (25,30,35):line([(6+(y-25)*.35,y),(42-(y-25)*.35,y)],'#f0bd66',2)
                for x in range(10,40,7):line([(x,24),(x+(24-x)*.3,39)],'#764827',1.5)
                if key=='nest':
                    for j in range(16):
                        x=rng.randint(4,33);y=rng.randint(24,36);line([(x,y),(x+9,y+rng.choice([-6,5]))],'#fae09a',1.6)
        if key=='speed':
            for x in [4,23]:poly([(x,10),(x+20,24),(x,38)],'#ffda83','#74442d',1.5);line([(x+2,32),(x+2,14),(x+13,22)],'#fff4b7',2)
        if key in ['sound','mute']:
            poly([(4,17),(13,17),(25,7),(25,41),(13,31),(4,31)],'#f7d683','#704322',1.6)
            line([(12,20),(12,28)],'#b88b53',2)
            if key=='mute':
                for k in [-1,1]:line([(31,24+k*6),(42,24-k*6)],'#fff1bb',4)
            else:
                for i in (0,1):line([(30+i*5,17-5*i),(34+7*i,24),(30+i*5,31+5*i)],'#fff0ac',3)
        if key in ['fortify','barn','repair']:
            rect((8,19,40,41),'#d59244',1,INK,2);rect((19,26,29,41),'#65442c',1)
            poly([(3,21),(24,5),(45,21)],'#ae4730',INK,2);line([(13,21),(13,39)],IVORY,2)
            if key=='repair':
                oval(35,32,11,11,'#337557',INK,1.6);line([(35,25),(35,39)],IVORY,4);line([(28,32),(42,32)],IVORY,4)
            if key=='fortify':
                poly([(24,23),(44,23),(42,36),(34,44),(26,36)],'#415c64',INK,1.8);line([(28,26),(33,39),(40,26)],'#f3ce72',2.5)
        if key=='feed':
            poly([(14,6),(34,6),(29,14),(40,27),(39,39),(30,43),(10,41),(7,31),(19,14)],'#b28046',INK,2)
            oval(23,32,13,9,'#d6ab63');line([(14,14),(33,14)],'#9c371d',4);wheat(12,38,1,.72)
        if key=='raise':
            rect((5,16,42,37),'#d29547',5,INK,1.8);rect((3,14,44,21),'#764125',3,INK,1.5)
            for x in range(9,42,6):oval(x,rng.randint(11,16),3,4,'#f7c43e','#a5581e',1)
            for x in [12,34]:line([(x,35),(x,41)],INK,4)
            line([(10,25),(36,25)],'#f8db93',2)
        if key=='auto':
            for i in range(8):
                a=pi*i/4;line([(24+cos(a)*13,24+sin(a)*13),(24+cos(a)*20,24+sin(a)*20)],'#345456',7)
            oval(24,24,17,17,'#52827e',INK,1.6);egg(24,24,11)
        if key=='orders':
            rect((5,10,42,38),'#cf9b56',4,INK,1.8)
            poly([(6,36),(23,21),(41,36)],'#edc47c','#85592c',1)
            poly([(5,12),(42,12),(24,29)],'#fff1c3','#805128',1.4)
            oval(24,26,6,6,'#b54126','#793422',1);oval(23,25,3.8,3.8,None,'#f49b53',.9)
        if key=='workshop':
            for i in range(10):
                t=i*pi/5;a,b=cos(t),sin(t)
                line([(24+14*a,24+14*b),(24+20*a,24+20*b)],'#e6a749',6)
            for r,c in [(17,INK),(16,'#f5c36f'),(14,'#ae672f'),(12,'#73452b')]:oval(24,24,r,r,c)
            wheat(13,31,1,.66)
        if key=='lantern':
            oval(24,10,7,7,None,'#ffe196',2.7)
            rect((11,12,37,39),'#97412a',6,INK,2);rect((15,15,33,36),'#ffd577',4,'#f08b38',2)
            oval(24,26,4,8,'#fff9bd');line([(11,12),(37,12)],'#f2b758',4);line([(12,39),(36,39)],'#e7a149',4)
            line([(24,40),(24,45)],'#c95735',4)
        save('icon_'+key)

if __name__=='__main__':
    counter();stall();icons()
