"""稻香里 / field kit. Pixel coordinates, hand-keyed palettes, Pillow only."""
from PIL import Image,ImageDraw
from pathlib import Path
from math import sin,cos,pi,hypot
from random import Random

ROOT=Path(__file__).resolve().parents[1]/'assets/resources'
INK='382e37'; WOOD='744334'; CLAY='b76b40'; HONEY='e7a858'; IVORY='fff0bc'; RED='c54c36'
def color(c):return '#'+c if isinstance(c,str) else c
def canvas(w,h,c=(0,0,0,0)):
 global im,d
 im=Image.new('RGBA',(w,h),color(c));d=ImageDraw.Draw(im)
def P(x,y,c):d.point((round(x),round(y)),color(c))
def B(a,b,x,y,c):d.rectangle((round(a),round(b),round(x),round(y)),color(c))
def L(pts,c,w=1):d.line([(round(x),round(y)) for x,y in pts],color(c),w,joint='curve')
def Q(pts,c,o=None):d.polygon([(round(x),round(y)) for x,y in pts],color(c),color(o) if o else None)
def E(x,y,w,h,c,o=None):d.ellipse((round(x-w),round(y-h),round(x+w),round(y+h)),color(c),color(o) if o else None)
def start(seed):
 global R,r,pick
 R=Random(seed); r=R.randint;pick=R.choice
def shift(x,y,pts):return [(x+a,y+b) for a,b in pts]
def patch(x,y,w,h,c,n=12):
 pts=[]
 for j in range(n):
  a=2*pi*j/n;k=r(78,121)*.01;pts.append((x+w*k*cos(a),y+h*k*sin(a)))
 Q(pts,c)
def log(x,y,w):
 B(x,y,x+w,y+4,'593d36');B(x,y,x+w,y+2,'af714c');L([(x,y),(x+w,y)],'e4a56b');
 for i in range(x+1,x+w,15):L([(i,y+2),(i+4,y+2)],'875342')
def fence(x,y,end):
 for off in (-9,-4):log(x,y+off,end-x)
 for a in list(range(x,end-8,23))+[end]:
  h=r(11,15);B(a-2,y-h,a+3,y+1,'553b34');B(a-1,y-h,a+1,y,'ae7050');B(a-1,y-h,a-1,y-1,'e8af70');B(a-1,y-h-1,a+2,y-h,'f6d488');P(a,y-8,'493639');P(a,y-3,'493639')
  if winter:B(a-2,y-h-2,a+2,y-h,'fff5e4')
  tuft(a+3,y+1)
 if winter:B(x,y-10,end,y-9,'fff9ed')
def tuft(x,y):
 L([(x-2,y-2),(x,y),(x+2,y-3)],leaf[1]);L([(x-2,y-1),(x,y),(x+1,y-1)],leaf[2]);P(x,y-3,leaf[2]);P(x-2,y,leaf[-1])
# Silhouette first, clusters of lit leaves on the northwest faces only.
def crown(x,y,size,pal):
 size=round(size);a,b,c,e,f=pal
 patch(x,y,size,size*.82,a)
 for j in range(9):
  v=2*pi*j/9;u=x+int(size*.66*cos(v));t=y+int(size*.53*sin(v));w=max(3,int(size*r(31,55)/100));E(u,t,w,w*.84,a);E(u-1,t-2,w-1,w*.78,b)
 E(x,y-size*.22,size*.87,size*.7,b)
 for j in range(19):
  v=2*pi*j/19;u=x+int(size*r(16,78)/100*cos(v));t=y+int(size*r(25,65)/100*sin(v))-size//5;w=max(2,int(size*r(16,36)/100));
  if t>y+2 and u>x-3:continue
  patch(u,t,w,w*.72,c)
  if t+u*.36<y+x*.36-size*.24:
   patch(u-1,t-2,w*.87,w*.6,e);L([(u-3,t-3),(u-1,t-4),(u+1,t-4)],f)
  else:L([(u-2,t-2),(u-1,t-3),(u+1,t-3)],e)
 for j in range(size+4):
  u=x+r(-size*7//10,size*7//10);t=y+r(-size*7//10,size*4//10);cc=pick((a,b,c,e));L([(u,t),(u+1,t-1),(u+2,t-1)],cc)
 if winter:
  state=R.getstate()
  for dx,dy in [(-.54,-.32),(.38,-.56),(-.15,-.8),(-.16,-.29),(.51,.05)]:
   u=x+dx*size;t=y+dy*size;patch(u,t,size*.4,size*.22,'b1cbdb');patch(u-1,t-2,size*.39,size*.22,'f5f9f1')
  R.setstate(state)
def tree(x,y,h,pal,fruit=False):
 patch(x+4,y,h*.87,h*.23,grass[0]);Q(shift(x,y,[(-6,0),(-3,-6),(-3,-h),(4,-h),(3,-8),(6,0),(1,-2),(-1,1)]),'563d37');L([(x-2,y-3),(x-1,y-h+4)],'b4764d',2);L([(x+1,y-8),(x+9,y-17)],'6e4939',3);tuft(x-5,y);crown(x,y-h,h*.79,pal)
 if fruit and not winter:
  for dx,dy in [(-.3,-.42),(.42,-.23),(-.51,.19),(.1,.29),(.29,.02)]:
   a=x+int(dx*h);b=y-h+int(dy*h);E(a,b,2,2,'8a3934');B(a-1,b-2,a+1,b,'dd5430');P(a-1,b-1,'ffcf63');P(a+1,b-3,pal[4])
def roof(x,y,w,h):
 # Grey clay tiles, curved ridge and turned-up eaves.
 Q([(x-4,y+4),(x+4,y+3),(x+11,y-h),(x+w-10,y-h),(x+w-3,y+3),(x+w+4,y+4),(x+w,y+7),(x,y+7)],'493641')
 for i in range(h+1):
  off=round(10*(1-i/h));c=['a5a49a','78828a','68717e','566071','414654'][i%5];L([(x+off,y-h+i),(x+w-off,y-h+i)],c)
  for j in range(x+off+2,x+w-off,5):P(j,y-h+i,'909696' if i%5<4 else '3c3f50')
 for i in range(0,w+1,5):B(x+i,y+1,x+i+2,y+3,'7b8384');P(x+i,y+1,'c2bdaa')
 for j in (0,w):L([(x+j,y+3),(x+j+(-5 if j==0 else 5),y-2)],'414253',2)
 L([(x+8,y-h-2),(x+11,y-h),(x+w-11,y-h),(x+w-8,y-h-2)],'424454',3)
 L([(x+9,y-h-3),(x+11,y-h-2),(x+w-11,y-h-2),(x+w-9,y-h-3)],'b5b6a6')
 if winter:
  Q([(x+10,y-h-2),(x+w-10,y-h-2),(x+w,y-1),(x,y-1)],'e4edf0');L([(x+10,y-h-2),(x+w-10,y-h-2)],'ffffff',2)
  for i in range(x+3,x+w-2,7):E(i,y-1,4,2,'f3faf9')
def house(x,y,w):
 B(x+3,y-28,x+w-3,y,'8d6249');B(x+4,y-26,x+w-4,y-4,'ebd6ad');B(x+4,y-26,x+w-4,y-21,'c5a788');B(x+w-16,y-26,x+w-4,y-4,'bc9875');B(x+12,y-17,x+23,y,WOOD);B(x+14,y-15,x+21,y,'533942');B(x+15,y-14,x+20,y,'885340');L([(x+18,y-14),(x+18,y)],WOOD)
 for u in [x+32,x+w-13]:
  B(u-4,y-16,u+4,y-8,'774739');B(u-3,y-15,u+3,y-9,'e7a860' if wet else '60777c');L([(u,y-16),(u,y-8)],WOOD);L([(u-4,y-12),(u+4,y-12)],WOOD)
 roof(x,y-29,w,15)
 for u in [x+6,x+26]:
  B(u-1,y-22,u+1,y-10,'7f3c30');E(u,y-17,3,4,RED);L([(u-1,y-19),(u-1,y-16)],'fa9a4b');B(u,y-12,u,y-9,'e79b3d')
 B(x+11,y,x+24,y+1,'a78c73')
def terrain(key):
 global grass,leaf,winter,wet
 winter=key=='snow';wet=key=='rain'
 grass=['668b55','89a953','9bb654','aec966','c4d579','d8df8b'];leaf=['325848','497244','71933b','99b642','c4c95e']
 jade=['264d48','376649','4f8346','77a149','adbf58']; willow=['344f41','586e37','7e943d','b5b848','e2d874'];pine=['284a42','36674e','51805b','689f61','a3c170']
 if winter:
  grass=['89aebb','acc8d3','c5d9e3','d5e4e7','e7eff0','fbf9ec'];leaf=['354e57','507076','759294','adc2c2','f3f9fa'];jade=pine=willow=leaf
 start(441);canvas(640,360,'fbe6ba');
 for k,c in enumerate(['acc3b4','83a99a','648977']):
  top=[(i,37+9*k+sin(i/23+k*4)*9+sin(i/11+k)*4+r(-2,2)) for i in range(-3,648,5)];Q(top+[(644,95),(-2,95)],c)
 B(0,67,639,359,grass[3]);
 for i,c in enumerate(['b4be66','dac765','aeaf52','8caa51']):
  y=63+6*i;Q([(0,y+3),(220,y),(390,y+2),(640,y+1),(640,y+7),(0,y+8)],c if not winter else grass[2+i%3]);L([(0,y+3),(220,y),(390,y+2),(640,y+1)],'769855' if not winter else grass[1],2)
  for j in range(24):
   a=r(0,620);b=r(y+3,y+5);L([(a,b),(a+r(4,19),b)],grass[4])
 for j in range(48):
  x=r(-10,650);y=r(53,72);w=r(5,16);patch(x,y,w,w*.67,'557d54' if not winter else grass[0]);patch(x-1,y-3,w*.9,w*.56,'719451' if not winter else grass[2]);
 for j in range(270):
  x=r(-12,642);y=r(92,342);patch(x,y,r(7,40),r(3,11),pick((grass[2],grass[3],grass[4])))
 for j in range(2460):
  x=r(0,639);y=r(91,348);c=pick(grass[1:]);L([(x,y),(x+r(1,5),y)],c)
  if j%8==0:tuft(x,y)
 # Dirt tracks use the same waypoints as Config.ts. A little easing around the bends.
 for path in [[(-20,181),(30,190),(50,195),(100,155),(155,175),(200,210),(250,180),(270,168)],[(660,180),(500,190),(480,195),(440,155),(385,175),(340,210),(290,180),(270,168)]]:
  for _ in range(2):path=[path[0]]+[(x*(1-t)+u*t,y*(1-t)+v*t) for (x,y),(u,v) in zip(path,path[1:]) for t in [.21,.79]]+[path[-1]]
  line=[]
  for (x,y),(u,v) in zip(path,path[1:]):
   n=max(1,round(hypot(u-x,v-y)));line.extend((x+(u-x)*i/n,y+(v-y)*i/n) for i in range(n))
  road=['88904d','c9955c','dfad69','efc880','f3d390'] if not winter else ['9bb5c8','a09a92','bfb3a4','d4cbb7','e0d7c9']
  for j,(size,off) in enumerate([(21,2),(20,1),(19,0),(17,0),(14,-1)]):
   for i,(x,y) in enumerate(line[::2]):
    z=size+1.6*sin(i*.27)+r(-1,1);E(x,y+off,z*1.18,z,road[j])
  for i,(x,y) in enumerate(line):
   if i%2==0:
    v=y+r(-17,17);L([(x,v),(x+r(0,4),v)],pick(road[2:]+[IVORY]))
   if i%5==0:
    t=pick([-1,1]);v=y+t*r(19,24);E(x,v,r(1,4),1,grass[3]);P(x,v+1,grass[1]);
    if i%15==0:tuft(x,v)
  for x,y in line[30::36]:
   for u,v in [(0,0),(-2,-2),(1,-3)]:E(x+u,y+v,1 if u==0 else 0,1 if u==0 else 0,road[1])
 # Back field, farm houses and winding stone walls.
 start(998)
 for i in range(0,664,16):
  if 155<i<301 or 337<i<398:continue
  tree(i,r(86,102),r(15,28),pick([jade,willow,pine]))
 house(50,106,58);house(103,99,48);house(424,98,52)
 for a,b in [(2,76),(96,307),(337,523)]:fence(a,109,b)
 # Bamboo clothes poles with blue aprons and a patched towel.
 for a in [172,233]:B(a,85,a+1,110,WOOD);P(a,85,IVORY)
 L([(172,86),(198,90),(233,86)],'75594a')
 for x,y,c,t in [(178,87,'35667d','699ca9'),(196,89,'ac4b36','e17946'),(212,88,'c4ad87','fdf0c6')]:
  Q(shift(x,y,[(0,0),(11,0),(12,11),(2,12)]),c);Q(shift(x,y,[(1,0),(9,0),(10,9),(3,10)]),t);L([(2+x,y+8),(x+10,y+7)],IVORY);P(x+2,y-1,WOOD);P(x+8,y-1,WOOD)
 # Reed sheaves, tied with twine.
 for x,y,w in [(367,111,17),(392,104,12),(353,113,9)]:
  Q([(x-w,y-2),(x-4,y-w*1.55),(x+2,y-w*1.65),(x+w,y-2),(x+w-2,y+2),(x-w+2,y+2)],'a66539',WOOD)
  for a in range(-w+1,w-1):L([(x+a,y-r(0,3)),(x+a*.2,y-w*1.5)],pick(['ffdf76','c88738','e5a74c','dd9742']))
  L([(x-w*.58,y-w*.82),(x,y-w*.72),(x+w*.57,y-w*.82)],WOOD,2)
  if winter:E(x,y-w*1.36,w*.45,w*.24,'f7f9ef')
 for x,y,h,pa in [(19,110,59,jade),(44,120,34,willow),(142,114,23,jade),(408,110,34,pine),(483,116,57,willow),(512,136,46,jade),(12,161,33,pine),(34,148,21,jade),(496,160,20,jade)]:tree(x,y,h,pa,x%2==0)
 for x in [8,62,117,152,240,295,414,453,492]:crown(x,110+r(-2,3),r(7,12),pick([jade,leaf]))
 for i in range(115):
  x=r(0,518);y=pick([r(112,130),r(231,257)])
  if i%2==0:tuft(x,y)
  else:
   c=pick(['fff6ce','f9d652','f2a453']);B(x,y-1,x+2,y,c);P(x+1,y,'c47232');P(x+1,y+1,leaf[1])
 # Foreground: fishpond, kitchen garden, footbridge and planted banks.
 for x,end in [(3,125),(156,219),(306,378),(423,579)]:fence(x,264,end)
 for i in range(4):
  y=275+i*17
  B(64,y,202,y+14,'804633');B(64,y,202,y+10,'ae6236');B(64,y,202,y+2,'cf8d4d')
  for x in range(68,199,14):
   E(x,y+8,5,3,WOOD)
   if i%2:
    E(x,y+5,3,5,'e58436');L([(x,y+6),(x-4,y-2),(x,y+1),(x+4,y-3)],leaf[0],2);P(x,y+7,'ffe684')
   else:
    E(x,y+4,6,5,leaf[0]);E(x-1,y+1,4,4,leaf[2]);E(x-1,y,3,2,leaf[3]);L([(x-5,y+2),(x,y+6),(x+4,y+2)],leaf[1],2);P(x-2,y-1,leaf[4])
   if winter:E(x,y,6,3,grass[5])
 for a in range(10):patch(r(205,255),r(273,333),r(6,22),r(3,12),grass[2]);
 start(29)
 for j,c in enumerate(['7d9246','836347','ba9562','8b784e','32626b','428991','5da7a8']):
  if winter:c=['9fb8c4','d6dce0','fff9e9','839caa','678699','a6ccda','c7e3e9'][j]
  pts=[]
  for i in range(90):
   a=i*pi*2/90;v=1+.07*cos(5*a)+.045*sin(7*a)+.025*cos(12*a);pts.append((348+cos(a)*v*(97-j*2),316+sin(a)*v*(52-j*1.75)+j*.6))
  Q(pts,c)
 for i in range(96):
  x=r(269,423);y=r(283,354)
  if ((x-348)/83)**2+((y-319)/41)**2<.95:L([(x,y),(x+r(2,10),y)],pick(['acd5cf','7bbcc0','36868f','e0e3b3'] if not winter else ['ffffff','93bfcd']))
 for x,y in [(267,305),(279,289),(328,278),(412,292),(431,314),(363,349),(305,347)]:
  for i in range(8):
   a=x+r(-6,6);b=y-r(8,21);L([(a,y),(a-2,b)],leaf[0]);B(a-3,b-3,a-2,b+1,WOOD);P(a-3,b-4,HONEY)
 for x,y in [(291,301),(304,306),(280,312),(384,334),(390,322),(407,320),(317,338)]:
  E(x,y,8,4,'2d6c67');E(x-1,y-2,7,3,leaf[2]);L([(x,y-2),(x+4,y-4)],'457679');
  if x%2:E(x,y-5,3,2,'ce7280');L([(x-2,y-6),(x,y-4),(x+2,y-6)],'ffccbd')
 for x in (345,368):B(x-1,263,x+2,301,WOOD)
 for j in range(8):
  x=340+r(-1,1); y=262+j*5;log(x,y,33);L([(x+3,y+1),(x+20,y+1)],'e4b06d');P(346,y+2,INK);P(368,y+2,INK)
 for x in (341,372):
  for y in (269,302):B(x-2,y-11,x+2,y,'5d4237');B(x-1,y-9,x,y-1,CLAY);E(x,y-11,2,1,HONEY)
 for x in range(-10,659,25):
  y=r(328,375) if x<235 or x>405 else r(375,390);tree(x,y,r(20,37),pick([pine,jade,willow]),x%3==0)
 for x,y,h in [(13,261,30),(49,271,35),(464,277,31),(503,278,34),(219,307,30),(246,322,25),(470,324,46),(506,325,40),(435,337,23),(239,354,37)]:tree(x,y,h,pick([jade,pine,willow]),x%3==0)
 if wet:
  for x,y in [(103,161),(138,172),(345,210),(490,196),(201,208),(31,190),(423,166),(164,119),(350,242),(110,233)]:
   patch(x,y,14,4,'98866d');patch(x-1,y-1,13,4,'87a9aa');L([(x-6,y),(x+1,y)],'d4d3be');L([(x+3,y-2),(x+7,y-2)],'d4d3be')
 if key!='sunny':
  fog,amount={'cloudy':('99a5ae',.16),'rain':('314c71',.36),'snow':('bfcede',.12)}[key]
  tinted=Image.blend(im,Image.new('RGBA',im.size,color(fog)),amount);im.paste(tinted)
  if wet:
   for x,y in [(50,106),(103,99),(424,98)]:
    for u in (6,26):E(x+u,y-17,2,3,'ea743d');L([(x+u-1,y-18),(x+u-1,y-16)],'ffda6c')
 im.convert('RGB').resize((1280,720),Image.Resampling.NEAREST).save(ROOT/'weather'/(key+'.jpg'),quality=98,subsampling=0,optimize=True)
if __name__=='__main__':
 for k in ['sunny','cloudy','rain','snow']:terrain(k)



# 28px action stamps. All coordinates are in the logical sprite grid.
cream='fff3cf'; snow='fffdf0'; sun='ffce4f'; orange='ea8735'; dark='513343'; blue='4c7192'; teal='407565'; lime='a5c74e'
def savepic(name,sub='yard'):
 im.save(ROOT/sub/(name+'.png'),optimize=True)
def shine(x,y,c=cream):L([(x,y-2),(x,y+2)],c);L([(x-1,y),(x+1,y)],c)
def eye(x,y):
 B(x-1,y-1,x+1,y+1,INK);P(x-1,y-1,snow)
def bolt(x,y):
 Q(shift(x,y,[(1,0),(4,0),(2,3),(5,3),(0,10),(1,6),(-1,6)]),sun,INK);P(x+2,y+1,cream)
def hen(kind='common',baby=False,peck=False):
 body,shade,tail={'common':('fff2d4','deb786','4a5457'),'gold':('ffcf44','ed812f','a0452c'),'rainbow':('f79092','bc4668','458999'),'diamond':('b2f3f1','62adc4','5e5c93')}[kind]
 if baby and kind=='common':body,shade,tail='ffdf67','e9a33b','dd8c2c'
 E(13,23,9,2,(43,31,26,80))
 for x in [10,16]:L([(x,18),(x,23),(x+3,23)],WOOD,2);P(x,22,orange);P(x+1,23,sun)
 if not baby:
  Q([(9,18),(3,16),(1,12),(4,13),(2,8),(6,9),(8,12),(10,10)],tail,INK);L([(4,10),(6,12)],'8ea08e');L([(4,14),(6,15)],shade)
  E(12,15,9,6,shade,INK);E(12,14,8,5,body)
 else:E(12,16,7,5,shade,INK);E(12,15,6,4,body)
 x,y=(20,17) if peck else (17,10) if not baby else (15,11)
 if not baby:
  E(x,y-5,4,2,'b33732',INK);B(x-1,y-8,x+1,y-6,INK);B(x-1,y-7,x+1,y-5,'f05735');P(x+3,y-6,'ff7741')
  E(x+2,y+5,2,3,'d64335',INK)
 E(x,y,6,5,body,INK);B(x-5,y+1,x-1,y+3,body)
 if baby:L([(x-3,y-5),(x-2,y-7),(x,y-5)],WOOD)
 Q([(x+4,y+1),(x+8 if not peck else x+7,y+2 if not peck else y+5),(x+4,y+3)],orange,WOOD);P(x+5,y+2,sun)
 eye(x+2,y-1);B(x,y+1,x+1,y+1,'ef9368')
 L([(6,14),(7,17),(11,18),(13,16)],shade,2);L([(7,13),(10,12),(12,13)],snow)
 if kind=='rainbow':L([(5,12),(8,15),(13,15)],'85b956',2);L([(6,11),(9,13),(13,13)],sun,2)
 if kind in ['gold','diamond']:shine(5,6,snow);P(3,3,sun)
def icon(key):
 canvas(28,28)
 if key=='steal':
  hen();Q([(10,8),(12,6),(21,6),(23,8),(23,11),(19,12),(16,11),(13,12),(10,11)],'333247',INK);B(18,8,21,9,cream);B(20,8,20,9,INK);L([(12,9),(7,6),(5,6)],dark,2);B(13,14,19,15,RED)
 if key=='trap':
  L([(4,25),(4,5),(22,5),(22,24)],INK,4);L([(4,24),(4,5),(22,5),(22,24)],'b76f42',2);B(2,3,24,5,WOOD);B(3,3,23,3,HONEY)
  L([(5,8),(12,10),(21,8)],INK);B(12,7,15,11,INK);B(13,7,14,10,RED)
  Q([(7,18),(9,16),(10,12),(12,10),(16,10),(18,12),(19,16),(21,18),(21,20),(7,20)],sun,INK);B(13,20,15,22,INK);B(9,18,19,18,orange);B(12,12,13,15,cream);L([(0,12),(1,14)],RED);L([(25,13),(27,10)],RED)
 if key=='gift':
  E(14,14,9,12,WOOD,INK);E(14,14,7,10,'f1b456',INK);B(5,12,23,22,cream)
  for x,y in [(9,12),(13,11),(18,12)]:E(x,y,3,4,cream,WOOD);P(x-1,y-2,snow)
  Q([(2,13),(25,13),(22,24),(6,24)],'b97437',INK)
  for y in [14,17,20]:L([(5,y),(23,y)],'e9a756');L([(8,y+1),(12,y+1)],'945032')
  B(13,13,15,24,RED);Q([(14,13),(9,9),(8,13),(14,14),(20,11),(19,9)],'ef5039',WOOD);B(13,12,15,14,RED)
 if key=='purse':
  Q([(5,3),(12,4),(17,2),(21,4),(17,9),(23,15),(24,21),(20,25),(6,25),(2,22),(3,15),(9,9)],'cb8241',INK);E(12,17,8,6,'efb961');L([(8,12),(6,14),(5,18)],cream);B(7,7,18,9,WOOD);B(8,7,17,8,RED)
  for x,y in [(13,16),(20,20)]:E(x,y,5,5,orange,WOOD);E(x,y-1,4,4,sun);B(x-1,y-2,x+1,y,WOOD);L([(x-3,y-2),(x-1,y-4)],cream)
  shine(23,7,sun)
 if key=='mend':
  Q([(1,14),(8,5),(24,18),(19,26)],CLAY,INK);L([(4,14),(19,24)],HONEY);L([(7,10),(20,20)],WOOD);L([(5,24),(20,6)],INK,5);L([(5,23),(20,6)],HONEY,2);Q([(10,6),(15,1),(24,8),(26,13),(22,17)],'768795',INK);L([(12,5),(15,3),(23,9)],'c8d6d8');B(4,20,7,23,RED);shine(6,5,cream)
 if key=='frost':
  for w,c in [(4,'324266'),(2,'76d3e2'),(1,'e0fbfa')]:
   for i in range(6):
    a=pi*i/3;pt=lambda u,v:(14+cos(a)*u-sin(a)*v,14+sin(a)*u+cos(a)*v)
    L([pt(0,0),pt(11,0)],c,w);L([pt(9,-3),pt(6,0),pt(9,3)],c,w)
  E(14,14,3,3,snow);P(14,14,'4584bb')
 if key=='rally':
  B(4,11,23,21,INK);E(14,21,10,4,'943f31',INK);B(5,12,22,21,'ca4936');E(14,12,10,5,'d69a54',INK);E(14,11,9,4,cream,WOOD)
  for x in [6,10,14,18,22]:P(x,18-abs(x-14)//4,sun);P(x,22-abs(x-14)//4,cream)
  for x,t in [(2,11),(25,17)]:L([(x,2),(t,11)],INK,3);L([(x,2),(t,11)],HONEY);E(t,11,2,2,RED,INK)
 if key=='golden':hen('gold');shine(24,5,sun);shine(3,17,cream)
 savepic('card_'+key)
if __name__=='__main__':
 for k in ['steal','trap','gift','mend','purse','rally','frost','golden']:icon(k)
def home(tier):
 global winter
 winter=False
 canvas(100,100);start(821);E(50,73,42,8,(52,37,27,70));E(50,72,35,6,'bc7f3c');E(50,71,34,5,'edbb58')
 for _ in range(45):
  x=r(24,76);y=r(71,75);L([(x,y),(x+3,y-1)],pick(['ad6931','ffdf83','dd9443']))
 if tier>=2:
  for u in [10,74]:
   B(u,45,u+16,71,INK);B(u+1,48,u+15,69,'be7041');B(u+3,51,u+13,64,WOOD);B(u+4,52,u+12,63,sun);B(u+4,52,u+12,55,orange);B(u+8,52,u+8,63,WOOD);B(u+4,58,u+12,58,WOOD);roof(u-2,44,20,11)
   if tier==3:
    B(u+8,21,u+9,31,INK);Q([(u+8,21),(u+8,28),(u-2,25)],'db4233',WOOD);P(u+9,20,sun)
 # timber siding and dark foundation
 B(21,36,79,71,INK);B(22,37,78,69,'743d30');
 for j in range(6):
  y=40+5*j;B(23,y,77,y+3,'c57143' if j%2 else 'd38246');B(23,y,77,y,'efa955');
  for u in [28,34,63,68]:L([(u,y+2),(u+r(1,4),y+2)],'ae5839')
 for u in [22,75]:B(u,36,u+3,70,'663b32');B(u,37,u+1,68,'e2a457' if tier==0 else 'ffeab0');P(u,64,WOOD)
 # door with slatted runway
 B(39,49,61,70,INK);B(40,50,60,69,'9c5132');B(42,51,58,69,INK);B(44,53,56,68,'51343b');B(41,49,59,50,'f9c974');
 for u in [28,63]:
  B(u,47,u+9,59,'613a34');B(u+1,48,u+8,57,'ffce65');B(u+1,48,u+8,50,'ed8c3b');B(u+4,48,u+4,57,WOOD);B(u+1,52,u+8,52,WOOD);B(u-1,58,u+10,59,'784335');P(u+2,54,cream)
  if tier>0:
   B(u-2,62,u+11,66,WOOD);B(u-1,63,u+10,64,CLAY)
   for x in [u,u+4,u+8]:E(x,61,3,2,teal);E(x,59,2,2,pick(['e45952','f6bd3c','eee7cb']));P(x,59,cream)
 Q([(43,65),(57,65),(62,78),(38,78)],HONEY,WOOD)
 for j in range(4):
  y=67+j*3;B(43-j,y,57+j,y+1,'a15a39');B(43-j,y,57+j,y,'f0bb74')
 # tiled gable and painted wooden sign
 Q([(13,40),(50,16),(87,40)],'683732',INK)
 for j in range(6):
  y=18+j*4;w=3+j*6
  for i in range(4):
   cc=(['f28a4c','dc5d37','ad3e2f','742f31'] if tier<3 else ['8cb7ab','50878d','346579','2d4151'])[i];B(50-w-i,y+i,50+w+i,y+i,cc)
   for u in range(51-w-i,50+w+i,6):P(u,y+i,WOOD if tier<3 else dark)
 for side in (-1,1):
  L([(50,16),(50+side*36,39),(50+side*37,38)],INK,4);L([(50,16),(50+side*36,39),(50+side*37,38)],'ffba64',2)
 B(14,40,86,43,INK);B(15,40,85,41,'9b4a36');B(18,40,82,40,HONEY)
 if tier>=1:
  for u in (21,79):B(u-1,43,u+1,52,RED);E(u,46,3,4,'e05232',WOOD);B(u-1,45,u,47,sun);P(u,53,HONEY)
 if tier==3:
  Q([(43,26),(43,18),(47,21),(50,15),(53,21),(57,18),(57,26)],sun,WOOD);P(50,22,RED)
 else:
  E(50,24,5,5,WOOD);E(50,24,4,4,HONEY);E(50,24,2,3,cream)
 savepic('house_'+str(tier))
if __name__=='__main__':
 from farm_characters import generate
 for i in range(4):home(i)
 generate()
