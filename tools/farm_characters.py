"""Small-screen farm characters. Draw in 100-unit coordinates, supersample the ink edges."""
from pathlib import Path
from PIL import Image, ImageDraw
import json, uuid
from math import sin, cos

ROOT = Path(__file__).resolve().parents[1] / 'assets/resources'
INK='#321f29'; WHITE='#fffdf1'; RED='#e7352d'; YELLOW='#ffcd36'; GOLD='#f38a22'; BROWN='#84452c'
S=5

def start():
    global im,d
    im=Image.new('RGBA',(100*S,100*S)); d=ImageDraw.Draw(im)
    oval(50,88,35,6,(46,25,34,92),None)

def save(key,size,folder='yard'):
    dest=ROOT/folder/(key+'.png')
    im.resize((size,size),Image.Resampling.LANCZOS).save(dest,optimize=True)
    # Minify the new high-density artwork; keep the map and wooden UI pixel-snapped.
    meta=dest.with_suffix('.png.meta')
    if not meta.exists():
        template=(ROOT/'guards/tesla.png.meta').read_text('utf-8-sig')
        data=template.replace(json.loads(template)['uuid'],str(uuid.uuid4())).replace('"tesla"',json.dumps(key))
        meta.write_text(data,encoding='utf-8')
    if meta.exists():
        data=json.loads(meta.read_text('utf-8-sig'))
        t=next(v for v in data['subMetas'].values() if v['importer']=='texture')['userData']
        if t['minfilter']!='linear' or t['magfilter']!='linear':
            t.update(minfilter='linear',magfilter='linear')
            meta.write_text(json.dumps(data,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')

def oval(x,y,a,b,c,o=INK,w=3.5):
    d.ellipse(tuple(round(u*S) for u in (x-a,y-b,x+a,y+b)),fill=c,outline=o,width=round(w*S))

def line(points,c=INK,w=3):
    pts=[(round(x*S),round(y*S)) for x,y in points]
    d.line(pts,fill=c,width=round(w*S),joint='curve')
    for x,y in [points[0],points[-1]]: oval(x,y,w/2,w/2,c,None)

def shape(c,first,*segments,o=INK,w=3.5):
    """Line ends, quadratic control/end or cubic controls/end."""
    pts=[first]
    for seg in segments:
        old=pts[-1]
        if len(seg)==2:
            pts.append(seg); continue
        controls=[old]+list(zip(seg[::2],seg[1::2]))
        for i in range(1,17):
            row=controls; t=i/16
            while len(row)>1:
                row=[(x+t*(u-x),y+t*(v-y)) for (x,y),(u,v) in zip(row,row[1:])]
            pts.append(row[0])
    if c: d.polygon([(round(x*S),round(y*S)) for x,y in pts],c)
    if o: line(pts+([first] if c else []),o,w)

def eye(x,y,r=5):
    oval(x,y,r,r*1.18,'#2a1924',None)
    oval(x-r*.29,y-r*.44,r*.34,r*.34,'white',None)

def sparkle(x,y,r=6):
    shape('#fffdee',(x,y-r),(x+2,y-2),(x+r,y),(x+2,y+2),(x,y+r),(x-2,y+2),(x-r,y),(x-2,y-2),o='#ac6824',w=1.5)

def foot(x,y):
    for c,w in [(INK,8),(GOLD,3.5)]:line([(x,y-10),(x,y),(x+7,y)],c,w)

BREEDS={
    'common':('#fffbee','#edc591','#48605f','#fff7df'),
    'gold':('#ffdc39','#eb8020','#b74324','#fff17a'),
    'rainbow':('#ff9ab2','#cf4874','#7152ac','#ffe090'),
    'diamond':('#b6f9ff','#47afd7','#40589f','#e9ffff')}

def hen(kind,baby,low):
    start(); main,shade,tail,wing=BREEDS[kind]
    if baby and kind=='common': main,shade,wing='#ffe35e','#e49a2d','#fff49e'
    foot(37,87);foot(55,87)
    if not baby:
        shape(tail,(31,45),(20,28,8,31),(8,39,12,45),(4,43),(4,60,25,65),(38,55))
        line([(15,38),(22,45)],'#a0baba',2.5)
    else:
        shape(shade,(32,54),(20,46,10,49),(12,65,28,68))
    oval(44,57,31,24,shade)
    oval(43,54,27.7,19,main,None)
    x,y=(69 if baby else 72,62) if low else (59,38) if not baby else (56,43)
    r=21 if not baby else 28
    if not baby:
        shape(RED,(x-13,y-14),(x-23,y-30,x-12,y-33,x-8,y-27),(x-5,y-42,x+8,y-37,x+6,y-27),(x+18,y-36,x+21,y-22,x+11,y-15))
        oval(x+7,y+17,7,10,RED,INK,3)
    else:
        shape(main,(x-13,y-22),(x-23,y-35,x-12,y-33,x-7,y-29),(x-6,y-43,x+8,y-39,x+5,y-24))
    oval(x,y,r,r-1,main,INK,4)
    if not low:
        shape(main,(x-r+2,y+6),(x-6,y+15),(x-6,64),(35,61),(35,47),o=None)
    else: oval(55,59,11,12,main,None)
    oval(x-4,y+6,5.4,2.9,'#f88165',None)
    eye(x+6,y-3,6 if baby else 5.2)
    if low:
        shape(GOLD,(80,72),(96,80),(84,85),(78,80),w=3)
    else:
        shape('#ffad26',(x+r-5,y+1),(x+r+10,y+6),(x+r-4,y+10),w=3)
    shape(wing,(23,54),(27,47,39,46,49,55),(49,66,33,72,24,61),(29,61),o=BROWN if kind!='diamond' else tail,w=2.8)
    if kind=='rainbow':
        for i,c in enumerate(['#f44a3e','#ffdb3c','#56ca81','#469dcf']): line([(28+i*5,52),(32+i*4,61)],c,4.5)
    else: line([(30,55),(36,57)],shade,2.5)
    if kind in ('gold','diamond'): sparkle(19,22,8);sparkle(34,15,4)
    save(('chick_' if baby else 'hen_')+kind+('_low' if low else ''),64 if baby else 96)


def frog():
    shape('#488757',(6,82),(4,73,27,68,53,70),(82,69,99,78,91,84),(70,95,16,92,6,82))
    line([(10,81),(33,79)],'#b4dd59',3)
    shape(None,(32,73),(2,64,0,43,14,37),w=8);shape(None,(32,73),(2,64,0,43,14,37),o='#75af44',w=3)
    shape('#94cb3a',(13,40),(5,32,9,24),(20,28,13,40),w=2.5)
    for x in [31,75]:oval(x,67,15,13,'#69ae47')
    oval(53,61,27,23,'#7dbe41');oval(53,64,19,17,'#fff4b6',None)
    for x in (34,72):oval(x,29,17,19,'#98d341')
    oval(53,45,37,20,'#9dd646')
    oval(53,52,30,10,'#f4eda4',None)
    for x in (34,72):
        oval(x,30,14,15,'#96d23a',None);oval(x,30,12,12,WHITE,INK,2.4);eye(x+3,30,6.6)
        oval(x,78,10,6,'#a8d840',INK,3);oval(x-1,48,5,2.8,'#ee8363',None)
    shape(None,(36,48),(47,59,65,58,75,47),w=3)
    for x in [51,59]:oval(x,43,1.5,1.9,INK,None)


def corn():
    for x in (38,61):foot(x,87)
    shape('#89bb48',(44,25),(33,5),(49,11),(59,23,59,15,68,6),(64,28))
    oval(53,48,29,35,'#ec8e20');oval(51,45,25,31,'#ffda39',None)
    for y in (21,32,57,68):
        for x in (37,49,61):
            shape(None,(x,y),(x+4,y-4,x+8,y),o='#d98a19',w=2);line([(x+2,y+2),(x+5,y+2)],'#fff693',2)
    shape(RED,(30,36),(17,25),(5,27),(15,34),(5,43),(18,44))
    shape('#d9312b',(23,30),(38,25,71,24,81,29),(82,38),(58,34,40,35,23,40))
    line([(31,31),(54,29)],'#ff9762',2);line([(69,30),(74,31)],WHITE,3)
    eye(45,45,5);eye(69,45,5);shape(None,(52,50),(57,54,61,50),w=2.7)
    shape('#549946',(51,82),(26,81,15,73,13,52),(36,55,39,66,51,74),(68,59,78,59,91,49),(88,72,77,81,51,82))
    line([(21,61),(38,74)],'#aedc4e',3);line([(59,76),(81,61)],'#a5de4d',3)


def owl():
    line([(10,86),(82,83),(94,75)],INK,10);line([(10,85),(82,82),(94,74)],'#a85e33',5)
    shape('#91ca4b',(83,80),(84,64,96,61),(97,74,83,80),w=2.5)
    oval(50,56,31,30,'#8c4a33');oval(53,62,21,20,'#ffe3a1',None)
    shape('#784336',(29,42),(11,55,14,76),(32,70,35,55))
    for x in [40,53,66]:shape(None,(x-3,64),(x,67),(x+3,64),o='#b56939',w=2.5)
    for x in [40,64]:oval(x,81,7,5,GOLD,INK,2.5)
    shape('#965532',(19,26),(13,6),(39,15),(60,14),(86,5),(82,26),(98,76,4,77,19,26))
    for x in (37,69):
        oval(x,37,16.5,18,'#fff1c9',None);oval(x+1,37,11,12,'#f69b2e',INK,2.5);eye(x+3,37,7.6)
    shape(GOLD,(46,43),(60,43),(53,55),w=3)
    line([(18,13),(53,28),(82,12)],INK,5);line([(22,12),(53,24),(78,12)],'#f6b45b',3)


def sheep():
    for x in (22,37,61,76):
        line([(x,66),(x,84)],INK,11);line([(x,66),(x,79)],'#7976c4',5)
    wool=[(21,49),(30,34),(47,31),(60,43),(59,61),(42,65),(25,61)]
    for r,c,dy in [(18,INK,0),(14.5,'#433a96',0),(12,'#7665dd',-3)]:
        for x,y in wool:oval(x,y+dy,r,r,c,None)
    for x,y in wool[:3]:shape(None,(x-10,y-7),(x-8,y-15,x+2,y-14),o='#aeeaff',w=3)
    oval(78,30,17,18,'#f3a230');oval(78,30,10,12,'#9c5439',INK,3)
    oval(71,51,21,24,'#30305b');oval(78,61,15,10,'#9283cb',INK,3)
    for x in [77,85]:oval(x,60,1.8,2,INK,None)
    oval(79,43,5,7,'#6eefff',None);eye(80,43,3.6)
    for x,y in [(59,28),(68,22),(78,27)]:oval(x,y,10,9,'#9988fa',INK,2.6)
    oval(51,40,19,20,'#ffaf2c');shape(None,(36,39),(38,22,64,21,66,38),o='#fff17a',w=5)
    shape(None,(36,43),(41,62,68,53,61,39),(56,30,43,35,48,44),(50,46,54,44),o='#773c32',w=4)
    shape('#ffdf30',(20,36),(34,36),(25,51),(39,51),(14,79),(20,60),(8,60),w=3)
    line([(22,40),(16,54)],WHITE,2.7)

def duck():
    for x in [40,60]:foot(x,85)
    shape('#50c7e1',(39,59),(6,43),(12,65),(33,74))
    oval(46,61,32,21,'#237395');oval(53,61,21,17,'#d8ffff',None)
    oval(56,39,26,24,'#55d5f6');oval(61,45,19,14,'#e4fffa',None)
    shape('#ffb031',(67,42),(94,41,98,48,90,53),(75,59,62,50),w=3)
    line([(78,49),(92,47)],BROWN,2);eye(63,37,5.6)
    shape('#a4fbff',(34,24),(24,8),(43,14),(53,2),(60,15),(77,9),(71,26),w=3)
    shape('#268ac2',(46,18),(53,7),(58,19),(52,25),o=None)
    shape('#57c9eb',(48,60),(12,48),(19,60),(10,62),(34,78,45,73,48,60),w=3)
    for a in [0,1.047,2.094]:
        dx,dy=9*cos(a),9*sin(a);line([(33-dx,63-dy),(33+dx,63+dy)],WHITE,3)

def bull():
    for x in [27,45,62,75]:line([(x,63),(x,83)],INK,12);line([(x,61),(x,78)],'#bd5631',6)
    oval(46,58,34,23,'#90392d');oval(27,54,14,14,'#ca5833',None)
    for x,k in [(43,-1),(70,1)]:
        shape('#9ab4c2',(x,27),(x+k*16,29,x+k*25,19,x+k*26,7),(x+k*33,31,x+k*22,47,x,46))
        line([(x+k*12,32),(x+k*21,27)],WHITE,3)
    oval(57,46,29,26,'#bf5230');shape('#6b3835',(35,33),(41,16),(53,21),(64,14),(76,31),(57,41))
    for x,k in [(43,1),(72,-1)]:
        eye(x,46,5);line([(x-k*7,37),(x+k*5,42)],INK,4)
    oval(59,62,23,14,'#f8ae7c');oval(51,60,3,3,INK,None);oval(68,60,3,3,INK,None)
    for c,w in [(INK,8),(YELLOW,3.7)]:shape(None,(53,67),(47,84,72,84,66,67),o=c,w=w)

def fox():
    shape('#ee4427',(43,78),(1,81,1,44,15,12),(20,32,50,37,43,78))
    shape('#ffefae',(13,47),(15,22),(30,43),(23,41),(22,54),o=None)
    oval(56,68,23,21,'#ed5420');oval(56,69,12,17,'#ffefd4',None)
    for x in [43,67]:oval(x,84,10,5,'#613237',INK,3)
    shape('#f86822',(31,34),(30,6),(51,21),(68,21),(89,5),(86,35),(94,50),(79,63,61,67,36,59),(24,47))
    for x,k in [(36,1),(83,-1)]:shape('#742941',(x,15),(x+10*k,24),(x+2*k,30),o=None)
    shape('#fff2c9',(30,47),(48,47,59,56),(73,46,89,46),(61,77,30,47),o=None)
    for x in (48,72):eye(x,40,4.6)
    shape(INK,(55,52),(65,52),(60,57),w=2)
    shape('#ffd040',(57,29),(64,12),(70,27),(63,36),o='#ab301b',w=2)
    line([(39,65),(72,65)],'#266766',5);sparkle(57,68,8)


def beast(kind,up):
    start();wolf=kind=='wolf';lion=kind=='lion'
    fur={'wolf':'#74879b','tiger':'#ff9026','lion':'#ecad46'}[kind]
    shade={'wolf':'#394760','tiger':'#ad4425','lion':'#9a4526'}[kind]
    if wolf:
        shape(shade,(35,62),(10,64,6,47,3,28 if up else 42),(17,48,27,36,35,62))
    else:
        tail=[(28,60),(7,62,7,20 if up else 44,18,28 if up else 40)]
        for c,w in [(INK,10),(fur,4)]:shape(None,*tail,o=c,w=w)
        oval(18,28 if up else 40,6,7,shade,INK,3)
    for i,x in enumerate([28,39,56,68]):
        shift=(1 if i in [0,2] else -1)*(1 if up else -1)*(13 if i in [0,3] else 7)
        for c,w in [(INK,13),(shade if i in [1,2] else fur,7)]:
            line([(x,60),(x+shift,79 if i in [0,3] else 74),(x+shift+5,79 if i in [0,3] else 74)],c,w)
    oval(46,57,30,18,fur);oval(43,66,17,5,'#ffefc1',None)
    if lion:shape('#ad4021',(34,28),(46,28),(46,13),(56,17),(65,7),(74,16),(87,13),(86,25),(96,36),(90,50),(95,61),(81,64),(75,76),(64,71),(53,78),(49,66),(36,67),(40,53),(31,44))
    for x in [53,78]:
        if wolf:shape(fur,(x-9,36),(x-10,12),(x+10,31));line([(x-5,24),(x,31)],shade,4)
        else:oval(x,29,10,10,fur);oval(x,29,5,5,shade,None)
    oval(66,45,24,21,fur)
    if kind=='tiger':
        for x,y in [(28,45),(38,42),(65,25),(54,29),(75,29)]:shape(INK,(x-4,y),(x+4,y),(x+1,y+12),o=None)
        for y in (43,51):line([(44,y),(52,y+2)],INK,3)
    if wolf:shape(shade,(46,40),(63,27),(82,34),(71,37),(63,49),o=None)
    shape('#fff1cf',(52,51),(71,55),(94,46),(92,59),(68,76,52,51),w=2.5)
    for x,k in [(63,1),(82,-1)]:
        eye(x,45,4);line([(x-7*k,37),(x+4*k,42)],INK,3.6)
    oval(85 if wolf else 77,52,5,4,INK,None)
    line([(67,58),(80,60),(86,57)],INK,2.5)
    shape(WHITE,(67,58),(74,59),(70,67),w=1.7)
    save(kind+('_up' if up else ''),144)


def rabbit():
    oval(40,68,24,19,'#edbcb0');oval(15,73,11,10,WHITE);oval(38,82,16,6,WHITE)
    shape(WHITE,(33,41),(6,10,21,-12,37,15),(42,24,44,35))
    shape(WHITE,(51,35),(51,-9,81,-2,63,35))
    line([(25,13),(35,31)],'#ff9d9d',6);line([(63,12),(58,30)],'#ff9d9d',6)
    oval(48,47,29,23,WHITE);eye(43,45,5);eye(66,45,4.6)
    oval(33,53,5,3,'#ff9d9d',None);shape('#cf5050',(51,51),(59,51),(55,55),w=1.8)
    line([(33,68),(59,68)],INK,10);line([(33,68),(59,68)],'#39a99f',5)
    shape('#db255b',(59,59),(84,59),(95,68),(74,90),(50,68))
    shape('#ff869b',(60,61),(83,61),(90,67),(55,67),o=None)
    shape('#ff5081',(66,69),(82,69),(74,85),o=None);line([(54,68),(91,68)],'#912142',2)
    line([(62,63),(70,63)],WHITE,3);sparkle(86,44,8);oval(48,72,8,7,WHITE,INK,3)



def pest(bird,boss,up):
    start()
    fur,light=('#a73533','#ef613d') if boss else ('#ae5428','#ec963c')
    if bird:
        feather='#57334c' if boss else '#734238'
        shape(feather,(47,54),(8,50),(14,59),(4,67),(22,70),(42,65))
        def wing(x):
            if up is None:
                top=21 if x>45 else 50
                shape(feather,(x+14,51),(x+3,top),(x-26,top-6),(x-21,top+3),(x-27,top+7),(x-17,top+11),(x-22,top+16),(x-9,top+18,x+14,51))
                line([(x-13,top+4),(x-4,top+8),(x+1,top+5)],'#df9b49',3)
            elif up:
                shape(feather,(x+9,57),(x+16,26),(x-17,7),(x-14,18),(x-23,13),(x-19,27),(x-26,24),(x-20,43,x+9,57))
                line([(x-13,31),(x+3,42),(x+4,32)],'#ce8a41',3)
            else:
                shape(feather,(x-8,45),(x+12,40),(x+15,77),(x+7,70),(x+4,84),(x-2,75),(x-10,83),(x-19,61,x-8,45))
                line([(x-8,57),(x+3,62),(x+9,55)],'#ce8a41',3)
        wing(60)
        oval(50,53,27,18,feather)
        for x in (45,59):line([(x,67),(x+4,74),(x+9,71)],INK,7);line([(x,67),(x+4,74),(x+9,71)],GOLD,3)
        shape('#ffecc7',(47,48),(43,19,83,17,86,42),(86,57,74,64,64,61),(59,66),(51,58),(46,61))
        eye(72,43,5);line([(60,35),(78,41)],INK,4)
        shape('#ffad1e',(78,45),(96,44,97,54,93,61),(88,55),(76,54),w=3)
        wing(30)
    else:
        tip=43 if up is None else 27 if up else 35
        for c,w in [(INK,18),(fur,11)]:shape(None,(37,63),(6,69,1,tip+4,18,tip),o=c,w=w)
        line([(14,tip+3),(18,tip)],'#512f35',12)
        for x,offset in [(33,-1),(63,1)]:
            t=x+offset*(2 if up is None else 11 if up else -10)
            line([(x,67),(t,81),(t+6,81)],INK,9);line([(x,67),(t,80)],fur,4)
        oval(48,59,30 if up else 28,15 if up else 17,fur);oval(46,56,21,10,light,None);oval(56,66,14,5,'#ffe3a6',None)
        for x in [57,76]:oval(x,38,8,9,fur);oval(x,38,4,5,'#e8896b',None)
        shape(light,(49,51),(54,33,75,33,82,44),(93,50),(90,59),(80,66,55,67,49,51))
        shape('#fff1c8',(58,56),(73,59,91,51),(88,58),(75,65,63,61),o=None)
        eye(75,48,4.1);line([(66,42),(78,46)],INK,3.5);oval(91,51,5,4,INK,None)
        shape(None,(78,56),(83,59,89,55),w=2)
        if boss:line([(50,51),(55,62),(64,66)],'#64356b',6)
    if boss:
        shape('#ffd442',(51,31),(47,12),(59,20),(65,5),(72,20),(85,13),(80,32))
        oval(66,24,3,4,RED,None)
    save(('eagle' if bird else 'weasel')+('_boss' if boss else '')+(('_glide' if bird else '_stride') if up is None else '_up' if up else ''),180 if boss else 112)

def generate():
    for bird in (False,True):
        for boss in (False,True):
            for up in (False,None,True):pest(bird,boss,up)
    for kind in ('wolf','tiger','lion'):
        for up in (False,True):beast(kind,up)
    for kind in BREEDS:
        for baby in (False,True):
            for low in (False,True):hen(kind,baby,low)
    for key,draw in [('trap',frog),('popcorn',corn),('slingshot',owl),('tesla',sheep),('laser',rabbit),('frost',duck),('bull',bull),('fox',fox)]:
        start();draw();save(key,128,'guards')

if __name__=='__main__':generate()
