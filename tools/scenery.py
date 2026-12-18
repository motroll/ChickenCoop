"""Small hand-pixelled yard vignettes. Re-run with Python and Pillow; retain Cocos IDs."""
from pathlib import Path
from PIL import Image,ImageDraw
import math,uuid,json
out=Path(__file__).resolve().parents[1]/'assets/resources/yard'
ink='#432739';wood='#87432d';gold='#ffcc47';white='#fff6c7';leaf='#529542';dark='#1e5440'
def rect(x,y,w,h,c): d.rectangle((x,y,x+w-1,y+h-1),c)
def oval(x,y,a,b,c): d.ellipse((x-a,y-b,x+a,y+b),c)
def poly(p,c):d.polygon(p,c)
def line(p,c,w=1):d.line(p,c,w)
def flower(x,y,r):
 rect(x-1,y,3,51-y,dark);rect(x,y,1,49-y,'#99bc42')
 for side in (1,-1):
  u=y+r+side*3+3;poly([(x,u),(x+side*9,u-6),(x+side*8,u),(x,u+3)],dark);line([(x,u+1),(x+side*7,u-4)],'#91c741',2)
 for a in range(8):
  b=a*math.pi/4;px=round(x+math.cos(b)*r*.74);py=round(y+math.sin(b)*r*.74)
  oval(px,py,r//3+1,r//3+1,wood);oval(px,py-1,r//3,r//3,gold);rect(px-1,py-2,2,2,white)
 oval(x,y,r//2,r//2,wood);oval(x,y,r//2-1,r//2-1,'#a95323');rect(x-2,y-2,2,2,'#ffad36');rect(x+1,y,2,2,ink)
def fence():
 for y in [42,49]:
  rect(7,y,82,5,ink);rect(8,y+1,80,3,wood);rect(9,y+1,78,1,'#eda85d')
 for x in range(10,89,14):
  poly([(x-3,55),(x-3,40),(x,37),(x+3,40),(x+3,55)],ink);rect(x-2,40,5,14,'#ae5732');rect(x-2,40,2,13,'#ffd182');rect(x-1,43,2,2,ink)
for i in range(1,5):
 im=Image.new('RGBA',(96,64));d=ImageDraw.Draw(im);oval(48,53,46,9,(49,35,42,90));oval(47,51,43,8,dark);oval(48,49,42,7,leaf)
 if i==1:
  for x,y,r in [(14,30,7),(31,20,10),(50,12,10),(67,24,8),(82,31,6)]:flower(x,y,r)
  fence()
 elif i==2:
  for y,a,b,col in [(42,46,18,ink),(41,45,17,'#c58150'),(40,44,16,'#ffd592'),(40,41,14,'#245474'),(41,40,13,'#278da3'),(44,35,9,'#45c0ba')]:oval(48,y,a,b,col)
  for x,y in [(12,40),(77,45),(34,50),(59,33),(40,29)]:rect(x,y,9,1,'#adf4cc')
  for x,y in [(20,33),(73,37),(29,40)]:
   oval(x,y,9,4,dark);oval(x,y-1,8,3,'#83c73d');rect(x,y-2,7,1,'#dbef68')
   for a in [-5,0,5]:poly([(x,y-2),(x+a-3,y-7),(x+a,y-12+(2 if a else 0)),(x+a+3,y-7)],'#b93259');poly([(x,y-3),(x+a-2,y-7),(x+a,y-10),(x+a+2,y-7)],'#ffb2ae')
   rect(x-2,y-5,5,2,white)
  for x,y,v in [(44,37,1),(62,46,-1)]:
   poly([(x-v*4,y),(x-v*9,y+3),(x-v*9,y-3)],'#ff8045');oval(x,y,5,2,white);rect(x-2,y-2,3,4,'#f4512f');rect(x+v*3,y-1,1,1,ink)
  for x,y in [(6,36),(11,31),(86,33),(90,38)]:rect(x,y-16,2,17,dark);rect(x-1,y-21,4,8,wood);rect(x,y-20,1,6,'#fcaa49')
 elif i==3:
  for x in list(range(7,33,4))+list(range(66,91,4)):
   y=30+x%7;rect(x,y,2,50-y,wood);line([(x,y+12),(x-4,y+6)],gold,2);oval(x,y,2,5,wood);oval(x,y-1,1,4,gold)
  poly([(30,54),(36,22),(60,22),(66,54)],ink);poly([(33,52),(38,22),(58,22),(63,52)],'#ffda93');rect(53,28,6,24,'#d68747');rect(43,39,10,14,wood);rect(45,40,2,11,'#ed9056');rect(50,44,2,2,gold)
  poly([(29,25),(48,8),(67,25)],ink);poly([(33,23),(48,11),(63,23)],'#c54629');line([(36,22),(48,12)],'#ff9953',2)
  for u,v in [(1,-1),(-1,1),(1,1),(-1,-1)]:
   pts=lambda a,b:(48+a*u-b*v,26+a*v+b*u)
   line([pts(0,0),pts(19,0)],ink,3);poly([pts(6,0),pts(17,0),pts(17,5),pts(6,5)],ink);poly([pts(7,1),pts(16,1),pts(16,4),pts(7,4)],white)
   for a in [10,14]:line([pts(a,1),pts(a,4)],'#c78049')
  oval(48,26,5,5,ink);oval(48,26,3,3,gold);rect(47,24,2,2,white)
 else:
  for x in (15,79):
   rect(x,12,3,40,ink);rect(x+1,12,1,39,gold);oval(x+1,11,3,3,wood);oval(x+1,10,2,2,gold)
   poly([(x-5,15),(x+8,15),(x+8,38),(x+1,33),(x-5,38)],ink);poly([(x-4,16),(x+7,16),(x+7,36),(x+1,31),(x-4,36)],'#bb3438');rect(x-3,18,10,2,gold);oval(x+1,26,3,3,gold)
  for y,w in [(49,48),(44,40),(39,32)]:rect(48-w//2,y,w,7,ink);rect(49-w//2,y+1,w-2,4,'#77677c');rect(49-w//2,y+1,w-3,2,'#e8ceb2')
  for scale,col in [(1,ink),(.88,'#c6782e'),(.76,gold)]:
   poly([(48+round(x*scale),25+round(y*scale)) for x,y in [(-17,-18),(-7,-12),(7,-12),(17,-18),(15,-3),(19,2),(9,9),(0,17),(-9,9),(-19,2),(-15,-3)]],col)
  for side in [-1,1]:
   line([(48+side*11,22),(48+side*4,25)],ink,3);line([(48+side*12,28),(48+side*2,35)],white,3)
  oval(48,31,4,2,ink);poly([(40,12),(38,3),(45,7),(48,1),(51,7),(58,3),(56,12)],wood);rect(41,9,15,2,gold);rect(47,6,3,5,'#fff3aa')
 for x,y in [(8,51),(85,54),(71,57),(21,56)]:
  line([(x-3,y-4),(x,y),(x+3,y-5)],dark,2);rect(x,y-4,2,4,'#a4ce42');rect(x-2,y-5,3,2,white)
 k='scenery_'+str(i);im.save(out/(k+'.png'));meta=out/(k+'.png.meta')
 if not meta.exists():
  t=(out/'market_crate.png.meta').read_text('utf-8-sig');meta.write_text(t.replace(json.loads(t)['uuid'],str(uuid.uuid4())).replace('market_crate',k),encoding='utf8')
