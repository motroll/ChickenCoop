"""Regenerate the 3rd and 5th ranks after orchard.py and orchard_cast.py."""
from orchard import f, start, joint, head, ellipse as dot, path, Q, E, L
from orchard_cast import jewel
from PIL import Image, ImageDraw, ImageEnhance
from math import cos, sin, pi

INK='#432635'; BRASS='#f7b74a'; IVORY='#fff0bc'; JADE='#177768'; SKY='#87ebef'

def blade(x,y,u,v,w,c,shine,edge=INK):
    # Tapered vanes with a folded edge, in the local axis of the feather.
    a,b=u-x,v-y; d=max(1,(a*a+b*b)**.5); p,q=-b*w/d,a*w/d
    m,n=x+.42*a,y+.42*b
    Q(c,(x,y),(m+p,n+q,u,v),(m-p,n-q,x,y),o=edge,w=2)
    path([(x,y),(m+.7*p,n+.7*q,u,v)],shine)

def cape(x,y,c,tip):
    Q(c,(x,y),(x-18,y-6,x-26,y+1,6,y-4),(15,y+6),(4,y+11),(x-18,y+19,x-13,y+9,x,y+10),o=INK,w=1.8)
    L([(10,y+10),(x-14,y+11),(x,y+6)],tip,1.8)

def before(key,high,v=0):
    if key=='slingshot':
        for k in [-1,1]:
            for i in range(4):
                blade(50+k*19,48+i*3,50+k*(47-i*3+5*min(0,v)), (18 if high else 38)+i*17-(v if v>0 else v*.25)*(13 if high else 23),14,'#385173' if high else '#8e4d2e',BRASS if high else '#efbd7b')
    if key=='popcorn':
        for k in [-1,1]:
            for i in range(2+high):blade(50+k*13,67,50+k*(46-9*i),38-i*16+(12 if i<2 else 3)*v,14,JADE if not high else '#086151','#cddc57')
    if key=='trap':
        for i in range(7 if high else 5):
            a=pi*(.06+.88*i/(6 if high else 4));blade(50,66,50+47*cos(a),62-(59 if high else 49)*sin(a),16,'#135d5d' if high else '#447432','#81c465' if high else '#ced548','#263e30')
    if key=='tesla':
        for i in range(3 if high else 2):
            x=7+17*i;y=4+i%2*8
            Q('#83eeff' if high else '#ffde76',(x,y+5),(x+14,y+20),(x+6,y+20),(x+20,y+40),(x+22,y+13),(x+16,y+14),(x+17,y),o='#313365',w=2)
    if key=='laser':
        cape(52,47,'#853452' if high else JADE,BRASS)
        if high:
            for j in range(3):blade(32,55,5+j*3,15+j*11,9,'#c73865','#ffb8be')
    if key=='frost':
        for i in range(3+high):blade(48,56,5+i*10,(9 if high else 20)+i*2,13,'#2487be','#bcfcff','#183f60')
    if key=='bull' and high:
        for x in [16,26,36]:blade(x+8,41,x,11+abs(x-26)*.7,9,'#99372a','#f7b441')
    if key=='fox':
        for x,y in ([(94,66),(95,39),(94,15),(73,5),(54,5),(30,4),(4,30),(3,65)] if high else [(94,50),(33,9),(4,44)]):
            x+=(52-x)*.17*max(0,-v)
            y+=12*max(0,-v)-max(0,v)*(y-4)*.24
            blade(52,69,x,y,23,'#ae3543' if high else '#b74924','#f77d34')
            blade(52+(x-52)*.60,69+(y-69)*.60,x,y,8,IVORY,'#fffbea','#91372b')

def decorate(key,h,v=0):
    if key=='popcorn':
        L([(29,36),(48,40),(73,36)],BRASS,4);jewel(50,37,6,'#dd3727')
        for k in [-1,1]:
            blade(50,86,50+k*(43+4*v),57+13*v,13,'#13734f','#b6d443')
            if h:blade(50+k*7,76,50+k*(39+7*v),39+15*v,11,'#bf4b19','#ffdc63')
        if h:
            for k in [-1,1]: blade(50,14,50+k*23,4,8,'#e97b24','#ffed86')
            jewel(50,74,8,'#fa5627')
    if key=='slingshot':
        Q('#223857' if h else '#24645d',(32,46),(50,51),(68,46),(63,62),(50,74),(37,63),o=INK,w=2)
        L([(34,49),(50,56),(66,49)],BRASS,2.8);jewel(50,61,6,SKY)
        if h:
            for k in [-1,1]:blade(50,25,50+k*36,3,11,'#be6f27','#ffdc78')
            jewel(50,20,6,SKY)
    if key=='trap':
        for k in [-1,1]:
            for i in range(2+h):blade(50+k*30,71,50+k*(46-i*4),63-i*11,8,'#3b6133','#e2ce55','#26452f')
        L([(31,55),(50,59),(69,55)],'#16504f',5);jewel(50,62,7,'#e6482f')
        if h:
            with head('trap',v):
                for i in [-1,1,0]:blade(50,29,50+15*i,4+abs(i)*6,11,'#da502d','#ffbc61')
                jewel(50,27,5,'#ffd855')
    if key=='tesla':
        L([(18,65),(33,73),(51,71),(63,60)],'#343055',5);L([(18,64),(33,72),(51,70),(63,59)],SKY,2)
        if h:
            with head('tesla',v):
                for col,w in [('#302446',12),('#326295',8),(SKY,4)]:Q(None,(75,27),(68,4,43,17,51,36),(56,51,73,39,65,31),o=col,w=w)
                blade(56,25,34,4,10,'#6595e2','#dbfaff')
            jewel(65,60,7,SKY)
    if key=='laser':
        Q('#9b2849' if h else JADE,(49,49),(38,48,25,48,15,63),(23,61),(21,71),(43,62,48,75,56,62),o=INK,w=2)
        L([(23,66),(39,60),(54,61)],BRASS,2.8);jewel(41,58,5,'#f5356c')
        if h:
            L([(44,36),(58,28),(75,29)],INK,4.8);L([(44,36),(58,28),(75,29)],BRASS,2.7);jewel(55,31,5,'#ff4172')
            for x,y in [(81,16),(90,28)]:f.sparkle(x,y,5)
    if key=='frost':
        with joint(54,55,-45*v if v>0 else -21*v,-8*min(v,0)):
            for i in range(3):blade(54,55+i*3,7+i*9,(26 if h else 35)+i*10,10,'#3056a0',SKY,'#213d62')
        L([(58,42),(67,48),(76,45)],'#233668',4);jewel(69,51,6,SKY)
        if h:
            for i in [-1,0,1]:blade(65,21,60+i*15,3+6*abs(i),9,'#2988de','#c6ffff','#172e5a')
            with joint(54,55,-45*v if v>0 else -21*v,-8*min(v,0)):
                for j in range(3):
                    x=11*cos(pi*j/3);y=11*sin(pi*j/3);L([(41-x,53-y),(41+x,53+y)],'#ffffff',2.7)
    if key=='bull':
        for i in range(3):
            x=15+i*10;y=34-i*2
            Q('#74342b' if h else '#465264',(x,y),(x+12,y-2),(x+16,y+23),(x+8,y+30),(x,y+24),o=INK,w=2)
            L([(x+2,y+22),(x+8,y+27),(x+14,y+21)],BRASS if h else '#a4bcce',2);dot(x+6,y+6,2,2,BRASS)
        if h:
            with head('bull',v):
                for k in [-1,1]:blade(70+k*11,31,70+k*27,7,10,'#ad602d','#ffdc89')
                Q('#344558',(51,31),(69,22),(87,30),(79,34),(71,46),(62,34),o=INK,w=2);jewel(69,32,6,'#ff9525')
    if key=='fox':
        L([(45,53),(59,60),(75,54)],'#6e1d37',5);jewel(60,62,6,'#ffcb4d')
        if h:
            jewel(62,31,4,'#ffcf58')
            for x,y in [(14,80),(87,75)]:
                Q('#e63d27',(x,y-19),(x-1,y-8,x-12,y-6,x-4,y+2),(x+7,y+8,x+10,y-6,x,y-19),o='#8f2636',w=1.5);dot(x,y-2,3,5,'#ffe475')

if __name__=='__main__':
    for key in ['popcorn','slingshot','trap','tesla','laser','frost','bull','fox']:
        src=Image.open(f.ROOT/'guards'/(key+'.png')).convert('RGBA').resize((500,500),Image.Resampling.LANCZOS)
        for rank in (3,5):
            start(); high=rank==5; before(key,high)
            f.im.alpha_composite(ImageEnhance.Color(src).enhance(1.14 if high else 1.03)); f.d=ImageDraw.Draw(f.im)
            decorate(key,high);f.save(key+'_'+str(rank),192,'guards')
