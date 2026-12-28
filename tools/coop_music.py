"""田埂晨风 — original instrumental. Run python tools/coop_music.py [ffmpeg]."""
from pathlib import Path
import sys,subprocess
import numpy as np
out=Path(__file__).resolve().parents[1]/'assets/resources/music'
out.mkdir(exist_ok=True,parents=True)
sr=44100
beat=60/96
bar=beat*4
r=np.random.default_rng(810)
# D major: upper strings move by step over the walking bass.
voicings={
 'D':(38,57,62,66,69),'Bm':(35,54,59,62,69),'G':(31,55,59,62,69),
 'A':(33,57,61,64,71),'F#m':(42,57,61,66,69),'Em':(40,55,59,62,66),
 'D/F#':(42,57,62,66,69),'G6':(43,55,59,64,67),'As':(33,55,59,62,64)}
changes='D D/F# G A Bm F#m Em A D Bm G A Em D/F# G6 As Bm F#m G D/F# Em Bm G6 A D D/F# G A Bm Em As A'.split()
# Phrases are written in eighths. Dots let the previous note ring; hyphens rest.
phrases='''--356.53 2..1--23 5.3.2.1. 2...--12 3.56.5.3 2..3-1.6 5.32.1.2 2...----
--356.58 6..5-3.2 1.23.5.6 5..2--23 4.6.5.42 3...1.23 5.3.2.1. 2...----
6.8.9.86 5..3-2.3 4.56.5.3 2..1---- 2.34.6.5 3..2-1.3 4.3.2.1. 2...-235
8..65.32 3...--12 3.5.6.85 2..3-5.2 3.21.6.5 4..2-1.2 2...1.2. 2....---'''.split()
assert len(phrases)==len(changes)==32 and all(len(x)==8 for x in phrases)
scale=[0,62,64,66,67,69,71,73,74,76]
N=round(sr*bar*32)
mix=np.zeros((N,2))
def put(at,a,pan):
    i=round(at*sr)%N
    for ch,g in enumerate([np.sqrt(.5-pan*.5),np.sqrt(.5+pan*.5)]):
        n=min(len(a),N-i);mix[i:i+n,ch]+=a[:n]*g
        if n<len(a):mix[:len(a)-n,ch]+=a[n:]*g

def note(at,midi,dur,gain,voice,pan):
    t=np.arange(round(dur*sr))/sr
    f=440*2**((midi-69+r.normal(0,.018))/12)
    p=2*np.pi*f*t
    if voice=='bass':
        a=sum(h*np.sin(p*k)*np.exp(-(2.6+k*.7)*t)
              for k,h in enumerate([1,.45,.22,.10,.05],1))
        attack=.010
    elif voice=='wood':
        a=np.sin(p)*np.exp(-3.1*t)+.24*np.sin(3.98*p)*np.exp(-15*t)+.055*np.sin(9.3*p)*np.exp(-32*t);attack=.005
    elif voice=='keys':
        # 整数谐波各带衰减 = 电钢/拨弦质感，基频不再一家独大
        harm=[(1,1.0,2.0),(2,.55,3.1),(3,.30,4.4),(4,.16,6.0),(5,.09,8.0)]
        a=sum(h*np.sin(p*k*(1+2e-4*k*k))*np.exp(-d*t) for k,h,d in harm)
        a+=.08*np.sin(p*1.0035)*np.exp(-1.7*t)   # 失谐，去死板
        attack=.006
    else:
        a=sum((np.sin(p*k*(1+k*k*.000034))*.78+np.sin(p*k*.9989)*.22)*g*np.exp(-(2.9+k*1.6)*t) for k,g in enumerate([0,1,.49,.4,.12,.17,.08,.035]) if k)
        z=r.normal(0,1,len(t))
        a+=z*.037*np.exp(-125*t)
        a+=(z-np.roll(z,2))*.40*np.exp(-38*t)   # 拨弦指擦/弦噪：补 4kHz+ 空气层
        attack=.003
    a*=np.minimum(1,t/attack)*np.minimum(1,(dur-t)/min(.105,dur*.4))*gain*r.uniform(.92,1.06)
    put(at,a,pan)

def brush(at,down,level):
    t=np.arange(round(.24*sr))/sr
    z=r.normal(0,1,len(t))
    if down:a=(np.sin(2*np.pi*(62*t+1.2*(1-np.exp(-38*t))))+.07*z)*np.exp(-23*t)
    else:a=(z-np.roll(z,1))*np.exp(-31*t)*.25
    put(at,a*level*np.minimum(1,t/.004)*np.minimum(1,(.24-t)/.02),-.06 if down else .35)

for i,(name,tune) in enumerate(zip(changes,phrases)):
    low,*ch=voicings[name]; at=i*bar; mid=16<=i<24
    def off(j):return at+(j*.5+.038*(j%2))*beat+r.uniform(-.009,.009)
    for j,index in enumerate([0,2,1,3,1,2,0,2] if i%2==0 else [0,1,3,2,0,3,1,2]):
        if j==7 and i%4==3:continue
        note(off(j),ch[index],.94,.116 if j%4==0 else .079,'nylon',-.36)
    for j in [0,4]:
        note(off(j),low if not j or i%2 else low+7,1.05,.21 if not j else .138,'bass',0)
        if 3<i<30:brush(off(j),True,.098)
    if 4<=i<30:
        for j in [1,3,5,7]:brush(off(j),False,.036 if j!=3 else .052)
        if i%4!=3:
            for j in [2,6]:
                for k,n in enumerate(ch[1:]):note(off(j)+.016*k,n,.48,.051,'nylon',.52)
    for j,c in enumerate(tune):
        if not c.isdigit():continue
        span=1
        while j+span<8 and tune[j+span]=='.':span+=1
        when=off(j); pitch=scale[int(c)]
        note(when,pitch,beat*(.5*span+.47),.157 if span==1 else .196,'wood' if mid or i in [6,7,14,15] else 'keys',.14)
        if i>=24 and j in [0,4]:note(when+.018,pitch+12,.69,.038,'wood',-.18)
    if i%4==3:
        for j,n in enumerate([ch[0],ch[1],ch[3]]):note(off(5+j),n,.72,.075,'nylon',.46)
# Circular early reflections and soft tail keep the loop continuous.
wet=mix.copy()
# wow & flutter：0.55Hz 慢摆 + 6.3Hz 微颤，幅度仅几个样本
ta=np.arange(len(wet))/sr
depth=sr*(.00045*np.sin(2*np.pi*.55*ta)+.00009*np.sin(2*np.pi*6.3*ta))
wet=wet[np.clip(np.arange(len(wet))-depth,0,len(wet)-1).astype(int)]
for ms in [23,37,57,89,126,170,214,287,364,431,535,673,814]:
    wet+=np.roll(mix[:,::-1],round(sr*ms/1000),axis=0)*(.092*np.exp(-ms/310))
wet=np.tanh(1.65*wet); wet*=.68/np.abs(wet).max()
for name,track in [('coop_theme',wet),('coop_song',np.vstack([wet[:round(15*bar*sr)],wet[0:round(1.6*bar*sr)]]))]:
    if name=='coop_song':
        track[:2000]*=np.linspace(0,1,2000)[:,None];track[-2*sr:]*=np.linspace(1,0,2*sr)[:,None]**2
    subprocess.run([sys.argv[1] if len(sys.argv)>1 else 'ffmpeg','-v','error','-y','-f','f32le','-ar',str(sr),'-ac','2','-i','pipe:0','-codec:a','libmp3lame','-b:a','160k','-metadata','title=田埂晨风',str(out/(name+'.mp3'))],input=track.astype('<f4').tobytes(),check=True)
    print(name,len(track)/sr, np.max(np.abs(track)),np.sqrt(np.mean(track**2)))
