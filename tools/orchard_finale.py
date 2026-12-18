"""A dawn panorama for the story and endless ledgers, using the orchard art kit."""
from PIL import Image, ImageDraw, ImageOps
from math import sin,pi
import random
import orchard_market as m
from orchard_seasons import land as b

def paint():
    w,h=808,154
    m.canvas(w,h);m.surround(0,0,w-1,h-1,['#392518','#c6863a','#ffe798','#965323','#42271a'],10)
    b.canvas=Image.new('RGB',(w*2,h*2));b.d=ImageDraw.Draw(b.canvas,'RGBA');r=random.Random(809)
    for j in range(h):
        c=b.mix('6eb7c7','ffe3a9',min(1,j/77)) if j<104 else b.mix('bfce64','749340',(j-104)/50)
        b.line([(0,j),(w,j)],1,c,False)
    for i in range(22,0,-1):b.oval(465,55,29+i*3,29+i*3,b.alpha('ffdf6b',11))
    b.oval(465,55,28,28,'fffbd0')
    for k in range(3):
        y=67+17*k
        ridge=[(x,y+11*sin(.023*x+k*2)+4*sin(x/13+k)+r.uniform(-1,1)) for x in range(0,w+6,5)]
        b.poly(ridge+[(w,109),(0,109)],['91ae9c','658f77','99ac4a'][k])
    for x in range(0,w,15):b.blob(x,102,17,8,r.choice(['738e3b','588143','8fa845']),x)
    b.fence(4,120,804,-3)
    for x,y,s in [(14,132,.99),(88,116,.54),(726,123,.61),(797,135,1.06)]:b.tree(x,y,s,x,True)
    for i in range(130):
        x=r.randrange(808);y=r.randrange(118,154);b.tuft(x,y,.48)
        if i%4==0:b.flower(x,y,.63,r.choice(['ffcf49','ffeebd','ff8165']))
    mask=Image.new('L',b.canvas.size);ImageDraw.Draw(mask).rounded_rectangle((10,10,w*2-12,h*2-12),10,fill=255)
    m.im.paste(b.canvas,(0,0),mask)
    def actor(key,x,y,size,flip=False):
        pic=Image.open(m.YARD/(key+'.png')).convert('RGBA').resize((size*2,size*2),Image.Resampling.LANCZOS)
        m.im.alpha_composite(ImageOps.mirror(pic) if flip else pic,(x*2-size,y*2-size))
    actor('house_3',204,77,153);actor('hen_common',331,102,85);actor('chick_common',382,117,50,True)
    actor('chick_gold',428,116,49);actor('hen_rainbow',504,99,96,True);actor('chick_common',563,122,43,True)
    actor('hen_gold',635,96,88,True);actor('chick_common',689,119,49,True)
    for lo,hi in [(0,316),(497,808)]:
        cord=[(x,2+19*sin(pi*(x-lo)/(hi-lo))) for x in range(lo,hi,2)]
        m.line(cord,'#523421',1.5)
        for j,(x,y) in enumerate(cord[7::13]):
            m.poly([(x-9,y),(x+9,y),(x+2,y+18)],['#f6b734','#da5634','#418678','#f9dc98'][j%4],'#7c4c27',.7)
    for x in [9,w-10]:
        for y in [9,h-10]:m.pin(x,y,3.5)
    m.save('homecoming')
if __name__=='__main__':paint()
