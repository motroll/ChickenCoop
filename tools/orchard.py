"""Orchard edition. Uses the same 100-unit drawing space as farm_characters."""
import farm_characters as f
from farm_characters import line as L, oval as E, shape as Q, save
from PIL import Image, ImageDraw, ImageColor, ImageFilter
import numpy as np
from math import cos,sin,pi
import random
from contextlib import contextmanager


def tone(c,a): return tuple(max(0,min(255,round(i*a))) for i in ImageColor.getrgb(c))
def start():
    f.im=Image.new('RGBA',(500,500));f.d=ImageDraw.Draw(f.im)
def path(p,c): Q(c,p[0],*p[1:],o=None)
def ellipse(x,y,w,h,c): E(x,y,w,h,c,None)
def soft(x,y,w,h,opacity):
    ellipse(x,y,w,h,(43,24,19,opacity));f.im=f.im.filter(ImageFilter.GaussianBlur(10));f.d=ImageDraw.Draw(f.im)

def shaded(grain=4):
    a=np.asarray(f.im).astype(float);y,x=np.mgrid[:500,:500];r=np.random.default_rng(7)
    a[:,:,:3]=a[:,:,:3]*(1.14-.00031*y-.00017*x)[:,:,None]+r.normal(0,grain,(500,500,1))
    return Image.fromarray(np.uint8(np.clip(a,0,255)))

def finish(key,size,folder='yard',grain=4):
    f.im=shaded(grain);save(key,size,folder)

@contextmanager
def joint(x,y,angle=0,dx=0,dy=0):
    """Pose a part and its matching equipment around a shared 100-unit pivot."""
    if not (angle or dx or dy):
        yield
        return
    canvas,pen=f.im,f.d
    start()
    try:
        yield
        part=f.im.rotate(angle,Image.Resampling.BICUBIC,center=(x*f.S,y*f.S),translate=(dx*f.S,dy*f.S))
        canvas.alpha_composite(part)
    finally:
        f.im,f.d=canvas,pen

def head(key,v):
    if key=='tesla':return joint(61,42,22*v,-3*max(v,0),-6*v)
    if key=='bull':return joint(68,44,7*v,-3*abs(v),-8*v if v<0 else -2*v)
    if key=='trap':return joint(50,49,0,3*v,-6*v if v<0 else -2*v)
    raise ValueError(key)

plumage={
 'common':('#fff9e7','#c4a581','#483c36','#78624b'), 'gold':('#f1ad38','#b5601e','#472d25','#8c4824'),
 'diamond':('#b4e0e6','#6093a7','#243c51','#3e687e'), 'rainbow':('#e48a69','#a84a44','#153e49','#3c7274'),
 'ink':('#434658','#242237','#142136','#496679'), 'reed':('#d89b61','#98512f','#361d26','#56332d'),
 'pearl':('#f1eee7','#9aa6ae','#45546a','#7c8398')}

def bird(kind,baby,low,decorate=None):
    start();soft(49,88,33,4,120);rng=random.Random(23)
    light,mid,dark,tip=plumage[kind]
    if baby and kind=='common':light,mid='#ffe37d','#d38f30'
    for x,y in [(55,85),(39,88)]:
        for color,w in [('#603920',3.9),('#ffae38',2.1)]:
            L([(x+3,69),(x-1,y-6),(x+1,y),(x+10,y-.6)],color,w);L([(x+2,y-1),(x-4,y+1)],color,w*.7)
    if baby:
        path([(30,52),(16,49),(24,64),(35,63)],mid)
        ellipse(45,58,26,19,mid);ellipse(44,54,25,19,light)
        x,y=(73,62) if low else (61,36)
        ellipse(x,y,19,18,mid);ellipse(x-1,y-2,18.5,17,light)
        path([(21,53),(31,39,49,42,48,56),(44,65,29,65,21,53)],tone(mid,1.13))
        path([(23,50),(39,42,48,47,47,51),(42,56,31,57,23,50)],tone(light,1.1))
        x+=7;y-=2
    else:
        for i in range(6):
            x,y=6+abs(i-3)*3,14+i*7
            Q(tone(dark,1.55-i*.1),(38,57),(x,y+17,x,y),(x+16,y-3,37,43,42,48),o=dark,w=1.3)
            L([(x+4,y+4),(26,45+i*2)],tip,.9)
        Q(mid,(16,44),(37,43,54,37,60,21) if not low else (51,23,76,48,82,62),(86,65,65,79,45,77),(24,77,17,62,16,44),o=dark,w=1.8)
        path([(18,44),(37,43,54,36,60,19) if not low else (51,20,69,48,83,62),(77,67,62,77,38,69),(24,65,18,58,18,44)],light)
        if not low:path([(47,41),(57,31,55,13,69,16),(80,19,71,33,76,48),(80,58,70,69,58,69)],light)
        for i in range(7):
            x,y=15+i*3,43+i*3.7
            Q(tone(mid,1.08),(x,y),(x+6,y-7,46,39,55,51),(45,61,x+3,y+3,x,y),o=tip,w=.78)
        path([(20,44),(41,32,55,38,58,50),(55,64,30,55,20,44)],tone(light,.94))
        for j in range(3):
            for i in range(5-j):
                u,v=27+i*5.6+j*3,44+j*4+1.5*sin(i*1.7)
                Q(None,(u,v),(u+3,v+5,u+6,v+1),o=tip if kind in ['reed','pearl'] else mid,w=1.6 if kind=='reed' else .9)
        for i in range(48):
            a,b=rng.uniform(54,71),rng.uniform(30 if not low else 47,57)
            L([(a,b),(a-2,b+rng.uniform(2,7))],tone(mid,rng.uniform(.94,1.26)),.72)
        x,y=(80,65) if low else (69,23)
        ellipse(x-2,y,11,10,light)
        path([(x-9,y-5),(x-17,y-9,x-14,y-15),(x-9,y-12),(x-8,y-19),(x-3,y-14),(x+1,y-20),(x+3,y-13),(x+9,y-16),(x+12,y-8,x+7,y-5)],'#b51f1b')
        ellipse(x+4,y+9,4.5,7,'#a51c17');ellipse(x+3,y+8,3.3,5,'#ec3922');ellipse(x+4,y,7,6.8,'#e44426');ellipse(x-7,y-9,5.2,2,'#f85733')
    beak=[(x+6,y+2),(x+14,y+15),(x+2,y+7)] if low else [(x+6,y),(x+18,y+5),(x+7,y+7)]
    Q('#f6a128',*beak,o='#814823',w=1.2)
    E(x+2,y-1,4.4 if baby else 3.6,4.4 if baby else 3.6,'#170f14','#f6c473',1);ellipse(x+1,y-2,1,1,'white')
    if decorate:
        decorate(kind,baby,low)
        finish(('rare_chick_' if baby else 'rare_')+kind+('_low' if low else ''),128 if baby else 160)
    else:
        finish(('chick_' if baby else 'hen_')+kind+('_low' if low else ''),(176 if baby else 320) if kind=='common' else (96 if baby else 144))

def box(x,y,w,h,c):path([(x,y),(x+w,y),(x+w,y+h),(x,y+h)],c)
def thatch(rng):
    # Three overlapping courses with irregular straw ends, tied along the ridge.
    for i in (2,1,0):
        x,y=23-i*5,22+i*7
        Q('#865125',(x,y),(100-x,y),(106-x,y+11),(x-6,y+11),o='#542d19',w=1)
        for j in range(122):
            u=x+(100-2*x)*j/121;v=y+rng.uniform(-.5,.7)
            tail=u+5*(j/60-1);h=rng.uniform(8,11.8)
            L([(u,v),(tail,v+h)],rng.choice(['#ac682a','#d58f37','#e4a438','#f3bd57']),1.2)
            L([(u,v),(tail,v+h*.68)],rng.choice(['#ffcf74','#ebad48','#ba792a']),.45)
    L([(22,22),(78,22)],'#814421',3);L([(22,21),(78,21)],'#ffc36b',1)
    for x in range(25,78,8):L([(x,20),(x-.5,24)],'#884726',1)

def house(tier):
    start();soft(52,70,43,8,143);rng=random.Random(12)
    wood='#ab6433';roof=['#a33f24','#a8482b','#34586a','#235d55'][tier]
    def timbers(x,y,w,h):
        box(x-1,y,w+2,h+1,'#47291e')
        for i in range(0,h,4):
            box(x,y+i,w,3.45,tone(wood,rng.uniform(.87,1.2)));box(x,y+i,w,.6,'#e5a354')
            for _ in range(w//2):
                a=x+rng.random()*(w-5);b=y+i+rng.uniform(.7,3)
                L([(a,b),(a+rng.uniform(.6,5),b-.25)],rng.choice(['#985224','#c08547']),.32)
        for u in (x,x+w-3):
            box(u,y,3,h,'#693318');box(u,y,.72,h,'#edb768')
            for v in (y+3,y+h-3):ellipse(u+1.7,v,.5,.5,'#3f291f')
    def tiles(x,y,w,n):
        for i in reversed(range(n)):
            a=x-i*2;b=y+i*4;span=w+4*i;dx=span/round(span/5)
            for j in range(round(span/dx)):
                u=a+j*dx
                Q(tone(roof,rng.uniform(.91,1.23)),(u,b),(u+dx,b),(u+dx+1,b+5),(u+dx*.5,b+7,u-1,b+5),o='#4c281d',w=.58)
                L([(u+.8,b+1),(u+.3,b+4.4)],tone(roof,1.58),.8)
        L([(x-1,y),(x+w+1,y)],'#58291d',3);L([(x-1,y-.6),(x+w+1,y-.6)],'#e39c55',.95)
    if tier>=2:
        for x in [6,74]:timbers(x,50,20,20);tiles(x+2,42,16,3)
    timbers(19,42,62,28);box(17,67,66,4,'#63321d');box(17,67,66,.85,'#df9951')
    box(19,42,62,6,'#60331e')
    if tier:tiles(24,26,52,5)
    else:thatch(rng)
    for x in [25,63]:
        box(x-1,49,14,14,'#60341f');box(x,49,12,12,'#f2bd72');box(x+1,50,10,10,'#324444')
        for j in range(2):
            for k in range(2):box(x+1.5+j*5,50.6+k*5,4,3.9,'#77958e' if not k else '#4c625e')
        box(x-2,61,16,1.6,'#f6c683')
    box(39,46,22,24,'#58311d');box(40,47,20,22,'#e9ad64');box(42,48,16,20,'#281d1a')
    for i in range(4):box(42,63+i,16,1,tone('#744228',.55+i*.21))
    for i in range(5):
        w=8+i*1.2;y=67+i*2.5;box(50-w,y,w*2,3,'#693b24');box(50-w,y,w*2,1.9,'#d29350');box(50-w,y,w*2,.6,'#ffcd7e')
    for x in (17,83):
        L([(x,43),(x,49)],'#4f301e',1.6);E(x,51,3.3,4.6,'#b43117','#74231b',1);box(x-2.5,46,5,1.6,'#4a271e');box(x-2,55,4,1.3,'#f1b943');box(x-.8,56,1.6,3,'#bb3918')
        for j in range(62):
            a=x+rng.uniform(-8,8);b=70-rng.random()*8
            ellipse(a,b,1.8,1.5,rng.choice(['#41532a','#718136','#99a23e','#4f6f2e']))
            if tier and j%4==0: ellipse(a,b-1,1.4,1.3,rng.choice(['#f67351','#fff4c0','#f3b735']))
    if tier==3:
        for x in [20,80]:
            L([(x,36),(x,19)],'#683928',1.5);path([(x,19),(x+10,22),(x,26)],'#bb3618');ellipse(x,18,1.6,1.6,'#febf47')
        L([(16,45),(84,45)],'#ecae4a',1.5)
    finish('house_'+str(tier),384,grain=8)

def lights():
    start();y,x=np.mgrid[:500,:500];x=x/5;y=y/5
    a=np.zeros((500,500,4));a[:,:,:3]=[255,174,60]
    for u in (17,83,31,69):
        v=51 if u in (17,83) else 55
        a[:,:,3]+=123*np.exp(-((x-u)**2+(y-v)**2)/82)
    a[:,:,3]+=92*np.exp(-((x-50)**2/650+(y-73)**2/80))
    f.im=Image.fromarray(np.uint8(np.clip(a,0,255)));f.d=ImageDraw.Draw(f.im)
    for u in (17,83):
        ellipse(u,51,3.1,4,'#ff851c');ellipse(u,51,2.1,3.5,'#ffdf6c');ellipse(u,51,.85,3,'#fffad8')
    for u in (25,63):
        for j in range(2):
            for k in range(2):box(u+1.5+j*5,50.6+k*5,4,3.9,'#ffffb4' if k else '#ffbd4e')
    save('lamplit',320)
    # Transparent holes allow local light to fall on the actual chapter and weather plate.
    y,x=np.mgrid[:720,:1280];a=np.zeros((720,1280,4));a[:,:,:3]=[9,20,59]
    a[:,:,3]=np.minimum(209,168+((x-540)/78)**2+((y-360)/43)**2)
    for u,v,w,h,d in [(540,357,180,112,138),(381,341,90,81,52),(710,352,90,81,52)]:
        a[:,:,3]-=d*np.exp(-((x-u)**2/w**2+(y-v)**2/h**2))
    f.im=Image.fromarray(np.uint8(np.clip(a,0,255))).resize((640,360));save('moonshade',384)

if __name__=='__main__':
    for k in plumage:
        for baby in (False,True):
            for low in (False,True):bird(k,baby,low)
    for t in range(4):house(t)
    lights()

def sentries(v=0,emit=finish):
    rng=random.Random(461)
    # Tawny owl: folded wings, feather tufts, buff facial discs and barred breast.
    start();soft(51,86,38,5,140)
    L([(9,86),(58,84),(90,79)],'#4c2c20',8);L([(9,84),(58,82),(90,77)],'#976537',3)
    for x in (37,59):
        for i in (0,4,8): L([(x+i,80),(x+i+1,86)],'#dc8a2d',3)
    E(49,54,24,29,'#dca961','#3f271e',2)
    ellipse(51,62,19,17,'#eed6a2')
    for j in range(4):
        for i in range(4):
            a=37+i*8+j%2*3;b=52+j*6
            L([(a,b),(a+2,b+3),(a+4,b)],'#805435',1.8)
    for k in [-1,1]:
        # Fold to the breast, then fan the primaries upward on release.
        spread=max(v,0)
        a=50+k*(20+min(v,0)*4)
        if spread:
            for j in range(4):
                u=a+k*(4+(23-j*2)*spread);b=79-j*3-(57-j*15)*spread
                Q('#976036',(a-k*6,44),(u-k*6,b+8,u,b),(u+k*4,b+9,a,76,a-k*5,68),o='#38251d',w=1.8)
                L([(a-k*2,56),(u-k*2,b+4)],'#efc988',1.6)
        with joint(a,42,k*spread*24,0,-spread*5):
            Q('#6d4127',(a,37),(a+k*12,45,a+k*12,71,a+k*3,84),(a-k*9,71,a-k*7,55,a,37),o='#38251d',w=1.8)
            for j in range(6): L([(a-2*k,47+j*4),(a+k*6,51+j*4)],'#bd894b',1.8)
    Q('#80532c',(23,28),(17,7),(34,16),(50,8,66,17),(83,6),(78,27),(88,59,12,59,23,28),o='#3b241c',w=2.2)
    for k in [-1,1]:
        a=50+k*13
        E(a,33,13,14,'#f5deaf','#563923',2)
        for j in range(11):
            t=j*pi/5;L([(a+10*cos(t),33+10*sin(t)),(a+12*cos(t),33+12*sin(t))],'#b38857',.9)
        E(a+2,32,7,8,'#f39c23','#40271a',2);ellipse(a+2,32,4,5,'#1e1520');ellipse(a+3,30,1.4,1.4,'white')
        L([(50,28),(a,21),(a+k*11,16)],'#4e3023',4);L([(50,26),(a,19),(a+k*11,15)],'#efc988',2)
    Q('#efa336',(46,38),(50,35),(55,38),(50,47),o='#57331e',w=1.5)
    emit('slingshot',160,'guards')
    # A corn cob with split husk, silk and a tied cloth band.
    start();soft(50,86,34,5,127)
    for i in range(12):
        x=rng.randrange(40,61);Q(None,(x,27),(x+rng.uniform(-14,14),9,x+rng.uniform(-16,21),7),o=rng.choice(['#99521b','#e7a437','#ffc551']),w=1.6)
    E(51,51,22,36,'#8d4f17','#432d1c',2)
    for j in range(9):
        for i in range(5):
            y=22+6.7*j;w=4.15-(j-4)**2*.074;x=51+(i-2)*w*2
            E(x,y,w,4,tone('#ffb31c',1.04-abs(i-1)*.083+rng.random()*.14),'#a86015',.82)
            ellipse(x-1,y-1,w*.58,1.7,'#ffe375')
    with joint(30,40,31*v):
        Q('#ae2b1d',(31,38),(13,32),(5,38),(25,42),(11,54),(23,51),(31,43),o='#732518',w=1.6)
    Q('#b52a18',(28,35),(45,40,70,34),(74,41),(46,49,29,43),o='#5b321d',w=1.3)
    L([(31,37),(45,39),(68,36)],'#ff7a47',1.5)
    for k in (-1,1):
        for j in (1,0):
            x=50+k*(38-10*j+9*v);y=45+j*18+15*v
            Q('#789236' if j else '#397043',(49,88),(x,y+25,x,y),(x-k*18,y+8,53,63,51,85),o='#314d26',w=2)
            Q(None,(49,86),(x-k*9,72,x-k*3,y+8),o='#a7bb54',w=2.8)
    emit('popcorn',160,'guards')
    # Pond frog: long folded limbs, mottled olive back and amber slit pupils.
    start();soft(51,86,39,5,142)
    E(51,81,43,10,'#466f39','#223822',2)
    for i in range(10):L([(54,80),(54+33*cos(i*.63),80+7*sin(i*.63))],'#729144',1.1)
    for x in [27,71]:
        E(x,63,19,17,'#717e31','#354429',2)
        ellipse(x-2,59,14,10,'#8f9e3f')
    E(49,58,27,21,'#647d35','#394124',1.7);ellipse(54,60,21,15,'#ecd89a')
    for x in [34,71]:
        L([(x,55),(x-5,67),(x+5,79)],'#31472c',9);L([(x,55),(x-5,67),(x+5,79)],'#94a943',5)
        for i in [-1,0,1]:L([(x+5,77),(x+6+i*6,83-i)],'#c0b74f',2.6)
    with head('trap',v):
        Q('#a6ae46',(20,37),(32,19,67,20,78,38),(98,55,36,66,21,50),(16,45,20,37),o='#344429',w=2)
        for i in range(32):ellipse(rng.randrange(25,74),rng.randrange(34,47),rng.uniform(1,2.8),1.4,'#6b7a2e')
        for x in (34,70):
            E(x,33,10.7,11.5,'#849933','#243821',2);E(x+2,34,7.6,7.1,'#d69c38','#342e19',1.6);ellipse(x+2,34,6.4,2.85,'#1e1913');ellipse(x,32,1.6,1.6,'white')
        if v>0:
            Q('#672b2a',(26,47),(44,54,73,49,81,47),(68,52+16*v,40,53+12*v,26,47),o='#533c20',w=1.6)
            ellipse(56,51+5*v,10,2.6*v,'#ff9580')
        else:Q(None,(26,47),(44,56,73,51,81,47),o='#533c20',w=1.6)
        for x in (56,64):ellipse(x,44,1.1,1.35,'#28311f')
    emit('trap',160,'guards')

if __name__=='__main__':sentries()

def prowler(kind,step):
    start();soft(50,83,37,5,125)
    wolf=kind=='wolf';lion=kind=='lion';small=kind.startswith('weasel');boss=kind.endswith('boss')
    fur,shade,pale={ 'wolf':('#8996a1','#374050','#e5dcc5'), 'tiger':('#e79138','#6d351a','#ffe4ae'),
        'lion':('#d69a44','#73361e','#ffe1ac'),'weasel':('#c47c38','#71412a','#f8d38b'),
        'weasel_boss':('#c24c2a','#62202b','#ffe2aa')}[kind]
    h=9 if small else 0;top=42+h+(3 if step==0 else 0)
    if small or wolf:
        b=(48 if small else 72)+step*8
        Q(shade,(33,top+3),(13,top-2,16,b,2,b),(9,b+17,19,top+20,33,top+14),o='#302422',w=1.5)
        Q(None,(29,top+6),(15,top+4,14,b+7,6,b+4),o=fur,w=3)
    else:
        b=40+step*9
        Q(None,(27,49),(5,47,18,b,7,b),o=shade,w=5);ellipse(7,b,4,5,shade)
    def leg(x,sign,front,far):
        y=78 if far else 82
        dx=(13 if small else 14)*sign*step; c=shade if far else fur
        shift=0 if front else -8
        pts=[(x,55+h),(x+shift+dx*.42,68+h*.4),(x+dx,y-2),(x+dx+5,y)]
        L(pts,'#392622',8 if not small else 6);L(pts,c,5 if not small else 3.6)
    leg(35,1,False,True);leg(58,-1,True,True)
    Q(fur,(20,top+9),(24,top-12,46,top+3,58,top-4),(71,top-9,72,top+10,64,65+h*.4),(54,70+h*.5,42,58+h,29,68+h*.2),(21,67,17,61,20,top+9),o='#352525',w=2)
    Q(None,(25,top+3),(36,top-4,48,top+6,63,top-2),o=shade,w=4)
    Q(None,(34,60+h),(47,57+h,57,70+h*.2,63,60+h*.5),o=pale,w=4)
    leg(28,-1,False,False);leg(64,1,True,False)
    ellipse(29,54+h*.6,8,10,fur);ellipse(63,51+h,8,10,fur)
    if lion:
        for j in range(26):
            a=j*2*pi/26
            path([(66,39),(65+cos(a)*23,40+28*sin(a)),(66+cos(a+.34)*20,40+26*sin(a+.34))],tone(shade,1+.22*sin(j*4)))
    y=48 if small else 35
    if wolf:
        path([(47,47),(59,30),(67,29),(73,56),(64,67),(63,59),(57,63),(55,48)],shade)
        for x in (64,78):Q(fur,(x-4,y+1),(x-7,y-16),(x+7,y-2),o=shade,w=2)
    else:
        for x in (64,79):E(x,y-4,5.4,6,shade,'#492520',1.5);ellipse(x+1,y-3,3,3,'#dc9372')
    Q(fur,(57,y+7),(58,y-8,76,y-11,84,y+2),(96,y+8),(91,y+15),(78,y+20,60,y+21,57,y+7),o='#392622',w=1.9)
    path([(59,y+10),(68,y+15,75,y+10,82,y+8),(95,y+8),(90,y+15),(73,y+23,64,y+17,59,y+10)],pale)
    if wolf:path([(57,41),(67,28),(80,32),(73,37),(66,45)],shade)
    if kind=='tiger':
        for j in range(5):
            x=26+7*j;path([(x,top),(x+6,top),(x+3,top+6),(x+4,top+12+j%2*5)],'#302423')
        for j in range(3):path([(60,y+j*5),(73,y+j*5+2),(61,y+j*5+4)],'#38201b')
    E(78,y+5,3.1,2.8,'#ffc349','#402119',1);ellipse(79,y+5,1.4,2,'#24171c');ellipse(93,y+9,3.6,2.6,'#281a1d');L([(81,y+14),(91,y+13)],'#664331',1.2)
    if not wolf and not small:
        # Broad feline muzzle, cheek tufts and short nose instead of the canid profile.
        f.d.rectangle((86*f.S,(y+2)*f.S,99*f.S,(y+20)*f.S),fill=(0,0,0,0))
        Q(fur,(56,y+3),(56,y-12,83,y-13,86,y+1),(92,y+17,80,y+26,64,y+19),(54,y+12),(59,y+12),(52,y+6),o=shade,w=1.7)
        for j in range(3):
            path([(57,y+j*5),(69,y+j*5+1),(60,y+j*5+3)],'#322521' if not lion else '#a66835')
        if not lion:
            for x in (69,76,82):path([(x-3,y-7),(x+2,y-7),(x+1,y)],'#302221')
        ellipse(78,y+16,8,6,pale);ellipse(84,y+12,7,5,pale);ellipse(76,y+12,7,5,pale)
        Q('#36231b',(78,y+9),(87,y+9),(83,y+13),o=None)
        for k in range(3):L([(75,y+12+k*1.5),(62,y+13+k*2.7)],'#704526',.7)
        E(73,y+4,3.4,2.7,'#5b371f','#ffe4a1',1.1);ellipse(74,y+4,1.2,2,'#281514')
        L([(66,y),(76,y+2)],'#37251b',1.9)
    if boss:
        # Russet winter coat and the pale, broken throat of the orchard raider.
        for i in range(12):
            x=23+i*2.6;yt=top+6+sin(i*2.3)*2
            path([(x,yt),(x+6,yt-4),(x+3,yt+2)],['#a53a20','#df6b32','#f08342'][i%3])
        Q('#722432',(56,45),(64,42,73,47,84,50),(78,57),(67,56),(59,60),o=None)
        Q(None,(63,49),(72,43,81,50),o='#f9a35b',w=2)
        E(78,53,3.5,3,'#ffc349','#371b24',1);ellipse(79,53,1.7,2,'#251820');ellipse(78,52,.7,.7,'white')
        for j in range(3):L([(87,58+j),(74,57+j*3)],'#934e35',.6)
        Q('#ffe0a2',(57,56),(63,66),(73,66),(66,71),(59,68),(59,72),(52,65),o='#874028',w=1.1)
        # Layered riding mantle breaks the long flat back in all three gait frames.
        for i in range(3):
            x=30+8*i;y=top-3-i
            Q('#214c49',(x,y),(x+11,y-2),(x+15,y+11),(x+6,y+15),(x-1,y+10),o='#38252b',w=1.6)
            L([(x+1,y+9),(x+6,y+12),(x+12,y+9)],'#f4b655',1.8)
            ellipse(x+5,y+4,1.6,1.5,'#ffe4a5')
        crown(69,42)
    finish(kind+('_stride' if step==0 else '_up' if step>0 else ''),180)

def crown(x,y):
    Q('#d78a2e',(x-13,y),(x-15,y-15),(x-6,y-9),(x,y-20),(x+6,y-9),(x+15,y-15),(x+12,y),o='#572626',w=1.9)
    for k in (-1,1):
        path([(x+k*11,y-4),(x+k*14,y-13),(x+k*5,y-7)],'#ffdb67')
        ellipse(x+9*k,y-5,1.5,1.5,'#8a3925')
    L([(x-11,y-2),(x+11,y-2)],'#ffdf73',2)
    Q('#bc2535',(x,y-14),(x+4,y-8),(x,y-3),(x-4,y-8),o='#66272b',w=1)
    ellipse(x-1,y-9,1,1,'#ffedb9')

def hawk(boss,step):
    start();dark='#452329' if boss else '#342627';wing='#974134' if boss else '#81553e'
    def fan(x,y,far):
        if boss:
            # Fan primaries around the wrist. The tips trail the inner wing on downstroke.
            for i in range(7):
                tx=x-36+i*(4.6 if step else 2.3)
                ty=y-(33 if step<0 else 40)*step+i*(1.3 if step else -3)+(0 if step else (-6 if far else 10))
                c=tone('#453043' if far else '#653548',.84+.06*i)
                Q(c,(x+9,y),(tx-3,ty+5,tx,ty),(tx+7,ty+1,x+17,y-9,x+9,y),o='#321e2f',w=1.2)
                L([(tx+3,ty+(3 if step>=0 else -2)),(x+3,y)],'#b37054',.9)
            for j in range(2):
                for i in range(5):
                    tx=x-23+i*5+j*7;ty=y-(20-j*10)*step+i*(.6 if step else -2)+(3 if not step else 0)
                    Q(tone(wing,.9+i*.06+j*.1),(x+11,y-3),(tx+1,ty+7,tx,ty),(tx+4,ty-4,x+14,y-10,x+11,y-3),o=dark,w=1.1)
                    L([(tx+1,ty),(tx+4,ty+step*2)],'#eab468',1.4)
            return
        for i in range(8):
            tx=x-31+i*3+(i*2 if step<0 else 0);ty=y-(30 if step<0 else 38)*step+i*(1.4 if step else -3)
            if not step: tx=x-33+i*1.7;ty=y+(8 if not far else -13)-i*2.1
            Q(tone(wing,.67+.06*i),(x+9,y+3),(tx-6,ty+6,tx,ty),(tx+10,ty+2,x+14,y-9,x+9,y+3),o=dark,w=1.4)
        Q(wing,(x+7,y+6),(x-18,y-6*step),(x-13,y-19*step-5),(x+13,y-8),o=dark,w=1.6)
        for i in range(4):L([(x-11+i*4,y-10*step),(x-7+i*4,y-5*step)],'#c49869',1.4)
    fan(60,47,True)
    for j in range(4):Q('#e0c9a6',(40,50),(6,49+j*5),(10,56+j*5),(43,57),o=dark,w=1.1)
    E(49,53,28,12,wing,dark,2)
    for x in (47,58):L([(x,63),(x+3,71),(x+9,70)],'#e9a639',3)
    Q('#f6e9c8',(55,40),(69,27,84,33,87,45),(85,53),(66,59),(68,55),(59,57),(61,51),(52,53),o=dark,w=1.6)
    Q('#eda427',(83,45),(97,42,99,55,93,56),(91,51),(82,51),o=dark,w=1.3)
    E(78,43,3.2,3.1,'#211718','#c7812a',1.2);L([(70,38),(81,41)],'#64442c',1.7)
    fan(40,51,False)
    if boss:
        for i in range(3):
            x=59+i*5
            path([(x,42),(x+9,42),(x-5,54-i*2)],['#dba667','#dbbf8c','#b89468'][i])
        L([(69,38),(78,40),(82,40)],'#482635',2.4);ellipse(77,42,1,1,'white')
        L([(85,46),(91,46),(95,49)],'#ffdc65',1.4)
        Q('#23465b',(53,55),(61,59),(74,56),(63,65),(54,64),o=dark,w=1.2)
        L([(56,61),(62,63),(71,58)],'#edb34e',1.5)
        crown(71,34)
    finish(('eagle_boss' if boss else 'eagle')+('_glide' if step==0 else '_up' if step>0 else ''),192)

if __name__=='__main__':
    for step in (-1,0,1):
        for kind in ('weasel','weasel_boss','wolf','tiger','lion'):
            if step or kind.startswith('weasel'):prowler(kind,step)
        for boss in (False,True):hawk(boss,step)
