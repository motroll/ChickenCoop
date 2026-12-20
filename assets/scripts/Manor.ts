import type { Sim } from './Sim';
import { farmAccess, UNLOCK } from './Rookie';

// Stable IDs: 0 is an empty layer; each palette has twelve consecutive designs.
export const STYLES=['田园牧歌','蓝莓小镇','雪松灯会','桃溪花朝','金穗丰年'];
export const PARTS=['雏菊花圃','卵石小径','睡莲池','蔬菜畦','小谷仓','风车坊','果树','许愿井','双盏灯','木篱笆','稻草人','迎客牌'];
export const LAYERS=['地面','建筑','摆件'];
// 金穗丰年主题的迎客牌，作为丰收节领取后的庄园纪念。
export const FESTIVAL_DECOR=60;
export const PLOTS=[[-550,184],[-270,187],[-145,199],[-24,185],[99,188],[296,185],[-223,-147],[-103,-147],[17,-147]];
const prices=[0,12,30,16,0,45,20,30,20,0,16,12];
// One lamp and one decoy can influence a run. Extra copies are cosmetic.
// Fixed plot order makes a layout deterministic even when dragging a piece back.
export function watchPlan(decor:number[]) {
    const find=(kind:number)=>PLOTS.findIndex((_,i)=>design(decor[i*3+2])===kind);
    const lamp=find(8),decoy=find(10);
    return (lamp>=6?1:0)+(decoy<0?0:PLOTS[decoy][0]<-100?2:4);
}
export function watchLabel(plan=0){
    return ['巡中路','守入口','守鸡窝'][plan>>1]+' · '+(plan&1?'南灯北照':'北灯南照');
}
export const design=(id:number)=>(id-1)%12;
export const style=(id:number)=>Math.floor((id-1)/12);
export const layer=(id:number)=>Math.floor(design(id)/4);
export const part=(theme:number,tab:number,n:number)=>1+theme*12+tab*4+n;
export const price=(id:number)=>prices[design(id)]+[0,12,25,25,25][style(id)];
export function newManor() {return {owned:[] as number[],decor:Array<number>(PLOTS.length*3).fill(0)};}
export function grantFestivalMemorial(s:Sim) {
    const m=s.manor;
    if(!m.owned.includes(FESTIVAL_DECOR))m.owned.push(FESTIVAL_DECOR);
    if(m.decor.includes(FESTIVAL_DECOR))return true;
    const slot=Array.from({length:PLOTS.length},(_,i)=>i).find(i=>!m.decor[i*3+2]);
    if(slot===undefined)return false;
    m.decor[slot*3+2]=FESTIVAL_DECOR;
    return true;
}
export type Manor=ReturnType<typeof newManor>;
export type Layout={decor:number[];skin:number};
const validId=(id:number)=>Number.isInteger(id) && id>0 && id<=STYLES.length*12;
export function validLayout(a:number[]) {
    return Array.isArray(a) && a.length===PLOTS.length*3 && Array.from(a).every((id,i)=>id===0 || (validId(id) && layer(id)===i%3));
}
function free(id:number,houses:number) {
    return price(id)===0 || (style(id)>=2 && !!(houses & (1<<(style(id)-2))));
}
export function validManor(m:Manor,houses:number) {
    return !!m && Array.isArray(m.owned) && m.owned.length<=STYLES.length*12 && m.owned.every(validId)
        && new Set(m.owned).size===m.owned.length && validLayout(m.decor)
        && m.decor.every(id=>!id || free(id,houses) || m.owned.includes(id));
}
export function cost(s:Sim,id:number) {
    return !id || free(id,s.pass.houses) || s.manor.owned.includes(id) ? 0 : price(id);
}
export function quote(s:Sim,d:Layout) {
    const buys=Array.from(new Set(d.decor)).filter(id=>cost(s,id)>0);
    return {buys,total:buys.reduce((a,id)=>a+cost(s,id),0)};
}
export function access(s:Sim) {
    return farmAccess(s)<UNLOCK.workshop ? `农场 Lv.${UNLOCK.workshop} 开放庄园布置` : !s.arranging ? '请在备战时布置庄园' : '';
}
export function applyLayout(s:Sim,d:Layout,save:()=>boolean) {
    const reason=access(s);if (reason) return reason;
    if (!d || !validLayout(d.decor) || !Number.isInteger(d.skin) || d.skin<0 || d.skin>3 ||
        (d.skin && !(s.pass.houses & (1<<(d.skin-1))))) return '布置方案或鸡舍外观无效';
    const {buys,total}=quote(s,d);
    if (total>s.gold) return `还差 ${total-s.gold}G`;
    const before=s.manor,skin=s.pass.skin,gold=s.gold;
    s.manor={decor:d.decor.slice(),owned:before.owned.concat(buys)};
    s.pass.skin=d.skin;s.gold-=total;
    try { if (save()) return ''; } catch { /* Restore the previous layout on a storage exception. */ }
    s.manor=before;s.pass.skin=skin;s.gold=gold;
    return '保存失败，未扣金币';
}
// Local design suggestions do not touch combat RNG or grant unowned house skins.
export function practiceLayout(s:Sim,slot:number) {
    return arrange(s,slot+1,slot-1,slot);
}
export function arrange(s:Sim,theme:number,version:number,skin:number):Layout {
    const decor=newManor().decor;
    const choose=(plot:number,tab:number,k:number)=>{ decor[plot*3+tab]=part(theme,tab,k); };
    const n=version%3;
    if (theme===0 && n===0) {
        for (const i of [0,1,4,5,6,8]) choose(i,0,0);
        for (const i of [1,5]) choose(i,1,0);
        for (const i of [0,4,6,8]) choose(i,2,1);
    } else {
        // Keep ponds clear, and use low pieces between the coop and the back fence.
        // Each tuple is a plot, ground, building and ornament; -1 leaves that layer open.
        const plans=[
            [[0,0,2,-1],[1,1,1,-1],[2,0,-1,1],[3,2,-1,-1],[4,0,2,-1],[5,1,3,-1],
             [6,0,-1,0],[7,1,-1,-1],[8,0,-1,0]],
            [[0,3,-1,2],[1,0,2,-1],[2,1,0,-1],[3,0,-1,3],[4,0,2,-1],[5,3,-1,2],
             [6,3,-1,1],[7,2,-1,-1],[8,3,-1,1]],
            [[0,1,0,-1],[1,2,-1,-1],[2,0,2,-1],[3,1,-1,0],[4,1,1,-1],[5,0,-1,3],
             [6,1,3,-1],[7,0,-1,1],[8,1,0,0]],
        ];
        for(const [plot,ground,building,item] of plans[n]) {
            choose(plot,0,ground);
            if (building>=0) choose(plot,1,building);
            if (item>=0) choose(plot,2,item);
        }
    }
    if (theme>=2 && (s.pass.houses & (1<<(theme-2)))) skin=theme-1;
    return {decor,skin};
}
