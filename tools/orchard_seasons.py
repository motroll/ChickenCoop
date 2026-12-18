"""Orchard title illustration, seasonal plates, and field insignia. Run after orchard.py."""
import importlib.util, json, uuid, random
from math import sin, cos, tau
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
import orchard_market as m
spec=importlib.util.spec_from_file_location('land',Path(__file__).with_name('bake-weather.py'))
land=importlib.util.module_from_spec(spec);spec.loader.exec_module(land)
land.snow=False;land.rain=False;land.shadowc='33252c';land.S=2

def plate(img,key):
    p=land.OUT/(key+'.jpg');img.convert('RGB').save(p,quality=94,subsampling=0,optimize=True)
    meta=p.with_suffix('.jpg.meta')
    if not meta.exists():
        text=(land.OUT/'sunny.jpg.meta').read_text(encoding='utf-8-sig')
        meta.write_text(text.replace(json.loads(text)['uuid'],str(uuid.uuid4())).replace('sunny',key),'utf8')

def landscape():
    b=land;r=random.Random(927);b.canvas=Image.new('RGB',(2560,1440));b.d=ImageDraw.Draw(b.canvas,'RGBA')
    for j in range(720):
        c=b.mix('65bed1','fff0be',min(1,j/284)) if j<343 else b.mix('cfda73','588644',(j-343)/377)
        b.line([(0,j),(1280,j)],1,c,False)
    for i in range(25,0,-1):b.oval(529,141,42+i*6,42+i*6,b.alpha('ffea9c',9))
    b.oval(529,141,44,44,'fff8cc')
    for x,y,s in [(341,86,.85),(696,172,1),(109,131,1.3),(873,72,.6),(1169,97,1.2)]:
        for i in range(26):
            u=r.uniform(-1,1);a=s*(1-abs(u)*.78);b.blob(x+u*109*s,y-r.random()*30*a,40*a,22*a,b.alpha('fff9dc',100),i)
    for j,(v,h,c) in enumerate([(216,54,'9cbbb0'),(266,40,'649e84'),(306,34,'87b558'),(359,23,'caaa51')]):
        tops=[(x,v+h*sin(x*.008+j*2)+12*sin(x*.022+j)+r.uniform(-2,2)) for x in range(-5,1290,6)]
        b.poly(tops+[(1290,400),(-5,400)],c)
        if j in (1,2):
            for x,y in tops:
                h0=r.uniform(6,29);b.poly([(x-6,y+5),(x,y-h0),(x+6,y+5)],c)
    for i in range(52):
        x=i*26;y=360+sin(i*.85)*8;b.blob(x,y,29,16,r.choice(['83a143','6a8f46','658544']),i)
    for i in range(3100):
        x=r.randrange(1280);y=r.randrange(362,720);s=(y-300)/240
        b.oval(x,y,s*r.uniform(2,11),s*r.uniform(.8,2.5),b.alpha(r.choice(['fff4b2','307646','a3b840']),r.randrange(20,85)))
    b.mill(594,353);b.fence(35,415,640,-8);b.fence(644,407,1280,12)
    for x,y,s in [(128,406,1.53),(44,451,2.63),(748,430,1.63),(1247,432,2.45)]:b.tree(x,y,s,x,True)
    for j in range(16):
        x=14+j*44;b.bush(x,438+sin(j*.9)*13,r.uniform(20,34),j)
    for i in range(480):
        x=r.randint(0,1279);y=r.randint(424,730);s=(y-320)/240
        if i%5:b.tuft(x,y,s)
        else:b.flower(x,y,s,r.choice(['ff9e78','fff3cd','ffcb44']))
    for i in range(120):
        y=442+i*2.5;w=30+i*1.45;x=360+sin(i*.041)*46
        b.blob(x,y,w,10,'e4bc78',i,.1)
    for i in range(450):
        y=r.randrange(456,725);t=(y-442)/2.5;x=360+sin(t*.041)*46+r.uniform(-1,1)*(25+t*1.45)
        b.oval(x,y,r.uniform(1,6),r.uniform(.5,2),b.alpha(r.choice(['fff3aa','ac6b32']),95))
    for x,y,s in [(0,189,164),(145,58,128),(252,-26,98),(1190,16,162),(1040,-33,108),(1280,153,133)]:b.foliage(x,y,s,1,x)
    for x,y,s in [(15,658,100),(83,734,104),(177,754,80),(1158,724,147),(1280,637,115),(730,730,73)]:b.bush(x,y,s,x)
    for x in [70,102,145,192,659,679,723,769,1117,1160,1205]:
        y=r.randint(607,680);b.line([(x,y),(x+2,743)],5,'3c6934');b.leaf(x,y+40,-24,-16,9,'60912e');b.leaf(x,y+32,30,-20,11,'8eae37')
        for j in range(13):
            a=j*tau/13;b.leaf(x,y,cos(a)*21,sin(a)*21,5,'ffce40' if j%2 else 'f79b29')
        b.oval(x,y,10,10,'6d3922');b.oval(x-2,y-2,7,7,'9d5426')
    b.shadow(353,469,188,32)
    home=Image.open(m.YARD/'house_1.png').convert('RGBA').resize((942,942),Image.Resampling.LANCZOS)
    b.canvas.paste(home,(230,193),home)
    for x,y,w in [(335,618,116),(515,612,56),(587,568,48),(220,561,44)]:b.shadow(x,y,w,w*.21)
    for x in (779,1111):
        b.line([(x,0),(x,156)],11,'593621');b.line([(x-1,0),(x-1,156)],7,'cca058')
        for j in range(0,150,8):b.line([(x-3,j),(x+3,j+4)],2,'83522e')
    image=b.canvas.resize((1280,720),Image.Resampling.LANCZOS)
    arr=np.array(image,float);y,x=np.mgrid[:720,:1280];g=np.random.default_rng(78)
    light=1.05-.10*((x-545)/720)**2-.045*((y-341)/360)**2
    for k in (15,45,165):
        tile=Image.fromarray(g.integers(0,255,(k//2,k),dtype=np.uint8));light+=.07*(np.asarray(tile.resize((1280,720)))/255-.5)
    arr=arr*light[:,:,None]+g.normal(0,2.2,(720,1280,1))
    plate(Image.fromarray(np.uint8(np.clip(arr,0,255))),'welcome')

def timber():
    m.walnut(444,452);m.linen(14,14,429,437);m.paper(23,19,420,146)
    for x,k in [(43,1),(400,-1)]:
        m.wheat(x,90,k,1.35);m.wheat(x,102,k,1.02);m.pin(x+13*k,10,5)
        m.wheat(x,408,k,1.02)
    for y in (164,336):
        m.line([(56,y),(388,y)],'#967a44',1);m.poly([(212,y),(222,y-4),(232,y),(222,y+4)],'#e7bc69')
    m.save('welcome')
    for key,c in [('iron','#38597e'),('rush','#117767'),('heart','#9e3c46')]:
        m.canvas(48,52);m.poly([(4,4),(44,4),(43,35),(24,49),(5,35)],c,'#392034',3)
        m.line([(7,7),(41,7),(40,33),(24,45),(8,33),(7,7)],'#ffd987',2)
        if key=='iron':
            m.poly([(12,16),(24,12),(36,16),(33,30),(24,38),(15,30)],'#bbe0ec',m.INK,1.6)
            m.poly([(24,15),(33,18),(31,28),(24,34)],'#608ab2')
        if key=='rush':
            for y in (13,23):m.poly([(12,y+7),(24,y-1),(36,y+7),(36,y+13),(24,y+6),(12,y+13)],'#fff2be')
        if key=='heart':
            for x in [19,29]:m.oval(x,21,7,7,'#fff0c8')
            m.poly([(12,22),(36,22),(24,36)],'#fff0c8')
        m.save('elite_'+key)

def seasons():
    src=Image.open(land.OUT/'sunny.jpg').convert('RGB')
    rgb=np.array(src,dtype='float32'); r,g,b=rgb.transpose(2,0,1)
    y,x=np.indices(r.shape)
    canopy=(y<138)|((x<165)&(y<300))|((x>900)&(y<293))|((x<160)&(y>385))|((x>977)&(y>405))|(y>660)
    green=np.clip((g-r+6)/18,0,1)*np.clip((g-b-5)/20,0,1)
    # Feather the grove boundaries across the lawn and paths.
    mask=Image.fromarray(np.uint8(canopy)*255).filter(ImageFilter.GaussianBlur(36))
    foliage=green*(.45+.55*np.asarray(mask,dtype=float)/255)
    for spring in (True,False):
        rng=random.Random(1928)
        light=(r+g*2+b)/4
        if spring: paint=np.stack([r*1.12,g*1.10+7,b*1.04],axis=2)
        else:
            gold=.5+.24*np.sin(x/42+y/39)+.2*np.cos(x/18-y/42)
            paint=np.stack([light*1.64+8,light*(.61+.64*gold),light*.43],axis=2)
        a=foliage[:,:,None]
        img=Image.fromarray(np.clip(rgb*(1-a)+paint*a,0,255).astype('uint8')).resize((2560,1440))
        d=ImageDraw.Draw(img,'RGBA')
        for i in range(1300):
            u,v=rng.randrange(1280),rng.randrange(720)
            if green[v,u]<.68 or (not canopy[v,u] and (spring or i%7)):continue
            for j in range(rng.randint(1,4)):
                h,k=2*u+rng.randint(-19,19),2*v+rng.randint(-16,16);s=rng.uniform(1.5,4.8)
                if spring:
                    d.ellipse((h-2*s,k-s,h+s,k+2*s),fill='#8e3a5460')
                    for n in range(5):
                        cx,cy=h+s*cos(n*tau/5),k+s*sin(n*tau/5)
                        d.ellipse((cx-s*.8,cy-s*.8,cx+s*.8,cy+s*.8),fill=rng.choice(['#fff2daef','#ffb2b7ed','#ffe1e6ee']))
                    d.ellipse((h-1,k-1,h+2,k+2),fill='#ffc04a')
                else:
                    z=rng.choice([-1,1])*s
                    d.polygon([(h-s,k+z),(h-s*.6,k-z*.5),(h+s,k-z),(h+s*.4,k+z*.4)],fill=rng.choice(['#df421fe0','#ffc348df','#fe791cde']))
        plate(img.resize(src.size,Image.Resampling.LANCZOS),'spring' if spring else 'autumn')

if __name__=='__main__':
    landscape();timber();seasons()
