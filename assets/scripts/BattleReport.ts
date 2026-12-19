import type { Enemy, TowerType } from './Types';
import { HEROES, NAMES, nameAt } from './FarmLife';
import { CONFIG } from './Config';

// Keep one completed watch plus the current one. Totals are by species, so selling or
// replacing a guard never erases work already done or transfers it to its replacement.
export function watchStats(from:number,partial=false) {
    return {from,partial,damage:HEROES.map(()=>0),loss:[0,0,0],overkill:[0,0,0] as number[]|undefined,kills:0,fallen:0,airKills:0,armorBreaks:0,
        rescuer:-1,helper:-1,assists:0,interrupts:0,decoys:0};
}
export type WatchStats=ReturnType<typeof watchStats>;
export function reports(wave=1,partial=false) {
    return {current:watchStats(wave,partial),previous:null as WatchStats|null};
}
export function finishReport(book:ReturnType<typeof reports>,wave:number) {
    if (wave%5!==0) return;
    book.previous=book.current;
    book.current=watchStats(wave+1);
}
export function validReports(book:ReturnType<typeof reports>,wave:number) {
    const count=(n:number)=>Number.isSafeInteger(n) && n>=0;
    const vector=(v:number[],n:number)=>Array.isArray(v) && v.length===n && v.every(count);
    const bird=(id:number)=>id===-1 || count(id) && id<NAMES;
    const valid=(v:WatchStats)=>!!v && count(v.from) && v.from>0 && v.from<=wave && typeof v.partial==='boolean'
        && vector(v.damage,HEROES.length) && vector(v.loss,3)
        && (v.overkill===undefined || vector(v.overkill,3)) && bird(v.rescuer) && bird(v.helper)
        && [v.kills,v.fallen,v.assists,v.interrupts,v.decoys].every(count)
        && (v.airKills===undefined || count(v.airKills)) && (v.armorBreaks===undefined || count(v.armorBreaks));
    return !!book && valid(book.current) && (book.previous===null || valid(book.previous) && book.previous.from<book.current.from);
}
export function recordHit(v:WatchStats,source:TowerType,enemy:Enemy,damage:number) {
    const slot=HEROES.indexOf(source);
    if (slot<0) return;
    v.damage[slot]+=Math.round(Math.max(0,Math.min(damage,enemy.hp)));
    if (damage>enemy.hp) {
        const lane=enemy.isAir?2:enemy.pathSide==='left'?0:1;
        (v.overkill ||= [0,0,0])[lane]+=Math.round(damage-enemy.hp);
    }
}
export function ranking(v:WatchStats) {
    return HEROES.map((type,i)=>({type,name:CONFIG.TOWERS[type].name,damage:v.damage[i]}))
        .filter(row=>row.damage>0).sort((a,b)=>b.damage-a.damage);
}
export function runInsight(v:WatchStats) {
    const air=v.airKills||0, armor=v.armorBreaks||0;
    const total=v.damage.reduce((sum,n)=>sum+n,0), top=ranking(v)[0];
    if (air>=3 && air>=Math.max(1,v.kills*.25)) return '这一局靠空军拦截守住了鸡舍。';
    if (armor>=2) return '这一局靠装备破甲拆掉了重甲前排。';
    if (top && total>0 && top.damage/total>=.6) return '这一局靠' + top.name + '的密集火力打穿了来袭兽群。';
    if (v.interrupts>=2) return '这一局靠连续打断蓄力稳住了鸡舍。';
    if (!v.loss.some(Boolean)) return '这一局靠稳健布防守住了鸡舍。';
    return '这一局靠及时补位把损失控制在了可恢复范围。';
}
export function moment(v:WatchStats) {
    if (v.rescuer>=0) return `${nameAt(v.rescuer)}带队反击，帮鸡群争取了时间`;
    if (v.helper>=0) return `鸡群援护 ${v.assists} 次  ·  最近一次来自${nameAt(v.helper)}`;
    if (v.interrupts) return `成功打断敌人蓄力 ${v.interrupts} 次`;
    return v.fallen?`本段有 ${v.fallen} 位护卫失守`:'本段没有护卫阵亡';
}
export function advice(v:WatchStats,level:number) {
    const [left,right,air]=v.loss;
    if (air && v.decoys && air>=Math.max(left,right)) return '空袭最危险：双鸮相距 230 以内可识破鹰影，也可用怒吼打断鹰王。';
    if (air && air>=Math.max(left,right)) return '空袭最危险：让两只巡空鸮的射程同时覆盖鸡舍。';
    if (left || right) {
        const lane=left===right?'两路':left>right?'左路':'右路';
        const spare=left>right?1:0;
        const excess=v.overkill?.[spare]||0;
        if (!v.loss[spare] && excess>=100 && excess>2*(v.overkill?.[1-spare]||0)) {
            return `${spare?'右':'左'}路尾刀溢出 ${excess}，可移一名远程护卫支援${lane}。`;
        }
        const rear=level>=(CONFIG.TOWERS.laser.unlock||1)?'晶光兔':'玉米仔';
        return `${lane}漏怪：路口放藤蔓蛙，后排放${rear}追击。`;
    }
    if (v.fallen && level<(CONFIG.TOWERS.bull.unlock||1)) return '护卫失守：把远程护卫移到路旁，分散站位防拆台。';
    if (v.fallen) return '护卫失守：把脆皮移到铁角牛身后，分散站位防拆台。';
    if (v.decoys) return `鹰影骗走了 ${v.decoys} 发弹丸，双鸮相距 230 以内可识破。`;
    return '鸡舍无伤。可以留些金币扩建鸡窝，或给主力喂蛋强化。';
}
