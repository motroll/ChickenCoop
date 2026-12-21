import { ArenaBoard, ArenaPick, ArenaRow, arenaBlock, validOrder } from './Arena';
import { HEROES, validLife } from './FarmLife';
import { validProject } from './Estate';
import { FarmLedger, deliver, validLedger } from './FarmLedger';
import { period, refreshPass } from './HarvestPass';
import { CARDS, spend, trialLeft, useTrial, tickAlbum } from './Album';
import { noteSocial } from './Daily';
import { FESTIVAL_DECOR, grantFestivalMemorial, practiceLayout, watchPlan } from './Manor';
import { CONFIG } from './Config';
import { BREED_KEYS, Farm, MAX_LEVEL, validLegacy, xpFor } from './Growth';
import { FarmSave } from './FarmSave';
import { Sim } from './Sim';
import { dayKey, freshSeconds, FarmAction, Social, blocked, Move, Neighbor, neighbor, payFestival, resolveMove, Yard, Result, FESTIVAL_GOAL } from './Village';

// 网页预览默认与游戏同主机；微信/正式服可在这里填写独立的 HTTPS 地址。
const location = (globalThis as any).location;
const host = location?.hostname === 'localhost' ? '127.0.0.1' : location?.hostname;
export const VILLAGE_URL = location?.protocol === 'https:' ? location.origin + '/village'
    : 'http://' + (host || '127.0.0.1') + ':8787/village';
export const GUARD_KEYS = HEROES;
export interface Standing {
    id:string; name:string; best:number; level:number; nest:number; value?:number; power?:number; score?:number; prosperity?:number;
    preview:{decor?:number[];memorial?:boolean;chapter:number;birds:number;skin?:number;season?:number;scene?:number;guards:number[][]};
}
export interface Weekly {
    base?:number[]; boosts?:number[]; ore?:number; cards?:number;
    day:number; week:number; kind:number; weak:number; hits:number[]; left:number;
    damage:number; total:number; health:number;
    leaders:{id:string; name:string; damage:number}[];
}
interface VillageReply {
    account?:FarmLedger; tier?:number;
    arena?:ArenaBoard;
    sneakVersion?:number;
    socialVersion?:number;
    serverTime?:number;
    atlas?:Neighbor[];
    weekly?:Weekly;
    pursuit?:Neighbor[];
    ranking?: Standing[];
    token: string; seq: number; mine: Yard; neighbors: Neighbor[]; page: number; pages: number;
    progress?: Farm;
    result?: Result; error?: string;
}
function post(body: object): Promise<VillageReply> {
    return new Promise((ok, fail) => {
        const wx = (globalThis as any).wx;
        if (wx?.request) {
            wx.request({ url: VILLAGE_URL, method: 'POST', data: body, timeout: 5000,
                success: (r: any) => r.statusCode === 200 ? ok(r.data) : fail(), fail });
            return;
        }
        const req = new XMLHttpRequest();
        req.open('POST', VILLAGE_URL, true);
        req.timeout = 5000;
        req.setRequestHeader('Content-Type', 'application/json');
        req.onerror = req.ontimeout = req.onabort = () => fail();
        req.onload = () => {
            if (req.status !== 200) return fail();
            try { ok(JSON.parse(req.responseText)); } catch { fail(); }
        };
        req.send(JSON.stringify(body));
    });
}
export class VillageClient {
    public online: VillageReply | null = null;
    public busy = false;
    private clockOffset=0;
    private get villageNow(){return Date.now()+(this.online?this.clockOffset:0);}
    // The farm clock is paused in menus. Retire only yesterday's evidence here;
    // daily rice, protections and the rest of the yard still refresh through their normal path.
    public expireTracks(){
        const y=this.mine;
        if((!y.tracks?.length && !y.incidents?.length) || dayKey(this.villageNow)<=y.day)return false;
        y.tracks=[];delete y.incidents;
        if(this.online)this.online.pursuit=[];
        return true;
    }
    get outdated(){return dayKey(this.villageNow)>this.mine.day;}
    public refreshPractice(){
        if(this.online||!this.outdated||this.running||this.busy)return false;
        tickAlbum(this.sim.album,0,this.villageNow);
        return true;
    }
    public fresh(id:string) {
        if(this.online&&!this.online.serverTime)return 0;
        return freshSeconds(this.mine,id,Math.floor(this.villageNow/1000));
    }
    public get mine() { return this.online?.mine || this.sim.album.mine; }
    private practiceWatch(y:Yard) {
        return /^bot[0-2]$/.test(y.id) ? watchPlan(practiceLayout(this.sim,Number(y.id.slice(3))+1).decor) : 0;
    }
    public get neighbors() { return this.online?.neighbors || this.sim.album.bots.map(y=>({...neighbor(y),watch:this.practiceWatch(y)})); }
    // Older servers only know the current three neighbors. Never invent actionable remote yards.
    public get atlas():Neighbor[] { return this.online?.atlas ?? this.neighbors; }
    public get pursuit(): Neighbor[] {
        if (this.online) return this.online.pursuit || [];
        return this.neighbors.filter(y => this.mine.tracks?.includes(y.id));
    }
    public festivalProgress() {
        const rows = this.online?.atlas || this.neighbors;
        const seen = new Set<string>();
        const yards = [this.mine, ...rows].filter(y => !seen.has(y.id) && (seen.add(y.id), true));
        return { mine: this.mine.harvest || 0, total: yards.reduce((sum, y) => sum + (y.harvest || 0), 0), goal: FESTIVAL_GOAL, paid: !!this.mine.festivalPaid };
    }
    public claimFestival(): string {
        const progress = this.festivalProgress();
        if (progress.paid) {
            if (!this.sim.manor.owned.includes(FESTIVAL_DECOR)) {
                const before = JSON.stringify(this.sim.manor);
                const placed = grantFestivalMemorial(this.sim);
                if (this.save.flush()) return placed ? '本周已领取丰收节奖励 +12 米 · 丰收纪念已补发' : '本周已领取丰收节奖励 +12 米 · 丰收纪念已收入布置栏';
                this.sim.manor = JSON.parse(before);
            }
            return '本周已领取丰收节奖励 +12 米';
        }
        if (progress.total < progress.goal) return '还差 ' + (progress.goal - progress.total) + ' 点全村贡献，达成后可领取';
        if (this.online) return '真人村庄会在互动结算时发放奖励，请先完成一次邻里互动';
        const a = this.sim.album, before = JSON.stringify(a), beforeManor = JSON.stringify(this.sim.manor);
        payFestival([a.mine, ...a.bots]);
        if (!a.mine.festivalPaid) return '当前没有可领取的丰收节奖励';
        const placed = grantFestivalMemorial(this.sim);
        if (!this.save.flush()) { Object.assign(a, JSON.parse(before)); this.sim.manor = JSON.parse(beforeManor); return '本机存档失败，奖励未发放'; }
        return placed ? '丰收节奖励 +12 米已领取 · 庄园新增丰收纪念' : '丰收节奖励 +12 米已领取 · 摆件位已满，丰收纪念已收入布置栏';
    }
    private running?:Move;
    constructor(private sim: Sim, private save: FarmSave) {
        const pending=sim.album.pending;
        if (pending?.seq===0 && pending.trail==='!') this.settlePractice(pending);
    }
    // Persist a forfeiture first. A reload cannot turn a bad run into a free retry.
    public beginSneak(other: Neighbor):string {
        const why=this.why('steal',other);
        if(why)return why;
        if(this.online && this.online.sneakVersion!==3 && (other.aid || this.online.sneakVersion!==2))return '请更新村庄服务并重新连接，再开始潜入';
        const move:Move={action:'steal',target:other.id,revision:other.revision,seq:this.online?this.online.seq+1:0,trail:'!'};
        this.sim.album.pending=move;
        if(!this.save.flush()){this.sim.album.pending=null;return '存档失败，未开始潜入';}
        this.running=move;
        return '';
    }
    private settlePractice(move:Move):string {
        const a=this.sim.album;
        const target=a.bots.find(y=>y.id===move.target);
        if(target)target.watch=this.practiceWatch(target);
        const result=resolveMove(a.mine,target,move,Math.random);
        this.finish(move,result);a.pending=null;
        return this.save.flush()?result.text:result.text+' · 本机存档失败';
    }
    public async finishSneak(trail:string):Promise<string> {
        const move=this.running;
        if(!move || this.sim.album.pending!==move)return '潜入已结束';
        this.running=undefined;
        move.trail=trail;
        if(!move.seq)return this.settlePractice(move);
        if(!this.save.flush())return '路线尚未保存，请立即重连确认结果';
        return this.connect(this.online!.page);
    }
    public why(action: Social, other?: Neighbor): string {
        if (this.busy) return '正在结算';
        if (this.sim.album.pending) return '请先连接真人鸡栏，确认上次结果';
        if(this.online && this.outdated)return '已过北京时间零点，请先同步全村';
        if(action==='like'||action==='aid') {
            if(this.online && this.online.socialVersion!==1)return '请更新村庄服务并重新连接';
            return blocked(this.mine,action,other);
        }
        if (action === 'take' && this.sim.waveState === 'over') return '请先重建鸡舍';
        if (action === 'take' && !this.sim.freeBeds) return this.sim.noBedHint;
        if (action !== 'take' && action !== 'revenge' && !this.sim.album.bag[action]) {
            if (action !== 'steal' || this.online || !trialLeft(this.sim.album))
                return '缺少' + CARDS[action].name + (action === 'steal' ? '（体验卡只能用在电脑庄园）' : '');
        }
        if(action==='revenge')this.expireTracks();
        return blocked(this.mine, action, other);
    }
    private finish(move: Move, result: Result) {
        if (!result.ok) return;
        if (move.action === 'take') this.sim.addChicken('adult');
        else {
            if (move.action==='steal'||move.action==='trap'||move.action==='gift') {
                if (this.sim.album.bag[move.action] > 0) spend(this.sim.album, move.action);
                else if (move.action === 'steal' && !move.seq && trialLeft(this.sim.album)) useTrial(this.sim.album);
            }
            if (move.trail !== '!' && (move.action === 'like' || move.action === 'aid'
                || move.action === 'steal' || move.action === 'gift' || move.action === 'revenge')) noteSocial(this.sim);
        }
    }
    public async play(action: Social, other?: Neighbor, hot=false): Promise<string> {
        const why = this.why(action, other);
        if (why) return why;
        const a = this.sim.album;
        const move:Move = { action, ...(hot && action==='revenge'?{hot:true}:{}), target: other?.id || '', revision: other?.revision || 0, seq: (this.online?.seq || 0) + 1 };
        if (this.online) return this.submit(move);
        if(action==='like'||action==='aid'||action==='gift'){
            const bot=a.bots.find(y=>y.id===move.target);
            if(!bot)return '请选择其他鸡舍';
            const daily={...this.sim.daily};
            const before=JSON.stringify(a),best=action==='aid'?this.postcard().guards.sort((l,r)=>r[3]-l[3])[0]:undefined;
            const result=resolveMove(a.mine,bot,move,Math.random,undefined,best&&{from:a.mine.id,kind:best[0],level:best[3]});
            if(!result.ok)return result.text;
            // Computer neighbors reciprocate only legal, free actions. No simulated remote players.
            let reply='';
            if(action!=='gift'){
                const back=resolveMove(bot,a.mine,{action,target:a.mine.id,revision:a.mine.revision,seq:0},Math.random,undefined,
                    {from:bot.id,kind:a.bots.indexOf(bot)+1,level:3});
                if(back.ok)reply=action==='like'?' · 电脑已回赞':' · 电脑已回援';
            }
            this.finish(move,result);
            if (!this.save.flush()) {
                Object.assign(a,JSON.parse(before));
                Object.assign(this.sim.daily,daily);
                return '本机存档失败，本次操作已撤回';
            }
            return result.text+reply;
        }
        const result = resolveMove(a.mine, a.bots.find(y => y.id === move.target), move, Math.random);
        this.finish(move, result);
        this.save.flush();
        return result.text;
    }
    public async farm(action:FarmAction):Promise<string> {
        const live=this.online;
        if(!live?.account || live.token!==this.sim.album.token || this.outdated)return '请先同步农场账本';
        if(action==='farmHatch' && !this.sim.freeBeds)return this.sim.noBedHint;
        return this.submit({action,target:live.mine.id,revision:live.account.day,seq:live.seq+1});
    }
    public async compete(attack:number,pick?:ArenaPick,target?:ArenaRow,revenge=false):Promise<string> {
        const live=this.online, board=live?.arena;
        if(!live||!board?.inventory||this.outdated)return '请先同步真人擂台';
        const action=pick?'arenaPost':revenge?'arenaReturn':'arenaFight';
        if(!pick){
            if(!target||target.id===this.mine.id)return '请选择其他庄主';
            const why=arenaBlock(board,target.id,revenge);if(why)return why;
        }
        const arena={day:live.mine.day,own:board.self?.revision||0,actor:live.mine.id,attack,
            training:pick?board.inventory.training:0,pick};
        if(!validOrder(action,arena))return '请检查参赛阵容';
        return this.submit({action,arena,seq:live.seq+1,target:target?.id||'',revision:target?.revision||0});
    }
    public async raid(team: number): Promise<string> {
        const live = this.online, w = live?.weekly;
        if (!live || !w || this.sim.album.pending) return '请先刷新真人鸡栏';
        if (!w.left || !w.hits[team]) return '当前无法派出这支小队';
        return this.submit({action:'raid',target:String(team),revision:w.day,seq:live.seq+1});
    }
    private async submit(move: Move): Promise<string> {
        if (this.busy || this.sim.album.pending) return '正在结算';
        // 先落盘，再发送；响应丢失时以原序号重试。
        const a = this.sim.album;
        a.pending = move;
        if (!this.save.flush()) { a.pending = null; return '存档失败，未发起操作'; }
        return this.connect(this.online!.page);
    }
    private mergeProgress(p: Farm) {
        const f = this.sim.farm;
        const incubator = p.incubatorLevel === undefined ? 1 : p.incubatorLevel;
        if (![p.level, p.xp, p.nestLevel, incubator, p.hatched, p.bosses, p.bestWave].every(n => Number.isSafeInteger(n) && n >= 0)
            || p.level < 1 || p.level > MAX_LEVEL || p.xp >= xpFor(p.level) || !CONFIG.NESTS[p.nestLevel - 1] || !CONFIG.INCUBATORS[incubator - 1]
            || !Array.isArray(p.discovered) || !p.discovered.every(k => BREED_KEYS.includes(k))) return;
        const nursery=p.nursery===undefined ? 0 : p.nursery, pasture=p.pasture===undefined ? 0 : p.pasture;
        if (!validProject('nursery',nursery,p.level) || !validProject('pasture',pasture,p.level) || (p.level===MAX_LEVEL && p.xp!==0)) return;
        const {legacyXP=0,generation=0,path=0,bestLove=0,service=HEROES.map(()=>0)}=p;
        if (!validLegacy(p.level,p.bestWave,legacyXP,generation,path) || !validLife(p.level,bestLove,service)) return;
        f.bestLove=Math.max(f.bestLove,bestLove);
        f.service=f.service.map((xp,i)=>Math.max(xp,service[i]));
        f.legacyXP=Math.max(f.legacyXP,legacyXP);
        if (generation>=f.generation) {f.generation=generation; f.path=path;}
        f.nursery=Math.max(f.nursery,nursery);
        f.pasture=Math.max(f.pasture,pasture);
        if (p.level > f.level) {
            const extra = (p.level - f.level) * 30;
            this.sim.coopMaxHp += extra;
            if (this.sim.coopHp > 0) this.sim.coopHp += extra;
            f.level = p.level; f.xp = p.xp;
        } else if (p.level === f.level) f.xp = Math.max(p.xp, f.xp);
        f.nestLevel = Math.max(f.nestLevel, p.nestLevel);
        f.incubatorLevel = Math.max(f.incubatorLevel, incubator);
        f.bestWave = Math.max(f.bestWave, p.bestWave);
        f.hatched = Math.max(f.hatched, p.hatched);
        f.bosses = Math.max(f.bosses, p.bosses);
        for (const k of p.discovered) if (!f.discovered.includes(k)) f.discovered.push(k);
    }
    private creditRaid(w?:Weekly): string {
        const a=this.sim.album, {ore=0,cards=0}=w || {};
        if (![ore,cards].every(n=>Number.isSafeInteger(n) && n>=0)) return '';
        const dust=Math.max(0,ore-a.raidOre), gold=Math.max(0,cards-a.raidCards);
        this.sim.watch.ore+=dust; a.raidOre+=dust;
        if (gold) {
            a.raidCards+=gold; a.bag.golden+=gold; a.unread+=gold;
            if (!a.found.includes('golden')) a.found.push('golden');
        }
        return [dust && `星砂 +${dust}`,gold && `金羽卡 +${gold}`].filter(Boolean).join(' · ');
    }
    private preview() {
        refreshPass(this.sim);
        // Local previews remain useful for practice, never submit inventory or pass scores.
        const {decor,memorial,skin,chapter,scene,guards}=this.postcard();
        return {progress:this.sim.farm,postcard:{decor,memorial,skin,chapter,scene,guards,birds:0}};
    }
    public postcard() {
        const flock = Array(8).fill(0);
        for (const c of this.sim.chickens) flock[BREED_KEYS.indexOf(c.breed) + (c.type === 'adult' ? 0 : 4)]++;
        const pass=this.sim.pass;
        const postcard = {decor:this.sim.manor.decor.slice(),memorial:this.sim.manor.owned.includes(FESTIVAL_DECOR) && !this.sim.manor.decor.includes(FESTIVAL_DECOR),skin:pass.skin,season:period(pass.day)+1,points:pass.points,flock, rare:this.sim.chickens.filter(c => c.mutation).length, chapter:this.sim.region.index, scene:this.sim.journal.scene, birds:this.sim.chickens.length,
            guards:this.sim.towers.slice(0,24).map(t => [GUARD_KEYS.indexOf(t.type),Math.round(t.x),Math.round(t.y),t.level])};
        return postcard;
    }
    public async connect(page = 0, farmSync=false): Promise<string> {
        if (this.running) return '潜入中';
        if (this.busy) return '正在连接';
        const a = this.sim.album;
        // Retire v1 requests without resending their unverifiable snapshots.
        if(a.pending?.arena && !a.pending.arena.actor){a.pending=null;this.save.flush();}
        const move = a.pending;
        // A lost response may be retried long after the farm resumed hatching.
        if (move?.action === 'take' && !this.sim.freeBeds) return this.sim.noBedHint + '，有空位后重连';
        this.busy = true;
        try {
            const reply = await post({token:a.token,page,move:move?.trail?{...move,action:'sneak'}:move,...(move?{}:this.preview())});
            if (reply.error) {
                // A newer receipt on another device superseded this arena order. Never resubmit it as a new fight.
                if(move?.action.startsWith('farm')){a.pending=null;this.online=null;this.save.flush();}
                if(move?.arena&&['鸡栏已更新，请刷新后重试','请刷新真人名册后重新选择阵容'].includes(reply.error)){a.pending=null;this.save.flush();}
                return reply.error;
            }
            if (!reply.mine || !reply.token || !Array.isArray(reply.neighbors) || (move && !reply.result)) throw Error();
            if(a!==this.sim.album || (a.token && a.token!==reply.token) || (move && reply.seq!==move.seq))throw Error();
            if(reply.account && !validLedger(reply.account,reply.tier))throw Error();
            if(move?.action.startsWith('farm') && (!reply.account || reply.mine.id!==move.target))throw Error();
            a.token = reply.token;
            // Actions return a receipt, not a fresh farm showcase. Keep the last list for this village.
            if (move && !reply.ranking && this.online?.token===reply.token) reply.ranking=this.online.ranking;
            this.clockOffset=reply.serverTime ? reply.serverTime*1000-Date.now() : 0;
            const festival=move && !move.action.startsWith('farm') && !move.arena && !this.online?.mine.festivalPaid && reply.mine.festivalPaid && reply.result?.ok;
            this.online = reply;
            if (reply.progress) this.mergeProgress(reply.progress);
            const credited=this.creditRaid(reply.weekly);
            if (move) {
                if(!move.action.startsWith('farm'))this.finish(move, reply.result!);
                a.pending = null;
            }
            const delivery=reply.account?deliver(this.sim,reply.account):'';
            if (!this.save.flush()) return '连接成功，本机未能保存，请刷新重试';
            if(delivery)return [reply.result?.text,delivery,credited].filter(Boolean).join(' · ');
            if (credited && move?.action!=='raid') return (reply.result?.text || '世界首领奖励已补发')+' · '+credited;
            if(festival)return reply.result!.text+' · 本周丰收奖励已到账';
            if(farmSync && !move)return '';
            return reply.result?.text || (reply.neighbors.length ? '已同步真人鸡栏' : '还没有其他玩家加入，等好友连接同一个村庄');
        } catch {
            if(move?.action.startsWith('farm') || !move)this.online=null;
            return move ? '结算待确认 · 重连后自动核对，勿重复出牌' : '暂时连不上邻里服务，可在练习场和电脑邻居玩';
        } finally { this.busy = false; }
    }
}
