"""Village expansion: two late-game coops and the weekly raid vista."""
import random
from math import sin
from orchard import house, start, soft, ellipse, box, tone, Q, L, E, finish, path
import orchard_market as m
from orchard_seasons import land as b
from PIL import Image, ImageDraw

def castle(royal):
    rng=random.Random(139)
    start();soft(50,72,45,8,155)
    stone,roof=('#f2d498','#295f78') if royal else ('#b6b6a8','#a63822')
    ink='#43281e';gold='#edac35'
    def walls(x,y,w,h):
        box(x-1,y-1,w+2,h+2,ink)
        for j in range(0,h,4):
            u=x
            while u<x+w:
                k=min(5 if j%8 and u==x else 9,x+w-u)
                box(u,y+j,k-.4,3.65,tone(stone,rng.uniform(.9,1.08)*(.74 if u>=x+w-6 else 1)))
                box(u,y+j,k-.5,.5,tone(stone,1.18));u+=k
        box(x-1,y+h-3,w+2,3,'#695246');box(x-1,y+h-3,w+2,.9,stone)
    def crenels(x,y,w):
        for i in range(x,x+w-3,7):
            box(i-.5,y-5,5.5,6,ink);box(i,y-4.5,4.5,5.5,stone);box(i,y-4.5,4.5,1,'#fff1b6')
        box(x-1,y,w+2,2,ink);box(x-1,y,w+2,.8,gold)
    def arch(x,y,r,h,c):
        Q(c,(x-r,y+h),(x-r,y),(x-r,y-r*1.4,x+r,y-r*1.4,x+r,y),(x+r,y+h),o=ink,w=1)
    def light(x,y):
        arch(x,y,2.6,5,'#6f381d');arch(x,y,1.7,4,'#ffdf7b');box(x-.3,y-1,.6,5,'#85522a')
    def spire(x,y,w,h):
        Q(roof,(x,y-h),(x+w,y),(x-w,y),o=ink,w=1.15)
        path([(x,y-h+.8),(x-1,y),(x-w+1,y)],tone(roof,1.46))
        for j in range(1,5):
            u=w*j/4;v=y-h+h*j/4
            L([(x-u,v),(x+u,v)],gold if j==4 else tone(roof,.64),1.35)
            L([(x-u+.4,v-.6),(x,v-.6)],'#ffdc81' if j==4 else tone(roof,1.75),.55)
        L([(x,y-h),(x,y-h-6)],ink,.9)
        Q('#c73d26',(x,y-h-6),(x+9,y-h-5),(x,y-h-2),o=ink,w=.55)
        ellipse(x,y-h-6,1,1,gold)
    walls(17,44,66,28);crenels(17,44,66)
    for x in (15,85):
        walls(x-9,32,18,40)
        if royal:
            walls(x-9,24,18,12);spire(x,24,12,15)
            box(x-10,32,20,2,ink);box(x-10,32,20,.85,gold)
            for u in (x-5,x,x+5):box(u-1,26,2,4,'#653724')
        else:crenels(x-9,32,18)
        light(x,39)
        Q(roof,(x-5,49),(x+5,49),(x+5,60),(x,64),(x-5,60),o=ink,w=.75)
        L([(x-5,49),(x+5,49)],gold,1.5);E(x,55,2.5,3.4,'#ffda63','#fff0b3',.6)
    for x in [30,70]:
        light(x,53)
        if royal:
            Q(roof,(x-4,44),(x,36),(x+4,44),o=ink,w=.75)
            ellipse(x,36,1,1,gold)
    walls(35,43,30,28)
    Q(roof,(31,48),(50,33),(69,48),o=ink,w=1.2)
    L([(31,48),(50,33),(69,48)],gold,1.7)
    E(50,42,3.3,4.1,'#fff2bf','#c17923',1.1)
    arch(50,59,11,12,'#a86732');arch(50,59,9,12,'#30221d')
    for x in range(44,58,3):L([(x,53+abs(x-50)*.36),(x,57)],'#d59d54',1)
    for i in range(5):
        a=10+i*1.4;v=69+i*2.2
        box(50-a,v,2*a,2.8,ink);box(50-a,v,2*a,1.65,'#e2b477');box(50-a,v,2*a,.5,'#ffe1a0')
    for x in [11,28,72,89]:
        for j in range(40):
            u=x+rng.uniform(-7,7);v=rng.uniform(66,72)
            ellipse(u,v,2.6,1.9,rng.choice(['#53672c','#739936','#8fa345']))
            if not j%5:ellipse(u,v-1,1.3,1.2,rng.choice(['#f97748','#fff6b4']))
    finish('house_'+('5' if royal else '4'),384,grain=7)

def vista():
    w,h=432,202
    m.walnut(w,h)
    b.canvas=Image.new('RGB',(w*2,h*2));b.d=ImageDraw.Draw(b.canvas,'RGBA');r=random.Random(618)
    for j in range(h):
        c=b.mix('374667','ffbd76',min(1,j/123)) if j<134 else b.mix('cd974b','5f642e',(j-134)/68)
        b.line([(0,j),(w,j)],1,c,False)
    for i in range(20,0,-1):b.oval(274,79,25+i*2,25+i*2,b.alpha('ffbb63',10))
    b.oval(274,79,26,26,'fff2b5')
    for k in range(3):
        ridge=[(x,90+17*k+16*sin(x/39+k)+r.uniform(-3,3)) for x in range(0,w+6,4)]
        b.poly(ridge+[(w,145),(0,145)],['9c625b','684953','474744'][k])
    b.fence(4,150,428,-3)
    for x,y,s in [(30,146,1.02),(95,142,.57),(338,143,.68),(408,151,1.21)]:b.tree(x,y,s,x,True)
    for i in range(138): b.tuft(r.randrange(w),r.randrange(144,200),.48)
    mask=Image.new('L',b.canvas.size);ImageDraw.Draw(mask).rounded_rectangle((14,14,w*2-16,h*2-16),10,fill=255)
    m.im.paste(b.canvas,(0,0),mask)
    m.surround(96,7,336,42,['#45271b','#f5c366','#643421','#482923'],6)
    for x in (104,328):m.pin(x,24)
    m.oval(216,148,69,7,(54,24,18,125));m.save('raid')

if __name__=='__main__':
    house(0);castle(False);castle(True);vista()
