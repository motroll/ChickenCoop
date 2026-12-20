import type { ArenaAction, ArenaOrder } from './Arena';
import { END, replay } from './Sneak';
// 同一份结算规则供本机练习场和邻里服务使用，只依赖标准 JS。
export const dayKey = (now: number) => Math.floor((now + 8 * 3600000) / 86400000);
export type FarmAction = 'farmGold'|'farmForge'|'farmHatch';
export type Action = FarmAction | ArenaAction | 'steal' | 'trap' | 'gift' | 'take' | 'revenge' | 'like' | 'aid' | 'raid';
export type Social = Exclude<Action, 'raid'|ArenaAction|FarmAction>;
export interface Watchmate {from:string;kind:number;level:number;}
export interface Incident {
    aid?:Watchmate;
    thief:string; at:number; revision:number; trap:boolean; watch:number; trail?:string;
}
export function freshSeconds(me:Yard,id:string,now:number) {
    const event=me.incidents?.find(e=>e.thief===id);
    if(!event || now<event.at || !me.tracks?.includes(id))return 0;
    const midnight=(me.day+1)*86400-8*3600;
    return Math.max(0,Math.min(midnight,event.at+1800)-now);
}
export interface Yard {
    champion?:number;
    aid?:Watchmate; likes?:number; stops?:number; heists?:number; harvest?:number; festivalPaid?:boolean;
    incidents?:Incident[];
    id: string; name: string; hens: number; watch?: number; rice: number; trap: boolean;
    day: number; losses: number; tracks?: string[]; visited: string[]; logs: string[]; revision: number;
}
export type Neighbor = Pick<Yard, 'champion' | 'id' | 'name' | 'hens' | 'trap' | 'losses' | 'revision' | 'watch' | 'aid' | 'likes' | 'stops' | 'heists' | 'harvest'>;
export interface Move { arena?:ArenaOrder; action: Action; target: string; revision: number; seq: number; trail?: string; hot?:boolean; }
export interface Result { ok: boolean; text: string; }
export function yard(id: string, name: string, day: number): Yard {
    return { id, name, hens: 3, rice: 30, trap: false, day, losses: 0, visited: [], logs: [], revision: 0 };
}
export function newDay(y: Yard, day: number): void {
    if (day <= y.day) return;
    if(villageWeek(y.day)!==villageWeek(day)) {
        y.likes=y.stops=y.heists=y.harvest=0;
        delete y.festivalPaid;
    }
    delete y.aid;
    y.day = day;
    y.visited = [];
    y.tracks = [];
    delete y.incidents;
    y.losses = 0;
    y.rice += 10;
    if (y.hens < 5) y.hens++;
    y.revision++;
}
export function neighbor(y: Yard): Neighbor {
    const { id, name, hens, trap, losses, revision } = y;
    return { id, name, hens, trap, losses, revision, aid:y.aid, likes:y.likes, stops:y.stops, heists:y.heists, harvest:y.harvest, ...(y.watch?{watch:y.watch}:{}) };
}
export function odds(guarded: boolean, revenge = false, hot=false) {
    return { chance: (guarded ? 20 : 60) + (revenge ? (hot ? 30 : 15) : 0), cost: guarded ? 16 : 8 };
}
export function blocked(me: Yard, action: Action, other?: Neighbor): string {
    if (action === 'take') return me.hens < 2 ? '鸡栏至少保留一只鸡' : '';
    if (action === 'trap') return me.trap ? '逮贼卡已布置，等下一位来客' : '';
    if (!other || other.id === me.id) return '请选择其他鸡舍';
    if(action==='like')return me.visited.includes('like:'+other.id)?'今天已经点过赞了':
        me.visited.filter(k=>k.startsWith('like:')).length>=3?'今天的 3 次点赞已用完':'';
    if(action==='aid')return other.aid?'这家已有援卫':me.visited.includes('aid')?'今天已派过援卫':
        me.visited.includes(other.id)?'今天潜入过这家，明天再来帮忙':'';
    if(action==='steal' && other.aid?.from===me.id)return '正在帮这家守夜，不能潜入';
    if (action === 'gift') return me.visited.includes('gift:' + other.id) ? '今天已给这位邻居送过礼' : '';
    if (action === 'revenge' && !me.tracks?.includes(other.id)) return '脚印已失效，请刷新鸡栏';
    if (action !== 'steal' && action !== 'revenge') return '没有这个操作';
    if (action === 'steal' && me.visited.includes(other.id)) return '今天已去这家偷过鸡';
    if (other.hens <= 1 || other.losses >= 2) return '这家鸡舍正在保护中';
    if (me.rice < odds(other.trap).cost) return '米不够承担失手损失，换一家试试';
    return '';
}
function note(y: Yard, text: string) {
    y.logs.unshift(text);
    y.logs.length = Math.min(8, y.logs.length);
}
// 赛季从 OPEN_DAY 的 dayKey（余数 6）开始，村庄周也按同一锚点滚动。
export const VILLAGE_WEEK_ANCHOR = 1;
export const villageWeek = (day: number) => Math.floor((day + VILLAGE_WEEK_ANCHOR) / 7);
export const FESTIVAL_GOAL=5;
export function payFestival(yards:Yard[]){
    if(yards.reduce((n,y)=>n+(y.harvest||0),0)<FESTIVAL_GOAL)return;
    for(const y of yards)if(y.harvest&&!y.festivalPaid){
        y.festivalPaid=true;y.rice+=12;
        note(y,'丰收节达成 · 本周参与奖励 +12 米');
    }
}
function log(y:Yard,text:string){
    note(y,text);
    y.revision++;
}
export function resolveMove(me: Yard, other: Yard | undefined, move: Move, random: () => number, now=Math.floor(Date.now()/1000),helper?:Watchmate): Result {
    const { action, target, revision } = move;
    const reason = blocked(me, action, other);
    if (reason) return { ok: false, text: reason };
    if(move.hot && (action!=='revenge' || !freshSeconds(me,target,now)))
        return {ok:false,text:'加成已过期，脚印保留，请重新确认胜率'};
    let text: string;
    if (action === 'trap') {
        me.trap = true;
        text = '逮贼卡已布置，下次有人偷鸡时生效';
    } else if (action === 'take') {
        me.hens--;
        text = '接回一只田园鸡，已加入主农场';
    } else {
        if (!other || other.id !== target || revision !== other.revision) return { ok: false, text: '邻居状态有变化，请重新确认' };
        if(action==='like'){
            me.visited.push('like:'+target);me.harvest=(me.harvest||0)+1;
            other.likes=(other.likes||0)+1;
            note(other,me.name+' 赞了你的庄园');
            text='已赞 '+other.name+' · 丰收节 +1';note(me,text);
            return {ok:true,text};
        } else if(action==='aid'){
            if(!helper||helper.from!==me.id)return {ok:false,text:'请先在农场布置护卫'};
            me.visited.push('aid','aid:'+target);me.harvest=(me.harvest||0)+2;
            other.aid=helper;log(other,me.name+' 派来援卫，守到今晚零点');
            text='已支援 '+other.name+' · 丰收节 +2';
        } else if (action === 'gift') {
            me.harvest=(me.harvest||0)+1;
            me.visited.push('gift:' + target);
            me.rice += 8; other.rice += 12;
            log(other, `${me.name} 送来 12 米`);
            text = `送礼给${other.name}，回礼 +8 米`;
        } else {
            const revenge = action === 'revenge';
            const { chance, cost } = odds(other.trap, revenge,move.hot);
            const outcome = move.trail === undefined ? undefined : replay(target,revision,other.trap,move.trail,other.watch,!!other.aid);
            if (move.trail !== undefined && (!outcome || revenge)) return {ok:false,text:'潜入路线无效，未消耗卡片'};
            if (revenge) me.tracks = me.tracks!.filter(id => id !== target);
            else me.visited.push(target);
            const caught = other.trap;
            other.trap = false;
            if (outcome ? outcome==='escape' : random() * 100 < chance-(!revenge&&other.aid?15:0)) {
                me.hens++; other.hens--; other.losses++;
                if (!revenge) {
                    (other.tracks || (other.tracks = [])).push(me.id);
                    me.heists=(me.heists||0)+1;
                    const event={aid:other.aid,thief:me.id,at:now,revision,trap:caught,watch:other.watch||0,trail:move.trail};
                    other.incidents=[event,...(other.incidents||[])].slice(0,2);
                }
                log(other, `${me.name} ${revenge ? '追踪脚印，夺回' : '偷走'} 1 只鸡${caught ? '，逮贼卡未拦住' : ''}`);
                text = revenge ? `反击成功！从${other.name}夺回 1 只鸡` : `得手！从${other.name}偷到 1 只鸡`;
            } else {
                if(!revenge&&outcome!=='quit')other.stops=(other.stops||0)+1;
                me.rice -= cost; other.rice += cost;
                log(other, `${outcome ? END[outcome] : caught ? '逮贼卡生效' : '抓到了'} · ${me.name} 留下 ${cost} 米`);
                text = `${outcome ? END[outcome] : revenge ? "反击失手" : "偷鸡不成蚀把米"}！赔给${other.name} ${cost} 米`;
            }
        }
    }
    log(me, text);
    return { ok: true, text };
}
