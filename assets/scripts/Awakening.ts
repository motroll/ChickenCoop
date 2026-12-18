import type { Sim } from './Sim';
import type { Enemy, Tower, TowerType } from './Types';
import { CONFIG, ACTION_TIME } from './Config';
import { distSq } from './Utils';
import { flagUp, FLAG_RADIUS, hasVeil, VEIL_RANGE } from './NightWatch';
import { forkFor } from './Trails';
import { isKing } from './BeastKings';
import { Sfx } from './Sfx';

export const CHARGE_TIME=16, RECOVERY=3.2, RESIST_WAVE=16;
export const AWAKEN:Record<TowerType,{name:string;hint:string;color:string;hits:number;gap:number;scale:number;radius:number}>={
    laser:{name:'星陨连射',hint:'五连发，目标倒下后追击下一只',color:'#ff99dd',hits:5,gap:.15,scale:2.4,radius:0},
    tesla:{name:'雷暴领域',hint:'雷云留在原地，连续落雷四次',color:'#c1a1ff',hits:4,gap:.55,scale:1.15,radius:96},
    frost:{name:'极寒风暴',hint:'冰冻一片敌人，可打断狼王召援',color:'#82f5ff',hits:1,gap:0,scale:2.1,radius:133},
    bull:{name:'大地震裂',hint:'震退地兽并破甲，可打断虎王',color:'#ffad61',hits:1,gap:0,scale:1.85,radius:117},
    fox:{name:'凤凰焚天',hint:'沿目标所在道路持续灼烧五次',color:'#ff7046',hits:5,gap:.55,scale:.48,radius:106},
    popcorn:{name:'爆米花雨',hint:'向地面敌群抛射三轮爆米花',color:'#ffdd69',hits:3,gap:.35,scale:2.1,radius:102},
    slingshot:{name:'苍穹猎杀',hint:'一次锁定最多五只飞禽',color:'#a8daff',hits:1,gap:0,scale:3.4,radius:0},
    trap:{name:'荆棘牢笼',hint:'缠住一片地兽，阻止其移动',color:'#b6ed67',hits:1,gap:0,scale:2.5,radius:112},
};
export interface Volley {
    x:number;y:number;target:number;power:number;elapsed:number;fired:number;
    side:'left'|'right';fork:boolean;
}
export interface SpellFlash {type:TowerType;x:number;y:number;tx:number;ty:number;age:number;blocked:boolean}
export function validAwake(t:Tower,next:number) {
    if (t.charge===undefined && t.manual===undefined && t.volley===undefined) return true;
    if (t.level!==5 || (t.manual!==undefined && typeof t.manual!=='boolean') ||
        (t.charge!==undefined && (!Number.isFinite(t.charge) || t.charge<0 || t.charge>100))) return false;
    const v=t.volley;
    if (v===undefined) return true;
    const def=AWAKEN[t.type];
    return !!v && !!def && Number.isFinite(v.x) && Number.isFinite(v.y) && Number.isSafeInteger(v.target) && v.target>0 && v.target<next &&
        Number.isSafeInteger(v.power) && v.power>0 && v.power<1e7 && Number.isFinite(v.elapsed) && v.elapsed>=0 && v.elapsed<RECOVERY &&
        (v.side==='left'||v.side==='right') && typeof v.fork==='boolean' && Number.isInteger(v.fired) && v.fired>=1 && v.fired<=def.hits &&
        (v.fired-1)*def.gap<=v.elapsed+.00001 && (v.fired===def.hits || v.elapsed<v.fired*def.gap);
}
export function charge(t:Tower,amount:number) {
    if (t.level===5 && !t.volley) t.charge=Math.min(100,(t.charge||0)+amount);
}
export function warded(s:Sim,e:Enemy) {
    return s.wave>=RESIST_WAVE && !!e.resolve && !e.fractured && s.book.lamp<=0;
}
function visible(s:Sim,t:Tower,e:Enemy) {
    if (e.dead || (e.role==='siege' && e.dig) || !(e.isAir?t.canTargetAir:t.canTargetGround)) return false;
    if (hasVeil(s) && distSq(e,t)>VEIL_RANGE**2 && s.enemies.some(f=>flagUp(s,f) && distSq(f,e)<=FLAG_RADIUS**2)) return false;
    return true;
}
function priority(s:Sim,e:Enemy) {
    return (e.windup?1e8:0)+(e.kind.endsWith('_boss')||isKing(e)?1e7:e.affix?1e6:0)-distSq(e,CONFIG.COOP_POS)-(warded(s,e)?1e9:0);
}
function targets(s:Sim,t:Tower) {
    const reach=s.rangeFor(t)**2;
    return s.enemies.filter(e=>distSq(e,t)<reach && visible(s,t,e)).sort((a,b)=>priority(s,b)-priority(s,a));
}
export function roadPoints(s:Sim,v:Volley) {
    const path=(v.fork && forkFor(s.region.trails,v.side)?.path) || s.region.routes[v.side==='left'?0:1];
    let best=Infinity,along=0,length=0;
    const lengths=[0];
    for(let i=1;i<path.length;i++) {
        const a=path[i-1],b=path[i],ux=b.x-a.x,uy=b.y-a.y,len=Math.hypot(ux,uy)||1;
        const f=Math.min(1,Math.max(0,((v.x-a.x)*ux+(v.y-a.y)*uy)/(len*len)));
        const x=a.x+ux*f,y=a.y+uy*f,d=(x-v.x)**2+(y-v.y)**2;
        if (d<best) {best=d;along=length+f*len;}
        length+=len;lengths.push(length);
    }
    // A diving bird can be far off the ground route. Centre its fire on the strike instead.
    if (best>45**2) return [-76,-38,0,38,76].map(dx=>({x:v.x+dx,y:v.y}));
    return [-76,-38,0,38,76].map(d=>{
        const pos=Math.min(length,Math.max(0,along+d));
        let i=1;while(i<path.length-1 && lengths[i]<pos)i++;
        const a=path[i-1],b=path[i],f=(pos-lengths[i-1])/(lengths[i]-lengths[i-1]);
        return {x:a.x+(b.x-a.x)*f,y:a.y+(b.y-a.y)*f};
    });
}
function strike(s:Sim,t:Tower,v:Volley) {
    const type=t.type,def=AWAKEN[type];v.fired++;
    const fire=type==='fox'?roadPoints(s,v):null;
    let victims:Enemy[];
    if (type==='laser' || type==='slingshot') {
        const list=targets(s,t);
        if (type==='laser') {
            const lock=list.find(e=>e.id===v.target)||list[0];victims=lock?[lock]:[];
            if (lock) {v.x=lock.x;v.y=lock.y;v.target=lock.id;}
        } else victims=list.slice(0,5);
    } else victims=s.enemies.filter(e=>visible(s,t,e) && (fire?fire.some(p=>distSq(e,p)<54**2):distSq(e,v)<=def.radius**2));
    const flash=(x:number,y:number,blocked:boolean)=>{
        if (s.spells.length>=18) s.spells.shift();
        s.spells.push({type,x:t.x,y:t.y+17,tx:x,ty:y,age:0,blocked});
    };
    if (def.radius) flash(v.x,v.y,false);
    for (const e of victims) {
        const resist=warded(s,e) && e.resolve.id!==t.id;
        if (!def.radius) flash(e.x,e.y+(e.isAir?12:0),resist);
        if (!resist) {
            if (type==='frost' && !e.thaw) {e.frozen=Math.max(e.frozen||0,1.65);e.thaw=4;}
            if (type==='trap') e.stunTimer=Math.max(e.stunTimer,3.4);
            if (type==='bull') e.fractured=Math.max(e.fractured||0,5);
            if (s.wave>=RESIST_WAVE && (e.affix || e.kind.endsWith('_boss') || isKing(e))) e.resolve={id:t.id,left:5};
        }
        const damage=Math.max(1,Math.round(v.power*def.scale*(resist?.45:1)));
        s.applyDamage(e,damage,type==='fox',false,type);
        if (type==='bull' && !resist && !e.dead) {
            const force=isKing(e)||e.kind.endsWith('_boss')?65:190;
            e.knockbackVx=-Math.cos(e.angle)*force;e.knockbackVy=-Math.sin(e.angle)*force;
        }
    }
}
export function castAwake(s:Sim,t:Tower,automatic=false):string {
    if (!s.towers.includes(t) || t.level!==5) return '护卫升至 5 级解锁';
    if (s.regrouping || s.awaitingReward || s.coopHp<=0 || (s.waveState!=='spawning' && s.waveState!=='fighting')) return '开战后可释放';
    if (t.dazed) return '眩晕中';
    if ((t.charge||0)<100) return '攻击或受击积攒能量';
    if (s.towers.some(p=>p.volley)) return '等待队友施放结束';
    const list=targets(s,t),target=list[0];
    if (!target) return t.type==='slingshot'?'射程内没有飞禽':'射程内没有可攻击的目标';
    if (automatic && (t.manual || warded(s,target) || (list.length<3 && !target.windup && !target.affix && !isKing(target) && !target.kind.endsWith('_boss') && !s.threatened))) return '等待强敌或敌群';
    const def=AWAKEN[t.type];
    t.charge=0;t.recoilTimer=ACTION_TIME.guard;t.angle=Math.atan2(target.y-t.y,target.x-t.x);
    t.volley={x:target.x,y:target.y,target:target.id,elapsed:0,fired:0,power:s.damageFor(t),side:target.pathSide,fork:!!target.fork};
    s.addFloatText(def.name,t.x,t.y+57,def.color,18);Sfx.playTone(523,.18,'triangle',.085,1047);
    strike(s,t,t.volley);return '';
}
export function tickAwake(s:Sim,dt:number) {
    for(const t of s.towers) if (t.volley) {
        const v=t.volley,def=AWAKEN[t.type];v.elapsed+=dt;
        while (v.fired<def.hits && v.elapsed>=def.gap*v.fired) strike(s,t,v);
        if (v.elapsed>=RECOVERY) delete t.volley;
        return;
    }
    for (const t of s.towers) if (!t.manual && t.charge===100 && !t.dazed && !castAwake(s,t,true)) return;
}
