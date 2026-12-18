"""Original 32px set emblems on the workshop's four-pixel grid. Keep import UUIDs on re-draw."""
from pathlib import Path
import uuid,json
from PIL import Image, ImageDraw
out=Path(__file__).resolve().parents[1]/'assets/resources/yard'
ink='#362337';gold='#ffcd54';cream='#fff1b5';red='#db3b3a';rust='#8d3026';ice='#82eeff';blue='#206495';white='#eaffff';navy='#233b69'
def poly(p,col):d.polygon(p,col)
def rect(x,y,w,h,col):d.rectangle((x,y,x+w-1,y+h-1),col)
def oval(x,y,r,c):d.ellipse((x-r,y-r,x+r,y+r),c)
def line(p,c,w=1):d.line(p,c,w)
def gem(x,y,c,shine):
 poly([(x,y-4),(x+4,y),(x,y+5),(x-4,y)],ink);poly([(x,y-3),(x+3,y),(x,y+3),(x-3,y)],c);rect(x-1,y-1,2,2,shine)
def bell(c,shadow,light):
 oval(16,6,5,ink);oval(16,6,4,light);oval(16,6,2,ink);oval(16,26,4,ink);oval(16,26,3,c);rect(15,26,2,2,light)
 poly([(4,27),(4,22),(7,19),(8,12),(12,8),(20,8),(24,12),(25,19),(28,22),(28,27)],ink)
 poly([(5,25),(5,22),(9,19),(9,13),(12,9),(20,9),(23,13),(23,19),(27,22),(27,25)],shadow)
 poly([(7,23),(11,18),(11,12),(14,9),(19,9),(21,12),(21,19),(24,23)],c)
 rect(11,13,2,5,light);rect(13,11,3,2,light);rect(5,23,23,2,light);rect(9,22,15,1,ink)
# Royal sets: the same palette across badge, plume and bell, with a unique central motif.
sea='#1bc2a8';deep='#124b64';mint='#9bffe0';copper='#ed6727';wine='#902043';violet='#623274';honey='#df8c27'
def medal(shadow,metal,center):
 poly([(3,7),(16,1),(29,7),(28,20),(22,26),(16,31),(4,22)],ink)
 poly([(5,8),(16,3),(27,8),(26,19),(16,28),(6,20)],metal)
 poly([(7,9),(16,5),(25,9),(24,18),(16,26),(8,19)],shadow)
 poly([(8,10),(16,6),(24,10),(23,16),(16,22),(9,17)],center)
 line([(6,10),(6,8),(16,3),(21,5)],cream)
def vane(shadow,body,light):
 poly([(1,29),(8,21),(6,12),(11,6),(12,12),(16,4),(29,1),(30,9),(23,16),(29,15),(22,23),(10,25),(4,31)],ink)
 poly([(8,13),(10,9),(11,17),(17,6),(28,3),(28,9),(17,19),(26,17),(21,21),(9,24)],shadow)
 poly([(9,21),(17,7),(27,4),(21,12),(12,21),(23,18),(17,21)],body)
 line([(3,29),(25,6)],light,2);line([(6,25),(21,9)],cream)
for k in ['falcon','war','pine','plume','snow','fang','moon','howl','claw','blade','thunder','crown','sun','mane']:
 im=Image.new('RGBA',(32,32));d=ImageDraw.Draw(im)
 if k=='falcon':
  poly([(2,29),(6,20),(5,16),(8,8),(11,13),(14,6),(29,1),(27,11),(24,15),(29,14),(23,21),(17,23),(18,25),(8,26),(4,31)],ink)
  poly([(7,23),(6,17),(8,11),(10,16),(15,7),(28,3),(25,12),(18,18),(26,16),(21,21),(13,22),(16,24),(8,25)],rust)
  poly([(8,22),(7,17),(9,15),(10,18),(16,8),(27,4),(22,11),(17,15),(12,21),(21,19),(16,21)],red)
  poly([(12,15),(16,8),(26,5),(18,11)],gold);line([(4,29),(22,10)],gold,2);line([(4,28),(21,11)],cream);gem(8,24,red,cream)
 if k=='war':
  bell(red,rust,gold);rect(8,15,17,3,rust);rect(8,15,17,1,cream)
  for a in [-1,1]:
   poly([(16+3*a,16),(16+14*a,9),(16+12*a,16),(16+6*a,20)],ink)
   poly([(16+5*a,16),(16+12*a,12),(16+10*a,16),(16+6*a,19)],gold)
  gem(16,17,gold,cream)
 if k=='pine':
  poly([(1,7),(16,1),(30,7),(28,20),(16,31),(4,20)],ink);poly([(3,8),(16,3),(28,8),(26,20),(16,29),(6,20)],ice)
  poly([(5,9),(16,5),(26,9),(24,19),(16,27),(8,19)],navy);rect(15,18,3,6,gold)
  for y,r in [(19,8),(15,6),(11,4)]:
   poly([(16,y-5),(16+r,y+1),(16-r,y+1)],'#19969a');line([(16-r,y),(16,y-6),(16+r,y)],white,2)
 if k=='plume':
  poly([(3,30),(8,21),(6,13),(12,5),(13,10),(20,3),(29,2),(28,12),(22,18),(27,17),(22,23),(12,24),(5,31)],navy)
  poly([(9,22),(8,14),(11,9),(12,13),(21,5),(28,3),(26,12),(19,19),(24,19),(20,22),(12,23)],blue)
  poly([(10,21),(9,14),(11,12),(12,15),(21,6),(27,4),(23,11),(16,16),(24,12),(20,17),(14,19),(17,21)],ice)
  line([(4,29),(25,6)],white,2);line([(15,17),(16,11)],white);gem(9,23,'#4994f4',white)
 if k=='snow':
  bell('#51b8d8',blue,ice);oval(16,16,6,navy)
  for x,y in [(0,5),(4,3),(-4,3)]:line([(16-x,16-y),(16+x,16+y)],ice,2)
  rect(15,15,3,3,white);rect(6,23,18,1,white)
 if k=='fang':
  medal(deep,sea,navy)
  for side in [-1,1]:
   poly([(16+side*2,10),(16+side*9,8),(16+side*7,17),(16+side*2,23)],ink)
   poly([(16+side*3,11),(16+side*8,10),(16+side*6,17),(16+side*2,22)],mint)
   poly([(16+side*3,11),(16+side*6,10),(16+side*3,17)],white)
  gem(16,8,sea,white)
 if k=='moon':
  vane(deep,sea,mint);oval(21,9,8,ink);oval(21,9,7,mint);oval(24,7,6,deep)
  line([(24,4),(24,10)],cream);line([(21,7),(27,7)],cream);gem(8,24,sea,white)
 if k=='howl':
  bell(sea,deep,mint)
  poly([(8,11),(13,14),(19,14),(24,11),(22,19),(16,23),(10,19)],deep)
  for a in [-1,1]:line([(16+a*5,16),(16+a*2,17)],white,2)
  rect(15,19,3,2,mint);rect(9,23,14,1,white)
 if k=='claw':
  medal(wine,copper,rust)
  for x,y in [(7,18),(11,22),(16,23)]:
   poly([(x,y),(x+3,y-10),(x+10,y-14),(x+5,y-7)],ink)
   poly([(x+1,y-2),(x+4,y-10),(x+9,y-13),(x+5,y-7)],gold);line([(x+4,y-10),(x+8,y-13)],cream)
 if k=='blade':
  vane(wine,copper,gold)
  for x,y in [(16,10),(13,15),(20,17)]:line([(x,y),(x+4,y-1)],ink,2)
  line([(4,18),(14,28)],ink,5);line([(4,18),(14,28)],gold,3);gem(9,23,red,cream)
 if k=='thunder':
  bell(copper,wine,gold)
  poly([(15,8),(22,8),(18,14),(23,14),(11,26),(14,18),(9,18)],ink)
  poly([(16,9),(20,9),(16,15),(20,15),(13,23),(16,17),(11,17)],gold);line([(17,10),(13,16)],cream,2)
 if k=='crown':
  oval(16,17,14,ink);oval(16,17,12,honey);oval(16,17,10,violet)
  poly([(2,6),(11,12),(16,1),(21,12),(30,6),(25,23),(7,23)],ink)
  poly([(4,8),(12,15),(16,4),(20,15),(28,8),(24,21),(8,21)],gold)
  line([(7,17),(24,17)],honey,3);rect(8,20,17,2,cream);gem(16,15,violet,white)
  for x,y in [(4,8),(16,4),(28,8)]:oval(x,y,2,gold);rect(x-1,y-1,2,2,cream)
 if k=='sun':
  vane(violet,honey,gold)
  for dx,dy in [(0,9),(9,0),(6,6),(-6,6)]:line([(20-dx,11-dy),(20+dx,11+dy)],gold,2)
  oval(20,11,6,ink);oval(20,11,5,gold);oval(20,11,3,cream);gem(8,24,violet,white)
 if k=='mane':
  bell(gold,honey,cream)
  for a in [-1,1]:
   poly([(16+8*a,8),(16+14*a,12),(16+11*a,13),(16+15*a,18),(16+12*a,23),(16+6*a,19)],ink)
   poly([(16+8*a,10),(16+11*a,12),(16+9*a,13),(16+13*a,18),(16+11*a,21),(16+7*a,18)],gold)
  oval(16,16,7,violet);gem(16,16,gold,white);rect(7,23,19,1,white)
 key='gear_'+k;im.resize((128,128),Image.Resampling.NEAREST).save(out/(key+'.png'))
 meta=out/(key+'.png.meta')
 if not meta.exists():
  t=(out/'gear_wheat.png.meta').read_text('utf-8-sig');meta.write_text(t.replace(json.loads(t)['uuid'],str(uuid.uuid4())).replace('gear_wheat',key),encoding='utf8')
