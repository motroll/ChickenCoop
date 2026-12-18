"""Original 256px farm guardian sprites. Run with Pillow."""
from pathlib import Path
from math import sin,cos,tau
from PIL import Image,ImageDraw
out=Path(__file__).resolve().parents[1]/'assets/resources/guards'
out.mkdir(parents=True,exist_ok=True)
S=6
ink='#402c3c'; milk='#fffae3'; cocoa='#763e32'
def init():
    global im,d
    im=Image.new('RGBA',(128*S,128*S));d=ImageDraw.Draw(im)
    e(64,110,52,11,(39,23,48,65))
    rect(20,89,108,116,12,'#844335',ink,3)
    rect(24,93,104,110,8,'#c97538')
    for i in [35,56,76,94]: l([(i,102),(i,112)],'#94462b',2)
    e(64,94,46,13,'#ffc95d',ink,3);e(64,94,38,9,'#ab5a33');e(64,92,36,8,'#e89c48')
    for x in [31,96]:e(x,106,2,2,'#ffe685')

def e(x,y,w,h,c,o=None,z=2): d.ellipse([(round((x-w)*S),round((y-h)*S)),(round((x+w)*S),round((y+h)*S))],fill=c,outline=o,width=round(z*S))
def rect(x,y,a,b,r,c,o=None,z=2):d.rounded_rectangle((x*S,y*S,a*S,b*S),r*S,fill=c,outline=o,width=round(z*S))
def l(p,c,w=2):
    d.line([(x*S,y*S) for x,y in p],fill=c,width=round(w*S),joint='curve')
    for x,y in [p[0],p[-1]]: e(x,y,w/2,w/2,c)
def p(q,c,o=None,z=2):
    d.polygon([(x*S,y*S) for x,y in q],fill=c)
    if o:l(q+[q[0]],o,z)
def flip(q,k):return [(64+k*(x-64),y) for x,y in q]
def eye(x,y,r=1):
    e(x,y,5.5*r,7.3*r,ink);e(x-1.5*r,y-2.7*r,2.2*r,2.5*r,'white');e(x+2*r,y+3*r,1.2*r,1.2*r,'#ffd788')
def smile(y):
    l([(58,y),(61,y+3),(64,y+3.7),(67,y+3),(70,y)],ink,2.7)
def cheeks(x,y):
    for u in [64-x,64+x]:e(u,y,6.5,3.6,'#ff9184');l([(u-2,y-1),(u-3,y+1)],'#ffcfaa',1.3)
def spark(x,y,s,c='#fffdb1'):
    p([(x,y-s),(x+s*.3,y-s*.25),(x+s*.85,y),(x+s*.3,y+s*.23),(x,y+s),(x-s*.27,y+s*.24),(x-s*.85,y),(x-s*.27,y-s*.25)],c,ink,1.5)
def save(key):im.resize((256,256),Image.Resampling.LANCZOS).save(out/(key+'.png'),optimize=True)

def frog():
    init()
    for k in [-1,1]:
        q=flip([(19,84),(9,76),(7,63),(14,55),(22,56),(26,62),(22,68),(18,66)],k)
        l(q,ink,10);l(q,'#56b554',5)
        p(flip([(16,76),(5,72),(3,83),(11,89),(24,89)],k),'#9fde45',ink,2.5)
    e(64,74,37,25,'#43b268',ink,3);e(64,79,26,18,'#fff4a0')
    for x in [39,89]:e(x,38,20,22,'#95df47',ink,3)
    e(64,57,43,26,'#51bd55',ink,3);e(64,52,40,22,'#9ede43')
    for x in [39,89]:
        e(x,39,15,16,milk,ink,2.5);eye(x,40,1.3)
    e(64,65,26,11,'#e1f779');cheeks(29,61);smile(61)
    for x in [58,70]:e(x,53,1.6,2,'#469343')
    for x in [38,90]:
        e(x,86,13,10,'#7bd948',ink,2.5)
        for dx in [-7,0,7]:e(x+dx,92,4,4,'#b7ed57',ink,1.5)
    p([(64,33),(46,24),(43,13),(58,15),(65,23),(73,11),(88,9),(84,21)],'#58bc56',ink,2.7)
    l([(64,31),(77,19)],'#efff7d',2);save('trap')

def corn():
    init()
    p([(60,22),(49,12),(57,6),(66,16),(74,7),(79,14),(70,25)],'#ffbc30',ink,2.4)
    rect(32,16,96,98,30,'#eb892c',ink,3);rect(36,19,91,90,26,'#ffca32')
    for i in range(3):
        for j in range(4):
            if i==0 and j in (0,3):continue
            x=43+j*14;y=26+11*i
            rect(x-6,y-5,x+6,y+5,4,'#f9a22e');rect(x-6,y-6,x+6,y+3,4,'#ffe951')
            e(x-2,y-4,2.6,1,'#fffee1')
    eye(49,61);eye(79,61);cheeks(21,71);smile(68)
    for k in [-1,1]:
        p(flip([(48,92),(26,87),(16,75),(12,46),(21,54),(32,57),(43,69)],k),'#46b868',ink,3)
        p(flip([(66,98),(40,97),(23,89),(12,74),(31,76),(51,81)],k),'#9ee142',ink,3)
        l(flip([(25,81),(40,85),(51,91)],k),'#e2fa72',2.5)
    e(64,93,10,8,'#e85836',ink,2);e(62,90,4,2,'#ffad58')
    spark(102,32,8);spark(20,26,5);save('popcorn')

def owl():
    init()
    for k in (-1,1):
        p(flip([(43,66),(28,51),(9,35),(8,54),(15,61),(9,62),(17,76),(37,84)],k),'#449dd5',ink,3)
        l(flip([(13,49),(26,59)],k),'#aef6ff',4)
        e(64+k*14,93,9,6,'#ffb43f',ink,2)
    e(64,66,32,28,'#348dcb',ink,3);e(64,73,21,19,milk)
    for x in (54,64,74):l([(x-3,80),(x,83),(x+3,80)],'#61bcd2',2.6)
    for k in (-1,1):p(flip([(27,15),(57,29),(32,51)],k),'#47bceb',ink,3)
    e(64,48,39,30,'#49b6e1',ink,3)
    for k in (-1,1):
        x=64+k*17
        e(x,48,18.5,20,'#14568d',ink,2);e(x,49,15.7,16.9,milk)
        eye(x,49,1.48);e(x+k*6,59,4,2,'#ffb785')
        p(flip([(30,23),(49,25),(62,36),(54,37),(39,32)],k),'#d4f8ff',ink,2)
    p([(56,60),(64,55),(72,60),(64,69)],'#ffa738',ink,2.4)
    spark(64,19,10,'#ffe856');save('slingshot')

def sheep():
    init()
    for stroke in [True,False]:
        for i in range(11):
            a=i*tau/11;x=64+cos(a)*31;y=57+sin(a)*27
            e(x,y,16 if stroke else 13,16 if stroke else 13,ink if stroke else '#dbceff')
        e(64,57,36,31,'#dbceff')
    for k in (-1,1):
        x=64+k*36
        e(x,51,17,18,'#e48739',ink,3);e(x,49,13,13,'#ffcb43');e(x,51,8,9,'#ad5734');e(x-k*2,53,5,5,'#ffbc36')
        l([(x-8,43),(x-4,40),(x,39)],'#fff49a',3)
    e(64,63,27,24,'#75469f',ink,3);e(64,59,24,20,'#9f70db');cheeks(17,70)
    for x in [52,76]:eye(x,60,.96)
    smile(69)
    for x,y in [(48,38),(63,30),(79,38)]:e(x,y,14,12,'#fff6ff')
    p([(65,6),(49,32),(62,32),(58,48),(80,22),(67,22),(76,6)],'#ffdb48',ink,2.6)
    l([(66,13),(58,26)],milk,2.6)
    for k in [-1,1]:
        p(flip([(13,21),(4,43),(14,39),(12,49),(24,30),(15,32),(20,21)],k),'#ffe552',ink,2)
    save('tesla')

def rabbit():
    init()
    for k in [-1,1]:
        x=64+k*18
        e(x,32,14,27,'#fff2ed',ink,3);e(x,32,8,19,'#ff919e');e(x-2,27,3,9,'#ffc9c9')
        p(flip([(23,52),(10,60),(14,81),(32,89),(36,66)],k),'#f33367',ink,2.5)
        p(flip([(23,53),(20,68),(12,61)],k),'#ffc0ce')
    e(64,80,30,19,'#dc4161',ink,3);e(64,59,39,28,'#fac3c7',ink,3);e(64,56,36,23,'#fff6e8')
    eye(48,60);eye(80,60);cheeks(24,69)
    p([(60,66),(68,66),(64,70)],'#ce4e62',ink,1.4)
    p([(64,26),(76,39),(64,52),(52,39)],'#f43668',ink,2.8)
    p([(64,30),(64,41),(55,39)],'#ffc1d7')
    for x in [45,83]:e(x,86,10,9,milk,ink,2.5)
    e(64,85,14,14,'#ffb032',ink,2.6);e(64,85,10,10,'#e31e55',ink,2);e(63,84,6,6,'#ff6f94');e(61,82,3,3,'white')
    spark(99,25,8);spark(20,34,6);save('laser')

for paint in (frog,corn,owl,sheep,rabbit):paint()
