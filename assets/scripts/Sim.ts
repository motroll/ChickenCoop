import { newManor } from './Manor';
import { charge, CHARGE_TIME, tickAwake, SpellFlash } from './Awakening';
import { CoinRain } from './CoinRain';
import { kingFor, POUNCE_TIME, threatenedByTiger, withinMark, wolfSpots } from './BeastKings';
import { reports, finishReport, recordHit } from './BattleReport';
import { Team, TEAMS, TEAM_LEVEL, primed, partners, shielded, counterattack, discharge, intercept } from './Teamwork';
import { answer, newHistory, affection, command, homecoming, nextName, nickname } from './FarmLife';
import { forkFor, splitBatch, onPad, HEIGHT_BONUS } from './Trails';
import { endAssault, highTarget, maneuverStep, planManeuver } from './Maneuvers';
import { Arrival, organize } from './WildPacks';
import { callFront, directRaid, earlyBounty, fieldOrders, hazeRange, inFront, RESCUE_TIME, scoutField, stormNight, tickField } from './FieldTactics';
import { doubleRaid, hasRaid, guardHP, repairPrice, salvage, startRaid, swipe, tunnel } from './Siege';
import { finishHunt, flagCover, flagUp, hasVeil, VEIL_RANGE, FLAG_RADIUS, orderHunt } from './NightWatch';
import { assaultInterval, assaultHealth, ELITE_BONUS, BOSS_BONUS, surgeBonus, addEscorts, canChoose, finishWatch, formation, gearPercent, watchBook } from './NightWatch';
import { Affix, paired, promote, scout } from './Seasons';
import { dawn, flockBook, instincts, Intent, LINES } from './Orchard';
import { advancePass, makePass, THEMES } from './HarvestPass';
import { journal, refresh, hunt } from './Journal';
import { shadowPoint, castArmor, WINDUP, STORY_WAVES, CLEAR_GOLD, CLEAR_XP, circuit, circuitPrize, contract, afterWave, bossAction, bossDrop, chapter, forecast, journey, mutate, revealMutation, Mutation, tickAdventure } from './Adventure';
import type { Motion } from './HenMotion';
import { highFlight, highFlightWave, evolve, evolveQueue } from './WildPacks';
import { armor, power } from './Estate';
import { dropFromWave } from './CockKit';
import { makeDaily, noteEgg, noteWave, refreshDaily } from './Daily';
import { farmAccess, newUnlocks, openingGrowthLocked, openingMutationLocked, recordFirst, rookie, rookieTowerLock, UNLOCK } from './Rookie';
import { CORE_SETS, relicDrop, bonus, Bonus, elite, emptyBag, GEAR, GRADES, loot, rollTalent, Talent, TALENTS, TINTS, worn } from './Workshop';
/**
 * 鸡舍塔防游戏 - 核心模拟仿真系统
 * 驱动鸡蛋生产、孵化、小鸡成长、敌人波次、防御塔AI、经济结算
 */

import { album, Card, CARDS, rank, spend, tickAlbum } from './Album';
import { BREEDS, Breed, COOPS, ALTERNATE, EVOLUTION, Farm, LEGACY_COST, MAX_LEVEL, PATHS, Perk, PERKS, rollBreed, rollPerks } from './Growth';
import { ACTION_TIME, CONFIG } from './Config';
import { Sfx } from './Sfx';
import {
    Bullet,
    Chicken,
    Egg,
    Enemy,
    EnemyKind,
    FloatingText,
    Particle,
    Tower,
    TowerType,
} from './Types';
import { clamp, dist, distSq, rnd, rndi } from './Utils';

// 按波数余数索引。interval 是同批出场间隔，pressure 控制血量和移速成长。
const WAVE_PACE = [
    { name: '双首领', interval: .58, pressure: 1.13 },
    { name: '试探', interval: .85, pressure: .78 },
    { name: '增援', interval: .64, pressure: 1 },
    { name: '突袭', interval: .55, pressure: 1.48 },
    { name: '整备', interval: .78, pressure: .93 },
];

const EAGLE_REWARD = 8;

// Five-wave story beats are visible rules, not another progression system.
// They map to mechanics already understood by the player and are kept here so
// the HUD, battle setup and tests share one source of truth.
export const WAVE_BEATS: Record<number,{name:string; rule:string}> = {
    10: {name:'双王压境', rule:'猛虎护住双首领，地空同时压进'},
    15: {name:'狮王护群', rule:'交叉编队，前后两路同时落点'},
    20: {name:'双路夹击', rule:'第二批地兽成对分路，不能只守一侧'},
    25: {name:'声东击西', rule:'先出佯攻，再由主路连续冲锋'},
    30: {name:'终局护送', rule:'拆台鼬由精英护送，优先处理护卫'},
};

// A story-only set piece gives the campaign one memorable danger beat without
// changing the opening balance or adding random failure to the run.
export const STORY_CLUTCH_WAVE = 13;

export interface Impact {
    kind: 'tesla' | 'frost' | 'bull' | 'fox' | 'popcorn' | 'stone';
    x: number; y: number; radius: number; life: number; duration: number;
}

// Only the light travels: the rabbit's instant damage, execute and on-hit effects are authoritative.
export interface CrystalShot {
    source:Tower; target:Enemy; x:number; y:number; side:number;
    tx:number; ty:number; flight:number; age:number; size?:number;
}
export const CRYSTAL_BURST=.115;
export interface RelicCue {
    kind:'fang'|'rend'|'ward'; x:number; y:number; age:number; strong:boolean; guard?:Tower;
}
export interface GearCue {
    type:'loot'; id:number; icon:string; x:number; y:number; life:number; duration:number;
    spotX:number; spotY:number; copies:number; priority:number;
}
export const RELIC_DURATION=.44;
export const CHEST_GOLD=45, CHEST_XP=20;
export class Sim {
    // Visuals live for a fraction of a real second, even at 10x; never replay hits on load.
    public spells:SpellFlash[]=[];
    public coins=new CoinRain();
    public impacts: Impact[] = [];
    public relicCues:RelicCue[]=[];
    // Keep a single readable beat for clustered hits, including rapid fire at 10x.
    private relicCue(kind:RelicCue['kind'],target:Tower|Enemy,strong:boolean) {
        const x=target.x, guard='isAir' in target ? undefined : target;
        let y=target.y+20;
        if ('isAir' in target) {
            const leap=target.role==='roar' && target.windup && target.windup<POUNCE_TIME;
            y=target.y+(leap?56*Math.sin(Math.PI*target.windup!/POUNCE_TIME):target.isAir?14:4);
        }
        let count=0;
        for (const cue of this.relicCues) {
            if (cue.kind!==kind) continue;
            count++;
            if (guard ? cue.guard===guard : (cue.x-x)**2+(cue.y-y)**2 < 48**2) {
                if (strong && !cue.strong) Object.assign(cue,{x,y,strong,age:0});
                return;
            }
        }
        if (count<3) this.relicCues.push({kind,x,y,strong,age:0,guard});
    }
    public crystals: CrystalShot[] = [];
    public teamCues:{team:Team; x:number; y:number; radius:number; born:number}[]=[];
    public teamCue(team:Team,p:{x:number;y:number},radius:number) {
        if (this.teamCues.some(c=>c.team===team && this.sceneTime-c.born<.46)) return;
        this.teamCues.push({team,x:p.x,y:p.y,radius,born:this.sceneTime});
        this.addFloatText(team.name,p.x,Math.min(190,p.y+66),team.color,16);
    }
    private lastCrystal=new WeakMap<Tower,number>();
    private shootCrystal(source:Tower,target:Enemy) {
        // Coalesce only this rabbit's visual pulses at high speed. Never drop damage.
        if (this.sceneTime-(this.lastCrystal.get(source) ?? -Infinity)<.058) return;
        this.lastCrystal.set(source,this.sceneTime);
        const {x,y}=source, side=target.x<x?-1:1;
        const flight=.085+Math.min(1,dist(source,target)/240)*.075;
        this.crystals.push({source,target,x,y,side,tx:target.x,ty:target.y,flight,age:0});
    }
    // Unscaled presentation clock. Construction and contact cues are transient; no replay on load.
    public sceneTime=0;
    public construction: { start:number; from:number; to:number; tier:number } | null=null;
    public coopStruck=-Infinity;
    /** Deterministic campaign danger beat, exposed for HUD and benchmark tooling. */
    public nearDeathTriggered = false;
    public nearDeathRecovered = false;
    public nearDeathWave = 0;
    public nearDeathMinRatio = 1;
    public nearDeathCueLife = 0;
    public nearDeathLionId = 0;
    private nearDeathActive = false;
    private nearDeathGuard = false;
    private nearDeathRecoveryTimer = 0;
    public guardHits=new WeakMap<Tower,number>();
    public lunges=new WeakMap<Enemy,number>();
    private watchPressureHits=new WeakSet<Enemy>();
    private resetCues() {
        this.coins=new CoinRain();
        this.spells.length=0;
        this.relicCues.length=0;
        this.teamCues.length=0;
        this.crystals.length=0;
        this.lastCrystal=new WeakMap();
        this.construction=null;
        this.coopStruck=-Infinity;
        this.nearDeathTriggered=false;
        this.nearDeathRecovered=false;
        this.nearDeathWave=0;
        this.nearDeathMinRatio=1;
        this.nearDeathCueLife=0;
        this.nearDeathLionId=0;
        this.nearDeathActive=false;
        this.nearDeathGuard=false;
        this.nearDeathRecoveryTimer=0;
        this.lunges=new WeakMap();
        this.traitCueAt.clear();
        this.traitIntentSeen.clear();
        this.guardHits=new WeakMap();
    }
    private impact(kind: Impact['kind'], target: Enemy, radius: number) {
        const duration = .27;
        const last = this.impacts.find(p => p.kind === kind && Math.abs(p.x - target.x) < 10 && Math.abs(p.y - target.y) < 10);
        if (last && last.life > duration * .55) return;
        if (this.impacts.length >= 48) this.impacts.shift();
        this.impacts.push({kind, x: target.x, y: target.y, radius, life: duration, duration});
    }
    public guardCost(type: TowerType): number {
        const copies = this.towers.filter(t => t.type === type).length;
        // First three at list price. Laser is intentionally less efficient when
        // stacked: its single-target identity should create a real air/pack
        // coverage decision instead of rewarding an all-rabbit board.
        const slope = type === 'laser' ? .28 : .25;
        return Math.round(CONFIG.TOWERS[type].cost * (1 + slope * clamp(copies - 2, 0, 8)));
    }
    public get guardCap(): number {
        return this.farm.level >= 16 ? 7 : this.farm.level >= 12 ? 6 : this.farm.level >= 8 ? 5 : this.farm.level >= 5 ? 4 : 3;
    }
    public get guardCapUnlock(): number {
        return this.guardCap >= 7 ? 0 : this.guardCap === 6 ? 16 : this.guardCap === 5 ? 12 : this.guardCap === 4 ? 8 : 5;
    }
    private tune(t: Tower): void {
        const def = CONFIG.TOWERS[t.type];
        t.damage = def.damage; t.range = def.range; t.fireRate = def.fireRate;
        for (let i = 2; i <= t.level; i++) {
            t.damage = Math.round(t.damage * (i <= 3 ? 1.35 : 1.3));
            t.range = Math.round(t.range * (i <= 3 ? 1.15 : 1.06));
            t.fireRate = Math.max(.08, t.fireRate * (i <= 3 ? .9 : .94));
        }
        if (t.alternate) {
            if (t.type==='popcorn') t.fireRate/=t.level>=5 ? 1.75 : 1.55;
            if (t.type==='laser' || t.type==='slingshot') t.range=Math.round(t.range*1.2);
            if (t.type==='slingshot') t.damage=Math.round(t.damage*(t.level>=5 ? 1.55 : 1.35));
        }
    }
    public motions = new Map<number,Motion>();
    // Personality cues are presentation-only and never enter the save file.
    private traitCueAt = new Map<number, number>();
    // Last visible intent per chicken. Runtime-only so a behavior change gets
    // one readable cue instead of a new float every instinct refresh.
    private traitIntentSeen = new Map<number, Intent | undefined>();
    public traitCue(c: Chicken, text: string, color: string): void {
        const last = this.traitCueAt.get(c.id) ?? -Infinity;
        if (this.sceneTime - last < 1.25) return;
        this.traitCueAt.set(c.id, this.sceneTime);
        this.addFloatText(text, c.x, c.y + 52, color, 16);
    }
    public welcome(c:Chicken,target:{x:number;y:number}=c) {
        if (!this.motions.has(c.id)) this.motions.set(c.id,{key:'bond',age:0,duration:.85,tx:target.x,ty:target.y});
    }
    public gesture(c:Chicken, target:{x:number;y:number}=c) {
        const key=c.mutation;
        if (!key || c.type!=='adult' || this.motions.has(c.id)) return;
        const duration = key==='phoenix' ? 1.4 : key==='fighter' ? .42 : key==='thunder' ? .45 : .84;
        this.motions.set(c.id,{key,age:0,duration,tx:target.x,ty:target.y});
    }
    public sunrise={life:0,text:''};
    public book=flockBook();
    public reports=reports();
    public intents=new Map<number,Intent>();
    private instinctClock=0;
    public rookie = rookie();
    public journal = journal();
    public pass = makePass();
    public daily = makeDaily();
    public manor = newManor();
    public revealQueue: {key: Mutation; life:number}[] = [];
    public combo=0;
    public comboTime=0;
    public highlights: (GearCue | {x:number;y:number;life:number;type:'boss'|'clutch';icon:string})[]=[];
    public field = fieldOrders();
    public watch = watchBook();
    public journey = journey();
    public reveal: {key: Mutation; life: number} | null = null;
    public get season() { return (this.wave-1)%4; }
    public get circuit() { return circuit(this.wave); }
    public get contract() { return contract(this.wave); }
    public get region() { return chapter(this.wave); }
    public hasMutation(key: Mutation) { return this.chickens.some(c => c.type === 'adult' && c.mutation === key); }
    /** Egg output is intentionally pressured by a crowded flock: keeping rare adults occupies beds and costs upkeep. */
    public get production() {
        const adults=this.chickens.filter(c=>c.type==='adult').length;
        // The flock has a shared productive capacity. Extra adults still help combat and breeding,
        // but no longer turn every incubator tick into a linear gold multiplier.
        const softCap=12+this.farm.pasture*2;
        const crowding=adults>softCap ? softCap/adults : 1;
        return (this.farm.path===1 ? 1+this.farm.benefit/100 : 1)
            * (this.journey.harvest > 0 ? 3 : 1) * (this.hasMutation('king') ? 1.35 : 1) * crowding;
    }
    public eggRate(c:Chicken, production=this.production) {
        return production * (1+affection(c)/100) * (c.edition===0 ? 1.25 : 1) * (c.line===0 ? 1.15 : 1) * (c.talent==='prolific' ? 1.3 : 1);
    }
    public farm = new Farm();
    public album = album(Date.now());
    public playClock(dt: number): boolean {
        if (this.regrouping || this.awaitingReward || this.waveState === 'over') return false;
        refresh(this.journal);
        const rolled = refreshDaily(this);
        const a = this.album;
        const day = a.day, next = a.next, visits = a.visits;
        const reward = tickAlbum(a, dt,Date.now(),Math.random,this.manor.decor);
        if (a.days) this.rookie.done |= 32;
        if (reward) this.addFloatText('卡册 · ' + reward, -105, 189, '#ffe689', 18);
        return rolled || day !== a.day || next !== a.next || visits !== a.visits;
    }
    public playCard(key: Card): string {
        if (this.waveState === 'over' || this.awaitingReward) return '请先返回农场完成结算或重建';
        if (!this.album.bag[key]) return '还没有这张卡';
        switch (key) {
            case 'purse': this.gold += 45; break;
            case 'mend':
                if (this.coopHp >= this.coopMaxHp) return '鸡舍完好，留到受伤时再用';
                this.coopHp = Math.min(this.coopMaxHp, this.coopHp + 180); break;
            case 'frost':
                if (!this.enemies.some(e => !e.dead && (e.slowTimer < 8 || e.slowFactor > .4))) return '当前没有需要减速的敌人';
                for (const e of this.enemies) { e.slowTimer = 8; e.slowFactor = .4; }
                break;
            case 'rally':
                if (this.rallySeconds !== 0 || this.waveState === 'prepare') return '请在本波鼓舞效果结束后使用';
                this.rallySeconds = -1; break;
            case 'golden':
                if (!this.freeBeds) return this.noBedHint;
                this.addChicken('adult', undefined, undefined, 'gold');
                if (!this.farm.discovered.includes('gold')) this.farm.discovered.push('gold');
                break;
            default: return '请在邻里鸡栏使用';
        }
        spend(this.album, key);
        this.addFloatText(CARDS[key].name + ' · ' + CARDS[key].tip, -100, 180, '#ffe689', 18);
        return '';
    }
    public perks: Partial<Record<Perk, number>> = {};
    public choices: Perk[] = [];
    public chests = 0;
    public get chestReady(): boolean { return this.chests > 0 && (this.waveState === 'prepare' || this.waveState === 'over'); }
    public get awaitingReward(): boolean { return !!this.journey.settlement || this.journey.event >= 0 || this.chestReady || this.choices.length > 0; }
    /** 育雏不是单纯等待：已成年的鸡会在育雏设施中提供群体照料，亲密的种鸡再额外加成。 */
    public get flockGrowthSupport(): number {
        if (this.farm.nursery <= 0) return 0;
        const adults=this.chickens.filter(c=>c.type==='adult');
        const bonded=adults.filter(c=>(c.love||0)>=50).length;
        return Math.min(.24, adults.length*.035 + bonded*.015);
    }
    public get growthRate(): number {
        return 1 + (this.perks.warmth || 0) * .25 + this.farm.nursery * .1
            + (this.farm.path===2 ? this.farm.benefit/100 : 0) + this.flockGrowthSupport;
    }
    public chickGrowthPercent(c: Chicken): number {
        if (!c || c.type==='adult') return 100;
        return Math.min(100, Math.round(c.age / CONFIG.GROW_BASE_TIME * 100));
    }
    public bag = emptyBag();
    public foundGear = false;
    public relicNotice: {index:number;id:number;reason:string;life:number}|null=null;
    public phoenixUsed = false;
    public selectBreeder(c: Chicken): void {
        if (c.type !== 'adult' || !this.chickens.includes(c)) return;
        const selected = !c.breeder;
        for (const bird of this.chickens) bird.breeder = false;
        c.breeder = selected;
        if (selected) c.locked = true;
    }
    public equip(t: Tower, id: number): boolean {
        const item = GEAR[id - 1];
        if (openingGrowthLocked(this) || farmAccess(this)<UNLOCK.workshop || !item || !this.towers.includes(t) || !this.bag[id] || t.gear?.[item.slot] === id) return false;
        this.takeOff(t, item.slot);
        if (!t.gear) t.gear = [0, 0, 0];
        t.gear[item.slot] = id;
        this.bag[id]--;
        this.rookie.done |= 2;
        return true;
    }
    public takeOff(t: Tower, slot: number): boolean {
        if (!this.towers.includes(t) || !t.gear?.[slot]) return false;
        this.bag[t.gear[slot]]++;
        t.gear[slot] = 0;
        return true;
    }
    private reclaim(t: Tower) {
        if (this.book.leader===t.id) this.book.leader=0;
        t.gear?.forEach((_, slot) => this.takeOff(t, slot));
    }
    public merge(id: number): boolean {
        if (openingGrowthLocked(this) || farmAccess(this)<UNLOCK.workshop || !GEAR[id - 1] || GEAR[id - 1].grade === 5 || this.bag[id] < 3) return false;
        this.bag[id] -= 3;
        this.bag[id + 1]++;
        return true;
    }
    private hasHen(talent: Talent) { return this.chickens.some(c => c.type === 'adult' && c.talent === talent); }
    public get naturalChickRate(): number { return this.growthRate * (this.season===0 ? 1.12 : 1) * (this.hasMutation('king') ? 1.35 : 1) * (this.hasHen('mother') ? 1.2 : 1) * (this.chickens.some(c=>c.type==='adult' && c.edition===1) ? 1.1 : 1); }
    public get chickRate(): number { return this.naturalChickRate * (this.feedBoostTimer > 0 ? 2 : 1); }
    public get eggMarketMultiplier() {
        return Math.max(.55,1-Math.max(0,this.eggSales-12)*.015);
    }
    public eggPrice(breed: Breed, talent?: Talent): number {
        const base=(BREEDS[breed].price + (this.perks.harvest || 0) * 3) * (talent === 'fortune' ? 1.5 : 1);
        const market=this.contract?.key==='market' ? 2 : 1;
        return Math.max(1,Math.ceil(base*this.eggMarketMultiplier*market));
    }
    private mealEligible(egg: Egg): boolean {
        return !egg.incubating && egg.breed === 'common' && egg.cross === undefined && !egg.rare
            && egg.parentTalent !== 'fortune' && egg.parentTalent !== 'phoenix';
    }
    public get mealCost() { return Math.max(2, Math.ceil(this.towers.length / 4)); }
    public get mealEggs() { return this.commonEggs.length; }
    public get mealBlock(): string {
        if (openingGrowthLocked(this)) return "先熟悉堆塔 · 3分钟后开放养成";
        if (farmAccess(this)<UNLOCK.workshop) return `农场 Lv.${UNLOCK.workshop} 开放蛋餐`;
        if (this.waveState === 'over' || this.regrouping || this.awaitingReward) return '请先回到农场';
        if (this.journey.meal) return '本波已开餐，下一波可再做';
        if (!this.towers.length || this.towers.every(t => this.eggBoost(t) >= 1.1)) return '当前没有可受益的护卫';
        return this.mealEggs < this.mealCost ? `可用普通蛋 ${this.mealEggs}/${this.mealCost} 枚，暂时不够` : '';
    }
    public serveMeal(): boolean {
        if (this.mealBlock) return false;
        let needed = this.mealCost;
        this.eggs = this.eggs.filter(e => {
            if (!needed || !this.mealEligible(e)) return true;
            needed--; return false;
        });
        this.journey.meal = true;
        Sfx.playEggLaid();
        this.addFloatText('蛋餐助阵 · 本波护卫伤害 +10%', -100, 138, '#ffdc72', 19);
        return true;
    }
    public get eggIncome(): number {
        return this.eggs.reduce((n, egg) => n + (egg.incubating ? 0 : this.eggPrice(egg.breed, egg.parentTalent)), 0);
    }
    public rangeFor(t: Pick<Tower, 'range' | 'gear'> & Partial<Pick<Tower,'x'|'y'>>,at?:{x:number;y:number}): number {
        const spot=at || (t.x!==undefined && t.y!==undefined ? {x:t.x,y:t.y} : null);
        const terrain=spot && onPad(this.region.trails,spot) ? 1+HEIGHT_BONUS/100 : 1;
        const reach=Math.round(t.range * terrain * (1 + (this.perks.range || 0) * .1 + gearPercent(this.watch, t.gear?.[1]) / 100));
        return this.field.haze && this.book.lamp<=0 ? Math.min(hazeRange(this.field),reach) : reach;
    }
    public intervalFor(t: Pick<Tower, 'gear' | 'fireRate'> & Partial<Pick<Tower,'x'|'y'>>): number {
        const kit=bonus(t);
        const watch=(kit==='watch' || kit==='rally') && t.x!==undefined && t.y!==undefined &&
            distSq({x:t.x,y:t.y},CONFIG.COOP_POS)<=190*190 ? .06 : 0;
        const boost = this.perks.lastStand && this.coopHp <= this.coopMaxHp * .35 ? .4 : 0;
        return t.fireRate / (1 + watch + boost + (this.journey.haste > 0 ? .6 : 0)
            + this.nurtureSpeedBonus / 100 + gearPercent(this.watch, t.gear?.[2]) / 100);
    }
    /** The inherited nursery route makes grown chickens part of the battle build. */
    private get nurtureAdultBonus() {
        if (this.farm.path !== 2) return 0;
        const perAdult = Math.max(2, Math.floor(this.farm.benefit / 4));
        return Math.min(12, this.chickens.filter(c => c.type === 'adult').length * perAdult);
    }
    /** Visible nursery focus: damage is the legacy default, tempo trades damage for attack speed. */
    public get nurtureBonus() { return this.farm.nurtureFocus === 'damage' ? this.nurtureAdultBonus : 0; }
    public get nurtureSpeedBonus() { return this.farm.path === 2 && this.farm.nurtureFocus === 'tempo' ? this.nurtureAdultBonus : 0; }
    /**
     * A flock is an economy choice, not a free permanent multiplier. The first two adults and two chicks
     * are covered by the starter coop; crowding beyond that consumes
     * a small amount of wave income, making sell/keep/hatch decisions visible.
     */
    public get flockUpkeep(): number {
        const adults = this.chickens.filter(c => c.type === 'adult').length;
        const chicks = this.chickens.filter(c => c.type === 'chick').length;
        const crowding = Math.max(0, adults - 4) * 2;
        return Math.max(0, adults - 2) * 2 + crowding + Math.max(0, chicks - 2);
    }
    /** One deterministic sentence shared by HUD and settlement for the chosen farm route. */
    public get farmRouteReceipt(): string {
        return this.farmRouteSummary ? `经营路线 · ${this.farmRouteSummary}` : '';
    }
    public get farmRouteSummary(): string {
        const upkeep = this.flockUpkeep ? ` · 照料 -${this.flockUpkeep}G/波` : '';
        if (this.farm.path === 1) return `丰收传承 · 下蛋速度 +${this.farm.benefit}% · 卖蛋 +1能量${upkeep}`;
        if (this.farm.path === 2) {
            const focus = this.farm.nurtureFocus === 'tempo' ? '攻速' : '伤害';
            const value = this.farm.nurtureFocus === 'tempo' ? this.nurtureSpeedBonus : this.nurtureBonus;
            return `育雏传承 · ${focus} +${value}% · 成年鸡 ${this.chickens.filter(c=>c.type==='adult').length} 只${upkeep}`;
        }
        if (this.farm.path === 3) return `修缮传承 · 每波回春 +${this.farm.benefit}HP${upkeep}`;
        return '';
    }
    public setNurtureFocus(focus: 'damage' | 'tempo'): boolean {
        if (this.farm.path !== 2 || (focus !== 'damage' && focus !== 'tempo')) return false;
        if (this.farm.nurtureFocus === focus) return true;
        this.farm.nurtureFocus = focus;
        return true;
    }
    public get flockBonus() {
        const adults=this.chickens.filter(c => c.type === 'adult').length;
        // The first six hens define the flock build; later hens still matter, but with diminishing combat returns.
        const flock=this.perks.flock ? Math.min(18,Math.min(adults,6)*2+Math.max(0,adults-6)) : 0;
        return Math.min(24,flock+this.nurtureBonus);
    }
    public get goldBonus() { return this.perks.savings ? Math.min(20, 2 * Math.floor(this.gold / 50)) : 0; }
    public get interest() { return this.perks.savings ? Math.min(25, Math.floor(this.gold / 20)) : 0; }
    public bravery(t: {x: number; y: number}): number {
        let bonus = 0;
        for (const c of this.chickens) {
            if (c.type === 'adult' && c.talent === 'brave' && distSq(c, t) <= 185 * 185) bonus += 5;
            if (bonus === 15) break;
        }
        return bonus;
    }
    public damageFor(t: Pick<Tower, 'damage' | 'type' | 'gear'> & Partial<Pick<Tower,'x'|'y'|'fed'>>): number {
        const storm = this.weather.key === 'rain' && t.type === 'tesla';
        const brave = t.x === undefined || t.y === undefined ? 0 : this.bravery({ x: t.x, y: t.y });
        const extra = gearPercent(this.watch, t.gear?.[0]) + this.flockBonus + this.goldBonus + brave;
        const base = 1 + (this.perks.power || 0) * .15 + extra / 100;
        // Individual feeding lasts the run. A meal only fills the gap to +10% base damage.
        const boost = Math.max(base * (this.eggBoost(t) - 1), this.journey.meal ? .1 : 0);
        const job=this.book.training;
        const scale=job?.type===t.type ? (job.job==='vanguard' ? 1+power(this.farm.level)/100 : .95) : 1;
        return Math.round(t.damage * scale * (base + boost) * (storm ? 1.5 : 1) * (this.rallySeconds > 0 ? (bonus(t)==='rally' ? 1.5*1.15 : 1.5) : 1));
    }
    /** 蛋液强化：把囤着的普通蛋换成这位护卫本局的伤害。 */
    public eggBoost(t: Pick<Tower, 'fed'>): number {
        return 1 + (t.fed || 0) * CONFIG.EGG_FEED_STEP;
    }
    public get commonEggs(): Egg[] {
        return this.eggs.filter(e => this.mealEligible(e));
    }
    public get eggRoom(): number {
        return CONFIG.EGG_FEED_MAX;
    }
    /** 一次喂到上限，只吃未入孵的普通蛋；稀有蛋留给孵化或出售。 */
    public feedEggs(tower?: Tower): number {
        if (!tower || !this.towers.includes(tower) || this.awaitingReward || this.regrouping || this.waveState === 'over') return 0;
        const room = CONFIG.EGG_FEED_MAX - (tower.fed || 0);
        if (room <= 0) return 0;
        const stock = this.commonEggs.slice(0, room);
        if (!stock.length) return 0;
        const ids = new Set(stock.map(e => e.id));
        this.eggs = this.eggs.filter(e => !ids.has(e.id));
        tower.fed = (tower.fed || 0) + stock.length;
        this.rookie.done |= 64;
        this.spawnParticles(tower.x, tower.y, '#ffd061', 12);
        Sfx.playBuild();
        this.addFloatText(`${tower.fed >= CONFIG.EGG_FEED_MAX ? '蛋液灌满' : '蛋液强化'} · 伤害 +${Math.round(CONFIG.EGG_FEED_STEP * tower.fed * 100)}%`,
            tower.x, tower.y + 34, '#ffd061', 17);
        return stock.length;
    }
    private gainXP(amount: number): void {
        const oldTier=this.farm.tier, before=farmAccess(this);
        const levels = this.farm.add(amount);
        if (!levels) return;
        if (this.farm.tier!==oldTier && !this.construction) {
            this.construction={start:this.sceneTime,from:this.nestCapacity,to:this.nestCapacity,tier:this.farm.tier};
        }
        this.coopMaxHp += 30 * levels;
        if (this.coopHp > 0) this.coopHp += 30 * levels;
        this.spawnParticles(CONFIG.COOP_POS.x, 100, '#ffcb4d', 28);
        const unlocked = Object.values(CONFIG.TOWERS).find(def => def.unlock === this.farm.level);
        const features=newUnlocks(this,before);
        if (unlocked && !features.includes(unlocked.name)) features.push(unlocked.name);
        if (features.length) this.addFloatText(`已解锁 · ${features.join('、')}`, -100, 169, '#fff1a8', 18);
        this.addFloatText(`农场升级 Lv.${this.farm.level} · ${COOPS[this.farm.tier].name}`, -100, 140, '#ffd05a', 23);
    }
    public choose(key: Perk): boolean {
        if (this.journey.settlement || !this.choices.includes(key) || this.chestReady) return false;
        this.perks[key] = (this.perks[key] || 0) + 1;
        this.choices = [];
        this.rookie.done |= 8;
        this.addFloatText(`获得强化 · ${PERKS[key].name}`, -100, 130, '#ffda84', 22);
        return true;
    }
    public continueJourney(hunt=false): boolean {
        if (!this.journey.settlement || typeof hunt!=='boolean' || !this.circuit || this.wave%5!==1) return false;
        const h=this.watch.hunt;
        h.active=hunt;h.last=0;
        if (!hunt) h.streak=0;
        this.journey.settlement=null;
        return true;
    }
    public get chestGold(): number { return this.chests * CHEST_GOLD; }
    public get chestXP(): number { return this.chests * CHEST_XP; }
    public openChests(): boolean {
        if (!this.chestReady) return false;
        const gold = this.chestGold, xp = this.chestXP;
        this.chests = 0;
        this.gold += gold;
        this.gainXP(xp);
        this.coins.chest(gold);
        this.addFloatText(`宝箱 · +${xp} 经验`, -100, 185, '#ffda84', 19);
        return true;
    }

    // 经济与基础属性
    public errandWave = 0;
    public regrouping = false;
    public get canRunErrand(): boolean {
        return this.chickens.length === 1 && !this.awaitingReward && this.errandWave !== this.wave && !this.regrouping;
    }
    public finishErrand(): boolean {
        if (!this.canRunErrand) return false;
        this.errandWave = this.wave;
        this.gold += CONFIG.ERRAND_GOLD;
        if (this.waveState === 'over') {
            // Resume the remaining attackers instead of spawning another copy of the wave and its loot.
            this.waveState = this.spawnQueue.length ? 'spawning' : 'fighting';
            this.coopHp = Math.ceil(this.coopMaxHp * .4);
            this.coopBrokenNotified = false;
            this.hitStopTimer = 0;
            for (const enemy of this.enemies) enemy.atkTimer = 0;
        }
        this.regrouping = true;
        this.floatingTexts = [];
        return true;
    }
    public get yardBounds() {
        const b=CONFIG.YARD_BOUNDS, width=this.farm.pasture*26;
        return width ? {...b,minX:b.minX-width,maxX:b.maxX+width,minY:b.minY-this.farm.pasture*8} : b;
    }
    public get nestCapacity() { return CONFIG.NESTS[this.farm.nestLevel - 1].capacity + this.farm.pasture*4; }
    public get nextNest() {
        const next=CONFIG.NESTS[this.farm.nestLevel];
        return next && {...next,capacity:next.capacity+this.farm.pasture*4};
    }
    public get nestFull() { return this.chickens.length >= this.nestCapacity; }
    /** Eggs need a finite basket as well as finite chicken beds; otherwise unsold eggs become an unbounded bank. */
    public get eggStorageCapacity() { return this.currentIncubator.capacity + 6 + this.farm.pasture * 2; }
    public get eggStorageFull() { return this.eggs.length >= this.eggStorageCapacity; }
    // 入孵先占位，但只有实际鸡数到达上限才停产。
    public get freeBeds() {
        return Math.max(0, this.nestCapacity - this.chickens.length - this.eggs.filter(e => e.incubating).length);
    }
    public get noBedHint() {
        return this.nestFull ? '鸡窝已满，卖鸡或扩建后继续' : '空位已留给孵化中的小鸡';
    }
    public expandNest(): boolean {
        const next = this.nextNest;
        if (!next || this.waveState === 'over' || this.gold < next.price) return false;
        this.gold -= next.price;
        this.construction={start:this.sceneTime,from:this.nestCapacity,to:next.capacity,tier:this.farm.tier};
        this.farm.nestLevel++;
        Sfx.playBuild();
        return true;
    }
    public gold = CONFIG.INIT_GOLD;
    public coopHp = CONFIG.INIT_COOP_HP + this.farm.hpBonus;
    public coopMaxHp = CONFIG.INIT_COOP_HP + this.farm.hpBonus;

    public fortifications = 0;
    public get fortified() { return this.fortifications >= CONFIG.FORTIFY_LIMIT; }
    public get fortifyLimit() {
        return Math.max(0,Math.min(CONFIG.FORTIFY_LIMIT - this.fortifications, Math.floor(this.gold / CONFIG.FORTIFY_PRICE)));
    }
    public fortify(count = 1): boolean {
        if (this.waveState === 'over' || !Number.isSafeInteger(count) || count < 1 || count > this.fortifyLimit) return false;
        this.gold -= CONFIG.FORTIFY_PRICE * count;
        this.fortifications += count;
        this.coopMaxHp += CONFIG.FORTIFY_HP * count;
        this.coopHp += CONFIG.FORTIFY_HP * count;
        Sfx.playBuild();
        return true;
    }

    public get repairLimit() {
        return Math.max(0,Math.min(Math.ceil((this.coopMaxHp-this.coopHp)/CONFIG.REPAIR_HP),Math.floor(this.gold/CONFIG.REPAIR_PRICE)));
    }
    public repairCoop(count = 1): boolean {
        if (this.waveState === 'over' || !Number.isSafeInteger(count) || count < 1 || count > this.repairLimit) return false;
        this.gold -= count * CONFIG.REPAIR_PRICE;
        this.coopHp = Math.min(this.coopHp + count * CONFIG.REPAIR_HP, this.coopMaxHp);
        Sfx.playBuild();
        return true;
    }

    // 鸡与蛋
    public chickens: Chicken[] = [];
    public eggs: Egg[] = [];
    public get incubatorLevel() { return this.farm.incubatorLevel; }
    public autoHatch = false;
    public autoSell = false;
    public feedBoostTimer = 0;
    // The egg market saturates during a run; hatching and feeding do not consume this meter.
    public eggSales = 0;

    // 自由部署的防御装备列表
    public towers: Tower[] = [];
    public bullets: Bullet[] = [];
    public enemies: Enemy[] = [];
    public floatingTexts: FloatingText[] = [];
    public particles: Particle[] = [];

    // 波次管理
    public wave = 1;
    public waveState: 'prepare' | 'spawning' | 'fighting' | 'over' = 'prepare';
    public waveTimer = 25;       // 第一波准备时间25秒，让玩家有充分时间查看和布置
    public spawnQueue: Arrival[] = [];
    public get packWarning() {
        const next=this.spawnQueue[0];
        return this.waveState==='spawning' && this.spawnTimer<=3 && next?.signal ? next : undefined;
    }
    public spawnTimer = 0;
    public routeWarningTimer = 0;
    public hitStopTimer = 0;
    // -1 可用，正数为剩余秒数，0 表示本波已用。
    public rallySeconds = -1;
    public get canRally(): boolean {
        return !this.regrouping && this.rallySeconds < 0 && !this.awaitingReward && this.coopHp > 0
            && (this.waveState === 'spawning' || this.waveState === 'fighting')
            && this.enemies.some(e => !e.dead);
    }
    public rally(): boolean {
        if (!this.canRally) return false;
        this.rallySeconds = 5;
        command(this);
        if (this.season===1) this.journey.energy=Math.min(100,this.journey.energy+5);
        this.rookie.done |= 4;
        this.addFloatText('全员鼓舞 · 伤害 +50%', CONFIG.COOP_POS.x, 155, '#ffe17b', 20);
        Sfx.playBuild();
        return true;
    }
    public get rushCountdown(): number {
        return this.waveState === 'spawning' && this.spawnQueue[0]?.rush && this.spawnTimer <= 3
            ? Math.ceil(this.spawnTimer) : 0;
    }
    public get threatened(): boolean {
        return this.enemies.some(e => !e.dead && distSq(e, CONFIG.COOP_POS) < 100 * 100);
    }

    // 时间倍速
    public timeScale = 1;
    private weatherSeconds = 0;
    public get weather() { return forecast(this, this.weatherSeconds); }

    // 唯一ID生成器
    private nextId = 1;

    // 飘字防叠与状态防抖
    private lastCoopHitTextTime = 0;
    private coopBrokenNotified = false;

    constructor() {
        this.init();
    }

    // Store only data needed to resume a run. Rendering caches and audio are transient.
    public snapshot() {
        return {
            reports:this.reports, field:this.field, watch:this.watch, pass:this.pass, daily:this.daily, manor:this.manor, book:this.book, rookie: this.rookie, journal: this.journal, journey: this.journey, bag: this.bag, foundGear: this.foundGear, phoenixUsed: this.phoenixUsed,
            album: this.album, farm: this.farm, perks: this.perks, choices: this.choices, chests: this.chests,
            errandWave: this.errandWave, regrouping: this.regrouping,
            gold: this.gold, coopHp: this.coopHp, coopMaxHp: this.coopMaxHp,
            chickens: this.chickens, eggs: this.eggs, fortifications: this.fortifications,
            autoHatch: this.autoHatch, autoSell: this.autoSell, feedBoostTimer: this.feedBoostTimer, eggSales: this.eggSales,
            towers: this.towers, enemies: this.enemies, bullets: this.bullets,
            wave: this.wave, waveState: this.waveState, waveTimer: this.waveTimer,
            rallySeconds: this.rallySeconds, spawnTimer: this.spawnTimer, spawnQueue: this.spawnQueue, timeScale: this.timeScale,
            weatherSeconds: this.weatherSeconds, nextId: this.nextId,
            nearDeathTriggered: this.nearDeathTriggered, nearDeathRecovered: this.nearDeathRecovered,
            nearDeathWave: this.nearDeathWave, nearDeathMinRatio: this.nearDeathMinRatio, nearDeathLionId: this.nearDeathLionId,
        };
    }

    public restore(data: ReturnType<Sim['snapshot']>): void {
        this.resetCues();
        this.motions.clear();
        this.relicNotice=null;
        this.reveal=null; this.revealQueue=[]; this.highlights=[]; this.combo=this.comboTime=0;
        this.intents.clear(); this.instinctClock=0;
        this.traitIntentSeen.clear();
        this.sunrise.life=0;
        const fields = this.snapshot();
        for (const key of Object.keys(fields)) {
            if (key !== 'farm' && data[key] !== undefined) this[key] = data[key];
        }
        const profile = new Farm();
        for (const key of Object.keys(profile)) profile[key] = data.farm[key];
        if (profile.nurtureFocus !== 'damage' && profile.nurtureFocus !== 'tempo') profile.nurtureFocus = 'damage';
        this.farm = profile;
        this.impacts = [];
        for (const tower of this.towers) {
            this.tune(tower);
            tower.cooldownTimer = Math.min(tower.cooldownTimer, tower.fireRate);
            if (tower.fed) tower.fed = Math.max(0, Math.min(CONFIG.EGG_FEED_MAX, Math.floor(tower.fed)));
        }
        this.floatingTexts = [];
        this.particles = [];
        this.hitStopTimer = 0;
    }

    public get legacyBlock(): string {
        if (this.farm.level!==MAX_LEVEL) return '农场达到 30 级后开放';
        if (this.wave<=STORY_WAVES || this.farm.bestWave<STORY_WAVES) return '本局守住第 30 波，进入无尽后可传承';
        if (!this.arranging) return '完成结算后，在备战时传承';
        if (this.album.pending) return '先重连鸡栏，确认上次结算';
        if (this.farm.reputation<LEGACY_COST) return `还需 ${LEGACY_COST-this.farm.reputation} 点声望`;
        return '';
    }
    public inherit(path:number,generation:number): boolean {
        if (this.legacyBlock || !Number.isInteger(path) || path<1 || path>=PATHS.length || generation!==this.farm.generation) return false;
        this.farm.generation++;
        this.farm.path=path;
        this.init();
        return true;
    }

    /**
     * Fast, idempotent recovery from a lost run. This path never grants a
     * settlement, chest, wave payout or XP; a second click is rejected because
     * init() has already returned the simulator to the prepare state.
     */
    public restartAfterDefeat(): boolean {
        if (this.waveState !== 'over') return false;
        this.init();
        return true;
    }

    public init(): void {
        this.resetCues();
        this.sunrise.life=0;
        this.field=fieldOrders();
        this.watch.hunt.active=false;this.watch.hunt.streak=this.watch.hunt.last=0;
        this.watch.trial=0; this.watch.evolution=''; this.watch.plan=''; this.watch.last=-1;
        this.reports=reports();
        this.book={...flockBook(),training:this.book.training,seen:this.book.seen,misses:this.book.misses};
        this.intents.clear(); this.instinctClock=0;
        const { missed, kingMisses, seen, claimed, fangs, quills } = this.journey;
        this.journey = { ...journey(), missed, kingMisses, seen, claimed, fangs, quills };
        this.motions.clear();
        this.reveal = null;
        this.relicNotice=null;
        this.revealQueue=[]; this.highlights=[]; this.combo=this.comboTime=0;
        this.towers.forEach(t => this.reclaim(t));
        this.phoenixUsed = false;
        this.errandWave = 0;
        this.regrouping = false;
        this.impacts = [];
        this.perks = {};
        this.choices = [];
        this.chests = 0;
        this.spawnTimer = 0;
        this.rallySeconds = -1;
        const prestige = rank(this.album) - 1;
        this.gold = CONFIG.INIT_GOLD + this.farm.goldBonus + prestige;
        this.coopHp = CONFIG.INIT_COOP_HP + this.farm.hpBonus + 5 * prestige;
        this.coopMaxHp = CONFIG.INIT_COOP_HP + this.farm.hpBonus + 5 * prestige;
        this.fortifications = 0;
        this.autoHatch = false;
        this.autoSell = false;
        this.feedBoostTimer = 0;
        this.eggSales = 0;
        this.timeScale = 1;
        this.weatherSeconds = 0;
        this.coopBrokenNotified = false;
        this.lastCoopHitTextTime = 0;
        this.routeWarningTimer = 0;
        this.hitStopTimer = 0;
        this.nearDeathTriggered = false;
        this.nearDeathRecovered = false;
        this.nearDeathWave = 0;
        this.nearDeathMinRatio = 1;
        this.nearDeathCueLife = 0;
        this.nearDeathActive = false;
        this.nearDeathGuard = false;
        this.nearDeathRecoveryTimer = 0;

        // The saved breeder replaces one starter. Carry the breed and talent, never a production timer.
        const breeder = this.chickens.find(c => c.breeder && c.type === 'adult');
        this.chickens = [];
        for (let i = 0; i < CONFIG.INIT_ADULT_CHICKENS; i++) {
            const hen = this.addChicken('adult')!;
            // Only the two starter hens have an egg already on the way. No recurring multiplier.
            hen.eggTimer=Math.max(0,this.currentIncubator.eggInterval-(16+i*12));
            if (i === 0 && breeder) {
                hen.breed = breeder.breed;
                hen.talent = breeder.talent;
                hen.edition = breeder.edition; hen.mutation = breeder.mutation; hen.trait=breeder.trait; hen.line=breeder.line;
                hen.callSign=breeder.callSign;hen.love=breeder.love;hen.history={...breeder.history};
                hen.breeder = hen.locked = true;
            }
        }

        // 初始赠送2只黄色小鸡（可直接卖12G/只换24G，或等长大产蛋）
        for (let i = 0; i < (CONFIG.INIT_CHICKS || 2); i++) {
            this.addChicken('chick');
        }

        // Start on both sides of the steps, clear of the egg stack and the sentries.
        const spots=[[-210,-39],[5,-50],[-155,-66],[-31,-35]];
        this.chickens.forEach((c,i)=>{
            if (!spots[i]) return;
            [c.x,c.y]=spots[i];c.facingLeft=c.x>-100;
        });

        // 开局赠送6枚鲜鸡蛋（可直接卖18G或立即放入孵化）
        this.eggs = [];
        for (let i = 0; i < CONFIG.INIT_EGGS; i++) {
            this.eggs.push({
                id: this.nextId++,
                breed: 'common',
                incubating: false,
                incTimer: 0,
                incTotalTime: this.currentIncubator.hatchDuration,
                incubatorId: 1,
            });
        }

        // 开局赠送2门前线自动化防守装备
        this.towers = [];
        for (const st of CONFIG.STARTER_TOWERS) {
            const def = CONFIG.TOWERS[st.type];
            this.towers.push({
                id: this.nextId++,
                type: st.type,
                level: 1,
                x: st.x,
                y: st.y,
                range: def.range,
                damage: def.damage,
                fireRate: def.fireRate,
                cooldownTimer: 0,
                recoilTimer: 0,
                angle: 0,
                targetEnemyId: null,
                canTargetAir: def.canTargetAir,
                canTargetGround: def.canTargetGround,
                cost: def.cost,
                totalInvested: def.cost,
            });
        }

        this.bullets = [];
        this.enemies = [];
        this.floatingTexts = [];
        this.particles = [];

        this.wave = 1;
        this.waveState = 'prepare';
        this.waveTimer = 25;
        this.spawnQueue = [];

        this.addFloatText(`农场 Lv.${this.farm.level} · ${this.gold}G · 6 枚蛋 · 3 位护卫`, 0, 85, '#4ade80', 20);
    }

    /** 当前孵化器规格 */
    public get currentIncubator() {
        return CONFIG.INCUBATORS[this.incubatorLevel - 1] || CONFIG.INCUBATORS[0];
    }

    /** 添加大鸡或小鸡 */
    public addChicken(type: 'adult' | 'chick', x?: number, y?: number, breed: Breed = 'common'): Chicken | null {
        if (this.nestFull) return null;
        const yard = this.yardBounds;
        const c: Chicken = {
            id: this.nextId++,
            type, breed, trait:(this.nextId-1)%3,
            age: 0,
            raising: type === 'adult',
            eggTimer: rnd(0, 30), // 初始给点随机偏置，避免扎堆同时下蛋
            x: x ?? rnd(yard.minX, yard.maxX),
            y: y ?? rnd(yard.minY, yard.maxY),
            targetX: rnd(yard.minX, yard.maxX),
            targetY: rnd(yard.minY, yard.maxY),
            animTimer: rnd(0, 10),
            peckTimer: 0,
            facingLeft: Math.random() > 0.5,
        };
        c.callSign=nextName(c,this.chickens);c.love=0;c.history=newHistory(this.journal.day);
        this.chickens.push(c);
        return c;
    }

    /** 产出一颗蛋 */
    public layEgg(x: number, y: number, breed: Breed = 'common', parentTalent?: Talent, mother?:Chicken): boolean {
        if (this.nestFull || this.eggStorageFull) return false;
        const inc = this.currentIncubator;
        const incubatingCount = this.eggs.filter((e) => e.incubating).length;
        const canAutoHatch = this.autoHatch && farmAccess(this)>=UNLOCK.workshop && incubatingCount < inc.capacity && this.chickens.length + incubatingCount < this.nestCapacity;

        const egg: Egg = {
            id: this.nextId++,
            breed, parentTalent,
            incubating: canAutoHatch,
            incTimer: 0,
            incTotalTime: inc.hatchDuration,
            incubatorId: 1,
        };

        if (mother) {
            mother.history.eggs++;
            egg.mother=mother.id;egg.motherName=mother.callSign;
        }
        this.eggs.push(egg);
        Sfx.playEggLaid();
        this.addFloatText(`${BREEDS[breed].name}蛋 · ${this.eggPrice(breed, parentTalent)}G`, x + rnd(-8, 8), y + 20 + rnd(-4, 4), '#fbbf24', 16);

        if (this.autoSell && !canAutoHatch) {
            this.sellEgg(egg.id);
        }
        return true;
    }

    /** Selling eggs through the harvest legacy also charges the run's skill meter. */
    private grantHarvestEnergy(count: number): number {
        if (this.farm.path !== 1 || count < 1) return 0;
        const gained = Math.min(count, 100 - this.journey.energy);
        if (gained > 0) {
            this.journey.energy += gained;
            this.addFloatText(`丰收供能 +${gained} 能量`, -100, 105, '#9bffc3', 16);
        }
        return gained;
    }

    /** 按品种卖掉指定的蛋 */
    public sellEgg(eggId: number): boolean {
        const idx = this.eggs.findIndex((e) => e.id === eggId);
        if (idx >= 0 && !this.eggs[idx].incubating) {
            const value = this.eggPrice(this.eggs[idx].breed, this.eggs[idx].parentTalent);
            this.eggs.splice(idx, 1);
            this.gold += value;
            this.eggSales++;
            this.grantHarvestEnergy(1);
            Sfx.playSell();
            this.addFloatText(`+${value}G 卖蛋`, rnd(-15, 15), 70 + rnd(-6, 6), '#facc15', 15);
            return true;
        }
        return false;
    }

    // Preserve inventory order within each group, and always reserve the last adult.
    public saleStock(kind: Chicken['type'] | 'egg') {
        const ordinary: number[] = [], special: number[] = [];
        const prices = new Map<number, number>();
        if (kind === 'egg') {
            for (const e of this.eggs) if (!e.incubating) {
                (this.mealEligible(e) && e.edition === undefined ? ordinary : special).push(e.id);
                prices.set(e.id, this.eggPrice(e.breed, e.parentTalent));
            }
        } else {
            for (const c of this.chickens) {
                if (c.type !== kind || c.locked || c.breeder || (kind === 'chick' && c.raising)) continue;
                const rare = c.breed !== 'common' || c.mutation || c.edition !== undefined || c.line !== undefined || c.talent === 'phoenix';
                (rare ? special : ordinary).push(c.id);
                prices.set(c.id, kind === 'chick' ? CONFIG.CHICK_PRICE : CONFIG.ADULT_PRICE);
            }
        }
        const ids = ordinary.concat(special);
        if (kind === 'adult' && ids.length === this.chickens.filter(c => c.type === 'adult').length) ids.pop();
        const totals = [0];
        for (const id of ids) totals.push(totals[totals.length-1] + prices.get(id)!);
        return { ids, totals, ordinary: Math.min(ordinary.length, ids.length) };
    }

    public sellBatch(kind: Chicken['type'] | 'egg', count: number): number {
        if (this.waveState === 'over' || !Number.isSafeInteger(count) || count < 1) return 0;
        const stock = this.saleStock(kind);
        if (count > stock.ids.length) return 0;
        const ids = new Set(stock.ids.slice(0,count));
        if (kind === 'egg') this.eggs = this.eggs.filter(e => !ids.has(e.id));
        else this.chickens = this.chickens.filter(c => !ids.has(c.id));
        const total = stock.totals[count];
        this.gold += total;
        if (kind === 'egg') {
            this.eggSales += count;
            this.grantHarvestEnergy(count);
        }
        Sfx.playSell();
        const label = kind === 'egg' ? '枚鸡蛋' : kind === 'chick' ? '只小鸡' : '只大鸡';
        this.addFloatText(`+${total}G 卖出${count}${label}`, rnd(-15, 15), 70, '#4ade80', 18);
        return total;
    }

    public sellAllEggs(): number {
        return this.sellBatch('egg', this.saleStock('egg').ids.length);
    }

    /** 将库存中的蛋放入孵化器孵化小鸡 */
    public hatchAllEggs(): number {
        // The opening gate hides the growth panel; it must not discard the egg
        // economy underneath it. Queued eggs may incubate in the background so
        // the first post-opening hatch still lands as a memorable payoff.

        const inc = this.currentIncubator;
        let count = 0;
        const occupied = this.eggs.filter(e => e.incubating).length;
        const slots = Math.min(inc.capacity, this.nestCapacity - this.chickens.length) - occupied;
        for (const egg of this.eggs) {
            if (count >= slots) break;
            if (!egg.incubating) {
                egg.incubating = true;
                egg.incTimer = 0;
                egg.incTotalTime = inc.hatchDuration;
                count++;
            }
        }
        if (count > 0) {
            this.rookie.done |= 1;
            this.addFloatText(`${count}颗蛋已入孵!`, 0, 80, '#60a5fa', 16);
        }
        return count;
    }

    public sellAllChicks(): number {
        return this.sellBatch('chick', this.saleStock('chick').ids.length);
    }

    /** 将尚未选择去向的小鸡全部转入自然饲养。 */
    public startRaisingAllChicks(): number {
        let count = 0;
        for (const chick of this.chickens) {
            if (chick.type === 'chick' && !chick.raising) {
                chick.raising = true;
                chick.age = 0;
                count++;
            }
        }
        if (count > 0) {
            Sfx.playBuild();
            this.rookie.done |= 1;
            this.addFloatText(`🐥 ${count}只小鸡开始饲养`, CONFIG.COOP_POS.x, 85, '#86efac', 18);
        }
        return count;
    }

    /** 购买成长饲料：不是成长前提，只在一段时间内加速。 */
    public buyGrowthFeed(count = 1): boolean {
        if (this.waveState === 'over' || !Number.isSafeInteger(count) || count < 1) return false;
        const cost = CONFIG.FEED_PRICE * count;
        if (this.gold < cost) {
            this.addFloatText(`金币不足，需要 ${cost}G`, CONFIG.COOP_POS.x, 80, '#ef4444', 16);
            return false;
        }
        const raisingCount = this.chickens.filter((c) => c.type === 'chick' && c.raising).length;
        if (raisingCount === 0) {
            this.addFloatText('先选择要饲养的小鸡', CONFIG.COOP_POS.x, 80, '#f59e0b', 16);
            return false;
        }
        this.gold -= cost;
        this.feedBoostTimer += 60 * count; this.book.grain=6;
        Sfx.playSell();
        this.addFloatText('🌾 饲料加速 60秒 ×2', CONFIG.COOP_POS.x, 85, '#fbbf24', 18);
        return true;
    }

    public sellOneAdult(): boolean {
        return this.sellBatch('adult', 1) > 0;
    }

    /** 升级孵化器 */
    public upgradeIncubator(): boolean {
        if (openingGrowthLocked(this) || farmAccess(this)<UNLOCK.workshop || this.incubatorLevel >= CONFIG.INCUBATORS.length) return false;
        const nextInc = CONFIG.INCUBATORS[this.incubatorLevel];
        if (this.gold >= nextInc.upgradeCost) {
            this.gold -= nextInc.upgradeCost;
            this.farm.incubatorLevel++;
            Sfx.playBuild();
            this.addFloatText(`🔥 升级: ${nextInc.name}!`, 0, 90, '#a855f7', 20);
            return true;
        }
        return false;
    }

    public get arranging(): boolean {
        return this.waveState === 'prepare' && !this.regrouping && !this.awaitingReward;
    }

    public placementError(x: number, y: number, moving?: Tower): string {
        const b = CONFIG.GROUND_BOUNDS, gate = CONFIG.COOP_FORBIDDEN;
        if (!Number.isFinite(x) || !Number.isFinite(y) || x < b.minX || x > b.maxX || y < b.minY || y > b.maxY) return '超出农场地面范围';
        if (x >= gate.minX && x <= gate.maxX && y >= gate.minY && y <= gate.maxY) return '鸡舍门前禁止堵塞';
        if (this.towers.some(t => t !== moving && distSq({x,y}, t) < 36*36)) return '与已有护卫太近';
        return '';
    }

    public canMove(t:Tower) {
        return this.arranging || (!this.regrouping && !this.awaitingReward && this.waveState!=='over'
            && ((!!this.field.front && !this.field.front.moved && inFront(this.field,t)) || !!threatenedByTiger(this,t)));
    }
    public moveError(t:Tower,x:number,y:number) {
        const tiger=!this.arranging && threatenedByTiger(this,t);
        return this.placementError(x,y,t) || (!this.arranging && (inFront(this.field,{x,y}) || (tiger && withinMark(tiger,{x,y})))?'请移到预警圈外':'');
    }
    // A move only commits at a legal destination. The original guard stays on duty until then.
    public moveGuard(t: Tower, x: number, y: number): boolean {
        if (!this.canMove(t) || !this.towers.includes(t) || this.moveError(t,x,y)) return false;
        if (!this.arranging) {
            if (this.field.front && inFront(this.field,t)) this.field.front.moved=true;
            this.addFloatText('紧急移防',x,y+54,'#a2ffdc',17);
        }
        t.x = x; t.y = y;
        this.spawnParticles(x,y,'#bcf0a3',8);
        Sfx.playBuild();
        return true;
    }

    public repairQuote() {
        let count = 0, cost = 0;
        for (const t of this.towers) if (t.wear) { count++; cost += repairPrice(t); }
        return { count, cost };
    }

    public repairFormation(): boolean {
        if (!this.arranging) return false;
        const { count, cost } = this.repairQuote();
        if (!count || this.gold < cost) return false;
        this.gold -= cost;
        for (const t of this.towers) if (t.wear) {
            delete t.wear;
            this.spawnParticles(t.x,t.y,'#98ffbf',4);
        }
        this.addFloatText(`已修复 ${count} 座 · −${cost}G`,-100,130,'#a7ffbd',16);
        Sfx.playBuild();
        return true;
    }

    /** 自由地面放置防御装备 */
    public placeTower(x: number, y: number, type: TowerType): boolean {
        const def = CONFIG.TOWERS[type];
        if (!def || this.towers.length >= CONFIG.GUARD_LIMIT) return false;
        const openingLock = rookieTowerLock(this,type);
        if (openingLock) {
            this.addFloatText(openingLock,x,y+25,"#f0b429",16);
            return false;
        }
        const price = this.guardCost(type);
        if (this.farm.level < (def.unlock || 1)) return false;

        if (this.gold < price) {
            this.addFloatText(`金币不足需要 ${price}G!`, x, y + 25, '#ef4444', 16);
            return false;
        }

        const error = this.placementError(x,y);
        if (error) {
            this.addFloatText(error, x, y + 25, '#ef4444', 16);
            return false;
        }

        this.gold -= price;
        const tower: Tower = {
            id: this.nextId++,
            type,
            level: 1,
            x,
            y,
            range: def.range,
            damage: def.damage,
            fireRate: def.fireRate,
            cooldownTimer: 0,
            recoilTimer: 0,
            angle: 0,
            targetEnemyId: null,
            canTargetAir: def.canTargetAir,
            canTargetGround: def.canTargetGround,
            cost: price,
            totalInvested: price,
        };
        this.towers.push(tower);
        // The first purchase is the opening beat. Shorten the long setup window immediately
        // so a new player sees the first fight while the purchase feedback is still fresh.
        if (this.rookie.guided && this.wave===1 && !this.farm.bestWave && this.arranging
            && this.towers.length===CONFIG.STARTER_TOWERS.length+1) {
            this.waveTimer=Math.min(this.waveTimer,9);
        }
        Sfx.playBuild();
        this.spawnParticles(x, y, '#38bdf8', 14);
        this.addFloatText(`🔨 部署: ${def.name}!`, x, y + 30, '#38bdf8', 16);
        const firstDeploy=this.rookie.first && this.rookie.first.at[0]<0;
        if (firstDeploy) {
            this.rookie.first!.at[0]=Math.floor(this.rookie.first!.seconds);
            this.gold+=10;
            this.gainXP(5);
            this.addFloatText('首防补给 +10G · +5经验',x,y+54,'#f0b429',17);
            Sfx.playTreasure();
        }
        return true;
    }

    public towerUpgradeCost(tower: Tower): number {
        // Early upgrades teach the loop; Lv.4+ deliberately competes with farm growth.
        const multipliers = [.8, 1.6, 3.0, 7.0, 11.0, 16.0];
        return Math.round(CONFIG.TOWERS[tower.type].cost * (multipliers[tower.level - 1] || 10.0));
    }

    public specialize(t:Tower,alternate:boolean):boolean {
        if (!this.arranging || !this.towers.includes(t) || t.level<3 || !!t.alternate===alternate) return false;
        t.alternate=alternate;
        this.tune(t);
        this.addFloatText((alternate?ALTERNATE:EVOLUTION)[t.type].name,t.x,t.y+52,'#ffe5ab',16);
        return true;
    }
    /** 升级已有防御塔 */
    public upgradeTower(towerId: number,alternate=false): boolean {
        const tower = this.towers.find((t) => t.id === towerId);
        if (!tower || tower.level >= this.guardCap) return false;

        const cost = this.towerUpgradeCost(tower);
        if (this.gold < cost) return false;

        this.gold -= cost;
        if (tower.level===2) tower.alternate=alternate;
        tower.level++;
        tower.totalInvested += cost;
        this.tune(tower);
        tower.recoilTimer = 0;

        Sfx.playBuild();
        this.spawnParticles(tower.x, tower.y, '#fbbf24', 18);
        const path=(tower.alternate?ALTERNATE:EVOLUTION)[tower.type];
        this.addFloatText(tower.level === 5 ? `觉醒 · ${path.name}` : tower.level === 3 ? `进化 · ${path.name}` : `强化 Lv.${tower.level}!`, tower.x, tower.y + 30, '#f59e0b', 18);
        return true;
    }

    public repairGuard(t: Tower): boolean {
        const cost = repairPrice(t);
        if (!this.towers.includes(t) || !t.wear || this.gold < cost || this.waveState === 'over') return false;
        this.gold -= cost;
        delete t.wear;
        this.addFloatText('修复完成',t.x,t.y+44,'#98ffbf',15);
        Sfx.playBuild();
        return true;
    }

    public hitGuard(t: Tower, amount: number): void {
        if (!this.towers.includes(t) || this.coopHp <= 0 || !Number.isSafeInteger(amount) || amount <= 0) return;
        const job=this.book.training;
        if (job?.type===t.type) amount=Math.max(1,Math.round(amount*(job.job==='warden' ? 1-armor(this.farm.level)/100 : 1.2)));
        const kit=bonus(t);
        if (kit==='ward' || kit==='majesty') {
            const reduced=Math.max(1,Math.round(amount*.8));
            if (reduced<amount) this.relicCue('ward',t,kit==='majesty');
            amount=reduced;
        }
        if (shielded(this,t)) {
            amount=Math.max(1,Math.round(amount*.65));
            this.teamCue(TEAMS[0],t,40);
        }
        t.wear = (t.wear || 0) + amount;
        charge(t,8);
        this.guardHits.set(t,this.sceneTime);
        if (t.wear < guardHP(t)) {
            this.addFloatText(`耐久 −${amount}`,t.x,t.y+47,'#ffab66',14);
            return;
        }
        this.reports.current.fallen++;
        this.reclaim(t);
        this.towers.splice(this.towers.indexOf(t),1);
        this.spawnParticles(t.x,t.y,'#f39242',15);
        this.addFloatText(`${CONFIG.TOWERS[t.type].name}失守`,t.x,t.y+52,'#ff8264',18);
    }

    /** 主动拆除时扣除未修复的损耗，战损不返金币。 */
    public sellTower(towerId: number): boolean {
        const idx = this.towers.findIndex((t) => t.id === towerId);
        if (idx < 0) return false;

        const tower = this.towers[idx];
        this.reclaim(tower);
        const refund = salvage(tower);
        this.gold += refund;
        this.towers.splice(idx, 1);

        Sfx.playSell();
        this.addFloatText(`+${refund}G 拆除回收`, tower.x, tower.y + 30, '#94a3b8', 16);
        return true;
    }

    /** 立即开始下一波 */
    public startNextWave(): void {
        if (this.regrouping) return;
        if (!this.awaitingReward && this.waveState === 'prepare' && this.waveTimer > 1.2) {
            this.waveTimer = Math.min(this.waveTimer, 1.2);
            this.routeWarningTimer = 1.2;
            this.gold += 10;
            this.addFloatText('+10G 快速迎敌奖励', 0, 60, '#facc15', 18);
        }
    }

    /** 每五波一个循环：试探、增援、突袭、整备、双首领。 */
    public get waveTheme(): string {
        const beat=WAVE_BEATS[this.wave];
        if (beat) return beat.name;
        const king=kingFor(this.wave);
        if (king) return king.name;
        if (this.wave === 6) return '灰狼冲刺';
        return WAVE_PACE[this.wave % 5].name;
    }

    /** 前两波逐只引入飞禽；每批先走地面，再由空中追上。 */
    private setupWave(w: number): void {
        this.spawnQueue = [];
        const phase = w % 5;
        const raid=this.journey.raid;
        for (let i = 0; i < raid; i++) this.spawnQueue.push({kind:'wolf',delay:.78,rush:i===0});
        this.journey.raid = 0;
        const ground = 4 + w * 2,
            air = w === 2 ? 2 : w === 8 ? 14 : Math.floor(w * 1.5);
        const batches = Math.min(6, 2 + Math.floor(w / 4)) - (phase === 3 && w > 3 ? 1 : 0);
        for (let i = 0; i < batches; i++) {
            const last = i === batches - 1;
            const rush = last && (phase === 0 || phase === 3);
            const interval = rush ? .28 : WAVE_PACE[phase].interval;
            const group: EnemyKind[] = [];
            if (last && phase === 0) group.push('weasel_boss');
            const count = (total: number) => Math.floor(total * (i + 1) / batches) - Math.floor(total * i / batches);
            // Keep rest waves light. New beasts replace existing ground slots.
            for (let j = 0; j < count(ground); j++) {
                const n = j + Math.floor(ground * i / batches);
                const heavy = phase === 0 || phase === 3;
                const lion = (w === STORY_CLUTCH_WAVE && i === 0 && j === 0) || (w >= 15 && phase !== 1 && j === 0 && (last || (heavy && i === 1)));
                const tiger = w >= 10 && phase !== 1 && n % (heavy ? 6 : 8) === 2;
                const wolf = w >= 6 && n % (phase === 1 ? 7 : 4) === 1;
                group.push(lion ? 'lion' : tiger ? 'tiger' : wolf ? 'wolf' : 'weasel');
            }
            if (last && phase === 0) group.push('eagle_boss');
            for (let j = 0; j < count(air); j++) group.push('eagle');
            // Align the late ground vanguard with the airborne wave instead of padding boss HP.
            const crossfire=last && phase===0 && w>=15;
            if (crossfire) {
                const firstAir=group.indexOf('eagle_boss');
                const escort=group.splice(firstAir+1,Math.min(4,Math.floor(w/5)));
                group.splice(Math.max(7,firstAir-2),0,...escort);
            }
            // 首次遇到猛虎的双首领波：用地面护卫填满 6 秒间隔，空中编队仍紧随鹰王。
            const eagleAt = w === 10 && last ? group.indexOf('eagle_boss') : -1;
            group.forEach((kind, j) => {
                let delay = interval;
                if (j < eagleAt) delay = 6 / eagleAt;
                if (w === 3 && kind === 'eagle') delay = 1.5;
                const slot:Arrival={ kind, rush: rush && j === 0, delay: j === group.length - 1 ? 4.8 : delay };
                if (w === STORY_CLUTCH_WAVE && kind === 'lion') slot.clutch = true;
                if (crossfire && j>=1 && j<=6) slot.lane=j%2?'left':'right';
                this.spawnQueue.push(slot);
            });
        }
        if (phase===0 && w===this.wave) addEscorts(this);
        // Assign variants once, before saving the queue; loading never rerolls a treasure carrier.
        const mark=(kind:EnemyKind, role:Enemy['role'])=>{
            const slot=this.spawnQueue.find(p=>p.kind===kind && !p.role);
            if (slot) slot.role=role;
        };
        const king=kingFor(w);
        if (king) mark(king.kind,king.role);
        if (w>=4 && phase===4) mark('weasel','digger');
        if (w>=7 && phase===2) mark('eagle','bank');
        // One existing ground slot becomes a burrower; leave recovery waves quiet.
        if (hasRaid(w)) mark('weasel','siege');
        if (w>=2 && phase!==0 && Math.random()<.24) mark('weasel','treasure');
        // Replace ordinary slots only; keep raid wolves, named variants and boss escorts intact.
        const affix=this.journey.scout;
        if (affix && w===this.wave && (phase===2 || phase===3 || w>=14 && phase===4 || w===30)) {
            const slots=this.spawnQueue.filter((p,i)=>i>=raid && !p.role && ['weasel','eagle','wolf'].includes(p.kind));
            const count=(w>=13 && phase===3) || w===30 ? 2 : 1;
            for (let i=1;i<=count && slots.length;i++) slots[Math.floor(slots.length*i/(count+1))].affix=affix;
        }
        organize(this.spawnQueue,w,raid);
        // Reserve the flanking pair before evolution can replace the gap between them.
        if (phase===4) planManeuver(this.spawnQueue,raid,w);
        if (w===this.wave) evolveQueue(this.spawnQueue,w,raid,this.watch.evolution);
        // Surge in short groups. Preserve regrouping gaps, ambush signals and the first tiger boss split.
        const factor=assaultInterval(w);
        if (factor<1) {
            let finale=false;
            for (let i=raid;i<this.spawnQueue.length;i++) {
                const slot=this.spawnQueue[i];
                if (slot.kind==='weasel_boss') finale=true;
                if (slot.delay>=2 || (w===10 && finale)) continue;
                slot.delay*=factor;
            }
        }
        if (doubleRaid(w)) {
            // Reuse an ordinary slot; never reroll treasure, elites or the saved escort.
            let finalStart=this.spawnQueue.length-1;
            while (finalStart>raid && !this.spawnQueue[finalStart].rush) finalStart--;
            const raider=this.spawnQueue.slice(finalStart).find(p=>p.kind==='weasel' && !p.role && !p.affix && !p.escort);
            if (raider) raider.role='siege';
        }
        splitBatch(this.spawnQueue,raid,chapter(w).trails);
        if (phase!==4) planManeuver(this.spawnQueue,raid,w);
        if (w===this.wave) {
            directRaid(this,raid);
            orderHunt(this,raid);
        }
        if (highFlightWave(w)) {
            const last=this.spawnQueue.findIndex(p=>p.rush);
            if (last>raid) this.spawnQueue[last-1].delay=1.35;
        }
    }
    public summonPack(leader:Enemy) {
        const spots=wolfSpots(leader);
        if (this.book.lamp>0) spots.pop();
        for (const spot of spots) {
            this.spawnEnemy('wolf');
            const pup=this.enemies[this.enemies.length-1];
            pup.fork=leader.fork;pup.pathSide=leader.pathSide; pup.pathIndex=leader.pathIndex;
            pup.x=spot.x;pup.y=spot.y;
            this.spawnParticles(spot.x,spot.y,'#a6deff',6);
            pup.hp=pup.maxHp=Math.round(pup.hp*.52); pup.goldReward=2;
        }
        this.addFloatText(spots.length===1?'提灯驱散一匹灰狼':'狼王召来两匹灰狼！',leader.x,leader.y+50,'#ffb563',18);
    }

    /** 刷怪进场 */
    private spawnEnemy(kind: EnemyKind, role?:Enemy['role'], affix?:Affix, slot?:Arrival): void {
        const isAir = kind === 'eagle' || kind === 'eagle_boss';
        const isBoss = kind === 'weasel_boss' || kind === 'eagle_boss';
        const w = this.wave;

        let hp = 100 + w * 25;
        let speed = 90;
        let goldReward = 3;
        let damage = 15;

        if (kind === 'wolf') {
            hp = 110 + w * 26; speed = 101; damage = 23; goldReward = 4;
        } else if (kind === 'tiger') {
            hp = 170 + w * 37; speed = 77; damage = 46; goldReward = 7;
        } else if (kind === 'lion') {
            hp = 280 + w * 60; speed = 70; damage = 58; goldReward = 11;
        } else if (kind === 'eagle') {
            hp = 180 + w * 35;
            speed = 75;
            goldReward = EAGLE_REWARD;
            damage = 25;
        } else if (kind === 'weasel_boss') {
            hp = 800 + w * 120;
            speed = 60;
            goldReward = 35;
            damage = 50;
        } else if (kind === 'eagle_boss') {
            hp = 1100 + w * 150;
            speed = 55;
            goldReward = 50;
            damage = 60;
        }

        // 把压力集中在第 3、5 波；首领后的第一波回落。
        const phase = w % 5;
        // New beast escorts share the boss wave's pressure budget.
        const pressure = w===3 ? 1.03 : w === 5 ? 1.04 : WAVE_PACE[phase].pressure;
        const growth = Math.max(0, w - 2);
        const hpGrowth = Math.min(8, growth) * .19 + Math.max(0, growth - 8) * .11;
        const late = Math.min(.6, Math.max(0, w - 8) * .014);
        hp = Math.round(hp * (1 + hpGrowth * pressure) * (1 + late * (phase === 1 ? .24 : isBoss ? .35 : 1)));
        // Late waves should create a readable escalation instead of a flat difficulty wall.
        const latePressure = 1 + Math.max(0, w - 10) * .02 + (w >= 15 && phase === 3 ? .06 : 0);
        damage = Math.round(damage * latePressure);
        speed *= 1 + Math.min(.48, growth * .055) * pressure;

        if (w===2 || w===3) damage=Math.round(damage*(isAir ? .88 : .8));
        hp=Math.round(hp*assaultHealth(w,isBoss));
        // Endless contracts add a small, visible pressure ramp after the 30-wave story.
        if (w>30) {
            const endlessRise=Math.min(.24,(w-30)*.04);
            hp=Math.round(hp*(1+endlessRise));
            damage=Math.round(damage*(1+Math.min(.18,(w-30)*.03)));
        }
        if (isBoss && this.watch.trial===1) hp=Math.round(hp*(1+ELITE_BONUS/100));
        if (this.watch.trial===2) hp=Math.round(hp*(1+(isBoss ? BOSS_BONUS : surgeBonus(w))/100));
        const zone = this.region.index;
        if (zone === 1 && kind === 'wolf') speed *= 1.12;
        if (zone === 3 && kind === 'lion') hp = Math.round(hp * 1.14);
        if (zone === 4 && !isAir) damage = Math.round(damage * 1.12);
        if (zone === 5 && isAir) speed *= 1.08;
        switch (this.contract?.key) {
            case 'market': if (!isBoss) hp=Math.round(hp*1.15); break;
            case 'sky': if (isAir) speed*=1.12; break;
            case 'rush': if (!isAir) speed*=1.1; break;
            case 'bounty': if (!isBoss) damage=Math.round(damage*1.2); break;
        }
        // Slower groups overlap. Limit the extra health during the compressed last-stand rush.
        const rushTrial = this.watch.trial===2 && surgeBonus(w)>0;
        const endurance = (w<=5 || rushTrial) ? 1.12 : isBoss ? 1.18 : 1.20;
        speed *= (isBoss || w<=5) ? .85 : .80;
        hp = Math.round(hp * endurance);
        let startX = 0;
        let startY = 0;
        let pathSide: 'left' | 'right' = 'left';

        if (!isAir) {
            const mate=slot?.maneuver && kind==='wolf' ? this.enemies[this.enemies.length-1] : undefined;
            const side=slot?.fork || slot?.lane || (mate?.kind==='wolf'?mate.pathSide:undefined);
            const useLeft = side ? side==='left' : Math.random() > 0.5;
            pathSide = useLeft ? 'left' : 'right';
            const startPt = this.region.routes[useLeft ? 0 : 1][0];
            startX = startPt.x + rnd(-20, 20);
            startY = startPt.y + rnd(-20, 20);
        } else {
            const a = rnd(0, Math.PI * 2);
            startX = Math.cos(a) * 550;
            startY = Math.sin(a) * 350 + 50;
            Sfx.playEagleScreech();
        }

        const enemy: Enemy = {
            id: this.nextId++,
            kind,
            isAir,
            hp,
            maxHp: hp,
            speed,
            x: startX,
            y: startY,
            pathIndex: 0,
            pathSide,
            targetX: CONFIG.COOP_POS.x,
            targetY: CONFIG.COOP_POS.y,
            damage,
            atkCooldown: 1.2,
            atkTimer: 0,
            stunTimer: 0,
            slowTimer: 0,
            slowFactor: 1,
            goldReward,
            angle: 0,
            wingTimer: rnd(0, 10),
            hitFlashTimer: 0,
            knockbackVx: 0,
            knockbackVy: 0,
            dead: false,
        };

        if (slot?.fork) enemy.fork=true;
        if (slot?.maneuver) {
            enemy.maneuver=true;
            if (isAir) {
                const pad=highTarget(this,enemy);
                if (pad) {
                    enemy.x=pad.x<CONFIG.COOP_POS.x?-660:395;
                    enemy.y=pad.y<0?-192:184;
                }
            }
        }
        if (affix) promote(enemy,affix);
        if (slot?.escort) enemy.escort=true;
        if (role) enemy.role=role;
        if (role==='siege') startRaid(this,enemy,WINDUP);
        if (slot?.clutch) enemy.clutch = true;
        if (role==='leader') {
            enemy.hp=enemy.maxHp=Math.round(hp*2.35); enemy.speed*=.88; enemy.goldReward=24;
        } else if (role==='treasure') {
            enemy.speed*=1.23; enemy.goldReward=28;
            this.addFloatText('金背黄鼠狼 · 击退得 28G',-100,165,'#ffe585',18);
        }
        this.enemies.push(enemy);
        if (kind === 'lion') this.addFloatText('狮王护群！', startX, startY + 56, '#ffd367', 18);
        if (isBoss) {
            this.spawnParticles(startX, startY, '#fbbf24', 24);
        }
    }

    private advanceCues(dt:number) {
        const previous=this.sceneTime;
        this.sceneTime+=dt;
        while (this.teamCues.length && this.sceneTime-this.teamCues[0].born>.64) this.teamCues.shift();
        if (!this.construction) return;
        const {start}=this.construction;
        const crossed=(beat:number)=>previous<start+beat && this.sceneTime>=start+beat;
        if (crossed(ACTION_TIME.firstTap) || crossed(ACTION_TIME.lastTap)) Sfx.playTone(210,.085,'triangle',.15,85);
        if (crossed(ACTION_TIME.reveal)) Sfx.playTone(784,.18,'sine',.1,1175);
        if (this.sceneTime>=start+ACTION_TIME.complete) this.construction=null;
    }

    /** 主更新循环（受时间倍速影响） */
    public update(rawDt: number, placing = false): void {
        if (this.regrouping) return;
        if (!this.awaitingReward) this.advanceCues(rawDt);
        for (const t of this.towers) if (t.recoilTimer>0) t.recoilTimer=Math.max(0,t.recoilTimer-rawDt);
        for (const e of this.enemies) if (e.hitFlashTimer>0) e.hitFlashTimer=Math.max(0,e.hitFlashTimer-rawDt);
        for (let i=this.crystals.length-1;i>=0;i--) {
            const shot=this.crystals[i];
            shot.age+=rawDt;
            if (shot.age>=shot.flight+CRYSTAL_BURST) this.crystals.splice(i,1);
        }
        for (let i=this.spells.length-1;i>=0;i--) {
            if ((this.spells[i].age+=rawDt)>=.5) this.spells.splice(i,1);
        }
        for (let i=this.relicCues.length-1;i>=0;i--) {
            if ((this.relicCues[i].age+=rawDt)>=RELIC_DURATION) this.relicCues.splice(i,1);
        }
        for (let i = this.impacts.length - 1; i >= 0; i--) {
            if ((this.impacts[i].life -= rawDt) <= 0) this.impacts.splice(i, 1);
        }
        for (const [id,m] of this.motions) if ((m.age+=rawDt)>=m.duration) this.motions.delete(id);
        if (this.relicNotice && (this.relicNotice.life-=rawDt)<=0) this.relicNotice=null;
        for (let i=this.highlights.length-1;i>=0;i--) {
            if ((this.highlights[i].life-=rawDt)<=0) this.highlights.splice(i,1);
        }
        if (this.awaitingReward) return;
        if (this.waveState === 'over') { this.updateParticles(rawDt); return; }
        this.sunrise.life=Math.max(0,this.sunrise.life-rawDt);
        this.routeWarningTimer = Math.max(0, this.routeWarningTimer - rawDt);
        if (this.hitStopTimer > 0) {
            this.hitStopTimer = Math.max(0, this.hitStopTimer - rawDt);
            this.updateParticles(rawDt);
            return;
        }
        // 倍速时仍按小步推进，避免跨过路标、漏发攻击或压缩冲锋间隔。
        // Even at 10x, a boss telegraph leaves real time for a response.
        const warning = !!this.field.rescue || !!this.field.haze || !!this.field.front || !!this.packWarning || this.enemies.some(e => !e.dead && e.windup);
        // Even at 10x give the player four real seconds to open the optional trial.
        const briefing = this.waveTimer>12 && canChoose(this);
        const planning = placing && this.arranging;
        const elapsed = rawDt * (warning || briefing || planning ? 1 : this.timeScale);
        const steps = Math.ceil(elapsed * 60);
        for (let i = 0; i < steps; i++) {
            this.advance(elapsed / steps);
            if (this.awaitingReward || this.coopHp <= 0) break;
            if (!warning && this.timeScale>1 && (this.field.rescue || this.field.haze || this.field.front || this.packWarning || this.enemies.some(e=>!e.dead && e.windup)
                || (!briefing && this.waveTimer>12 && canChoose(this)))) break;
        }
        // Track after all substeps, then pin the burst where the gem arrived.
        for (const shot of this.crystals) if (shot.age-rawDt<shot.flight && !shot.target.dead) {
            shot.tx=shot.target.x;shot.ty=shot.target.y;
        }
    }

    private advance(dt: number): void {
        if (this.comboTime>0 && (this.comboTime=Math.max(0,this.comboTime-dt))===0) this.combo=0;
        tickField(this,dt);
        this.weatherSeconds += dt;
        this.feedBoostTimer = Math.max(0, this.feedBoostTimer - dt);
        this.nearDeathCueLife = Math.max(0, this.nearDeathCueLife - dt);
        if (this.nearDeathActive) {
            this.nearDeathRecoveryTimer -= dt;
            if (this.nearDeathRecoveryTimer <= 0) this.recoverNearDeath();
        }

        this.book.grain=Math.max(0,this.book.grain-dt);
        if (this.book.lamp>0) this.book.lamp=Math.max(0,this.book.lamp-dt);
        this.updateChickens(dt);
        this.updateEggs(dt);
        this.revealOpeningMutation();
        this.updateWave(dt);
        if (this.awaitingReward) return;
        tickAdventure(this,dt);
        this.updateEnemies(dt);
        if (this.coopHp <= 0) return;
        tickAwake(this,dt);
        this.updateTowers(dt);
        this.updateBullets(dt);
        if (this.rallySeconds > 0) {
            this.rallySeconds -= dt;
            if (this.rallySeconds < 1e-6) this.rallySeconds = 0;
        }
        this.updateParticles(dt);
    }

    /** 更新鸡群活动与产蛋/成长 */
    private updateChickens(dt: number): void {
        const yard = this.yardBounds;
        const eggInterval = this.currentIncubator.eggInterval;
        const growTime = CONFIG.GROW_BASE_TIME;
        if ((this.instinctClock-=dt)<=0) {
            this.instinctClock=.2; this.intents.clear(); instincts(this,this.intents);
            for (const c of this.chickens) {
                const intent=this.intents.get(c.id);
                const previous=this.traitIntentSeen.get(c.id);
                if (intent!==previous && c.type==='adult') {
                    const cue = intent==='flee' ? ['胆小 · 躲避','#f0b429']
                        : intent==='guard' ? ['护雏 · 守在小鸡身边','#a0ffde']
                        : intent==='eat' ? ['贪吃 · 追谷粒','#ffdc72'] : null;
                    if (cue) this.traitCue(c,cue[0],cue[1]);
                }
                this.traitIntentSeen.set(c.id,intent);
            }
        }
        const growthSpeed = this.chickRate, production = this.production;
        const king=this.chickens.find(c=>c.type==='adult' && c.mutation==='king');

        for (const c of this.chickens) {
            c.animTimer += dt * 3;
            if (c.shelter) c.shelter=Math.max(0,c.shelter-dt);

            const d = dist({ x: c.x, y: c.y }, { x: c.targetX, y: c.targetY });
            const intent=this.intents.get(c.id);
            if (d<5 && intent) {
                if (intent==='eat' && this.book.grain>0) {
                    this.book.grain=0;c.peckTimer=1;
                    if (c.type==='adult') c.eggTimer+=6; else c.age+=6;
                    this.addFloatText(`${nickname(c)} · 贪吃捡到谷粒 · 产蛋 +6秒`,c.x,c.y+34,'#ffdc72',15);
                }
            } else if (d < 5) {
                c.peckTimer = rnd(1.5, 4.0);
                c.targetX = rnd(yard.minX, yard.maxX);
                c.targetY = rnd(yard.minY, yard.maxY);
                c.facingLeft = c.targetX < c.x;
            } else if (c.peckTimer > 0) {
                c.peckTimer -= dt;
            } else {
                const speed = intent==='shelter'?132:intent==='follow'?(d>65?74:40):intent ? 85 : c.type === 'adult' ? 25 : 35;
                const angle = Math.atan2(c.targetY - c.y, c.targetX - c.x);
                const step=Math.min(d,speed*dt);
                c.x += Math.cos(angle) * step;
                c.y += Math.sin(angle) * step;
                c.facingLeft = Math.cos(angle) < 0;
            }

            if (c.type === 'adult') {
                if (this.nestFull) continue;
                c.eggTimer += dt * this.eggRate(c,production);
                if (c.eggTimer >= eggInterval) {
                    // Keep the timer ready when the basket is full; freeing an egg immediately resumes production.
                    if (this.layEgg(c.x, c.y, c.breed, c.talent, c)) {
                        c.eggTimer = 0;
                        if (king) this.gesture(king);
                    }
                }
            } else if (c.raising) {
                c.age += dt * growthSpeed * (1+affection(c)/100);
                if (c.age >= growTime) {
                    c.type = 'adult';delete c.shelter;this.intents.delete(c.id);
                    c.raising = true;
                    c.eggTimer = 0;
                    this.gainXP(3);
                    this.addFloatText(`${THEMES[c.edition]?.bird || BREEDS[c.breed].name}长大了！+3 经验`, c.x, c.y + 25, '#4ade80', 16);
                }
            }
        }
    }

    /**
     * Keep the opening ladder from hiding the game's signature payoff.
     * Early hatches build pity silently; once the ten-minute gate opens,
     * reveal the queued first mutation on the existing flock instead of
     * requiring a second hatch that may not fit inside the 30-wave run.
     */
    private revealOpeningMutation(): void {
        const first=this.rookie.first;
        if (!first || first.end || !this.rookie.guided || openingMutationLocked(this)
            || this.journey.seen.length || this.journey.missed < 1) return;
        const target=this.chickens.find(c=>!c.mutation);
        if (!target) return;
        this.journey.missed=0;
        revealMutation(this,target,'fortune');
    }

    /** 更新孵化中的蛋 */
    private updateEggs(dt: number): void {
        let hatched = 0, gained = 0, first = '';
        for (let i = this.eggs.length - 1; i >= 0; i--) {
            const egg = this.eggs[i];
            if (egg.incubating && !this.nestFull) {
                egg.incTimer += dt * this.growthRate;
                if (egg.incTimer >= egg.incTotalTime) {
                    this.eggs.splice(i, 1);
                    const breed = rollBreed(this.farm.hatched++, egg.breed);
                    if (!this.farm.discovered.includes(breed)) this.farm.discovered.push(breed);
                    const slot=this.chickens.length%18;
                    const chick = this.addChicken('chick', -210+(slot%6)*43, -29-Math.floor(slot/6)*22, breed)!;
                    chick.talent = rollTalent(egg.parentTalent);
                    if (egg.mother!==undefined) {
                        const mother=this.chickens.find(c=>c.id===egg.mother);
                        chick.history.parent=mother?.callSign ?? egg.motherName;
                        if (mother) chick.motherId=mother.id;
                        if (mother) {mother.history.chicks++;this.welcome(mother,chick);}
                    }
                    this.journal.hatch++;
                    advancePass(this,2);
                    noteEgg(this);
                    if (egg.edition!==undefined) { chick.edition=egg.edition; chick.locked=true; }
                    const energy = Math.min(3, 100 - this.journey.energy);
                    this.journey.energy += energy;
                    gained += energy;
                    if (++hatched === 1) first = `${THEMES[chick.edition]?.bird || BREEDS[breed].name} · ${TALENTS[chick.talent][0]}`;
                    this.rookie.done |= 1;
                    if (egg.pedigree) revealMutation(this,chick,egg.pedigree);
                    else mutate(this,chick);
                    if (egg.cross!==undefined) {
                        if (egg.rare) {
                            chick.line=egg.cross; chick.locked=true;
                            this.book.seen|=1<<egg.cross;
                            this.addFloatText('隐藏血统 · '+LINES[egg.cross].name+' 已锁定',-100,128,'#ffcd63',21);
                        } else this.addFloatText('配对出壳 · 普通血统',-100,128,'#ffdf89',16);
                    }
                    this.gainXP(5);
                }
            }
        }
        if (hatched) {
            Sfx.playHatch();
            const label = hatched === 1 ? first : `${hatched} 只小鸡出壳`;
            this.addFloatText(`${label} +${5*hatched} 经验${gained ? ` +${gained} 能量` : ''}`, -100, 10, '#fef08a', 18);
        }
    }

    /** 更新波次进程 */
    private updateWave(dt: number): void {
        if (this.waveState === 'prepare') {
            this.waveTimer -= dt;
            if (this.waveTimer <= 3) {
                this.routeWarningTimer = Math.max(this.routeWarningTimer, 0.12);
            }
            if (this.waveTimer <= 0) {
                this.waveState = 'spawning';
                if (this.wave===1) this.field.rescue=RESCUE_TIME;
                this.setupWave(this.wave);
                this.spawnTimer = 0.5;
            }
        } else if (this.waveState === 'spawning') {
            // High-flight nights have only a 1.35 s gap before the final rush.
            if (stormNight(this.wave,this.watch.hunt.active) && this.spawnQueue[0]?.rush) {
                const lead=highFlightWave(this.wave) ? 1.2 : 2;
                if (this.spawnTimer>lead && this.spawnTimer-dt<=lead) callFront(this);
            }
            this.spawnTimer -= dt;
            if (this.spawnTimer <= 0 && this.spawnQueue.length > 0) {
                const next = this.spawnQueue.shift()!;
                this.spawnEnemy(next.kind,next.role,next.affix,next);
                this.spawnTimer = this.spawnQueue.length ? this.spawnTimer + next.delay : 0;
            }
            if (this.spawnQueue.length === 0) {
                this.waveState = 'fighting';
            }
        } else if (this.waveState === 'fighting') {
                if (this.enemies.length === 0) {
                const completed = this.wave;
                if (completed === this.nearDeathWave) {
                    if (this.nearDeathActive) this.recoverNearDeath();
                    this.nearDeathGuard = false;
                }
                for(const t of this.towers) delete t.volley;
                finishHunt(this);
                finishReport(this.reports,completed);
                finishWatch(this);
                refresh(this.journal);
                this.journal.waves++;
                advancePass(this,1);
                noteWave(this);
                if (completed>=5) this.rookie.done |= 16;
                this.combo=this.comboTime=0;
                const clutch = this.coopHp <= this.coopMaxHp*.2;
                if (clutch) {
                    this.highlights.push({type:'clutch',x:-100,y:45,life:1.25,icon:''});
                    Sfx.playTriumph();
                }
                const previousBest=this.farm.bestWave;
                const first=completed===STORY_WAVES && !(this.journey.claimed & (1<<this.region.index));
                this.farm.bestWave = Math.max(previousBest, completed);
                this.gainXP(25);
                if (completed === 7 || (completed >= 9 && completed % 3 === 0)) this.choices = rollPerks(this.perks, this.towers.map(t => t.type));
                const income = this.interest;
                if (income) this.gold += income;
                this.coopHp = Math.min(this.coopMaxHp, this.coopHp + 100 * (this.perks.repair || 0) + (this.farm.path===3 ? this.farm.benefit : 0));
                this.rallySeconds = -1;
                afterWave(this, completed);
                // 斗鸡材料只在守住的波次掉，最高波的玩家也照样受周上限约束。
                dropFromWave(this, completed);
                this.wave++;
                recordFirst(this,0);
                this.journey.meal=false;
                this.journey.scout=scout(this.wave);
                this.field.haze=0;
                this.field=scoutField(this);
                this.watch.plan=formation(this.wave,this.towers);
                this.watch.evolution=evolve(this.wave,this.towers);
                if (this.wave%5===4 && this.watch.evolution) this.journey.scout='';
                this.waveState = 'prepare';
                this.waveTimer = completed % 5 === 0 ? 20 : this.wave % 5 === 0 ? 16 : 12;
                const {pay:basePay,saved}=dawn(this);
                const pay=basePay+homecoming(this,completed)+(completed%4===3?6:0)+(this.chickens.some(c=>c.type==='adult' && c.edition===2)?3:0);
                // 第 2 波少一只鹰，把对应赏金移到过波奖励，保留接下来的布防预算。
                const bonus = 20 + this.wave * 5 + (completed === 2 ? EAGLE_REWARD : 0);
                this.gold += bonus+pay;
                const upkeep = this.flockUpkeep;
                if (upkeep) this.gold = Math.max(0, this.gold - upkeep);
                this.sunrise={life:2.4,text:`${clutch?'极限守住':saved?'无伤省灯':'守到天亮'} · 晨奖 +${pay}G`};
                if (completed>=STORY_WAVES && completed%5===0) {
                    // Credit once, then persist the receipt. Reopening it never issues rewards.
                    const chests=this.chests;
                    if (chests) this.openChests();
                    if (completed===STORY_WAVES) {
                        this.gold+=CLEAR_GOLD;
                        this.gainXP(CLEAR_XP);
                    } else this.bag[circuitPrize(circuit(completed)).id]++;
                    this.journey.settlement={previousBest,first,chests};
                    this.timeScale=1;
                    Sfx.playTreasure();
                }
                const modal = this.journey.event >= 0 || !!this.journey.settlement;
                if (income) this.addFloatText(`利息 +${income}G`, modal ? 100 : -100, modal ? 228 : 90, '#ffe39a', 16);
                if (upkeep) this.addFloatText(`鸡群照料 · -${upkeep}G`, modal ? -360 : -100, modal ? 228 : 108, '#f6c76b', 16);
                this.addFloatText(`第 ${completed} 波 +${bonus}G · +25 经验`, modal ? -130 : -100, modal ? 228 : 134, '#79ffaf', 18);
            }
        }
    }

    /** 更新敌人行进与攻击 */
    private updateEnemies(dt: number): void {
        const leader=this.enemies.find(p=>p.assault && !p.dead);
        const coopPos = CONFIG.COOP_POS;

        for (let i = this.enemies.length - 1; i >= 0; i--) {
            const e = this.enemies[i];
            if (e.dead) {
                this.enemies.splice(i, 1);
                continue;
            }

            if (e.resolve && (e.resolve.left-=dt)<=0) delete e.resolve;
            if (e.rime && (e.rime.left-=dt)<=0) delete e.rime;
            if (e.snaredBy && (e.snaredBy.left-=dt)<=0) delete e.snaredBy;
            if (e.thaw) e.thaw = Math.max(0, e.thaw - dt);
            if (e.frozen) e.frozen = Math.max(0, e.frozen - dt);
            if (e.burn && (e.burn.timer -= dt) <= 0) {
                const burn = e.burn;
                burn.timer += 1;
                this.impact('fox', e, 15);
                this.applyDamage(e, burn.damage, true, burn.roar,'fox');
                if (--burn.ticks <= 0) delete e.burn;
                if (e.dead) continue;
            }
            if (e.fractured) e.fractured = Math.max(0, e.fractured - dt);
            if (e.shock) e.shock = Math.max(0, e.shock - dt);
            if (e.stunTimer <= 0 && !e.frozen) e.wingTimer += dt * (e.isAir ? 9 : 11);

            if (Math.abs(e.knockbackVx) + Math.abs(e.knockbackVy) > 1) {
                e.x += e.knockbackVx * dt;
                e.y += e.knockbackVy * dt;
                const damping = Math.pow(0.02, dt);
                e.knockbackVx *= damping;
                e.knockbackVy *= damping;
            }

            // Control delays a fresh cast but cannot trap an active warning at 1x forever.
            const controlled = e.stunTimer > 0 || !!e.frozen;
            if (e.affix==='rush' && !e.spent && (controlled || e.slowTimer>0 || this.book.lamp>0)) e.spent=true;
            if (controlled) e.stunTimer = Math.max(0, e.stunTimer - dt);
            if (e.role==='siege' && e.windup) { tunnel(this,e,dt); continue; }
            if ((!controlled || e.windup) && bossAction(this,e,dt)) continue;
            if ((leader || e.maneuver || e.assault) && maneuverStep(this,e,leader,controlled,dt,WINDUP)) continue;
            if (swipe(this,e,dt,controlled)) continue;
            if (controlled) continue;
            const resistant = this.region.index === 2 && e.kind === 'tiger';
            let currentSpeed = e.speed * (!resistant && this.weather.key === 'snow' ? .75 : 1);
            if (e.affix==='rush' && !e.spent) currentSpeed*=1.32;
            if (this.book.lamp>0) currentSpeed*=.65;
            if (e.slowTimer > 0) {
                e.slowTimer -= dt;
                currentSpeed *= e.slowFactor;
            }

            // 如果鸡舍已失守，怪物停止攻击闲逛
            if (this.coopHp <= 0) {
                continue;
            }

            // 背水守夜的双首领会在逼近鸡舍时制造一次可见的压迫脉冲。
            // 它只在 trial 2 生效，给认真响应的玩家稳定的 chip damage，避免挑战退化成无伤教程。
            if (this.watch.trial===2 && this.wave>=30 && e.kind.endsWith('_boss')
                && !this.watchPressureHits.has(e) && distSq(e,coopPos)<300*300) {
                this.watchPressureHits.add(e);
                const pulse=e.id%3===0 ? 700 : 100;
                this.addFloatText('守夜压迫 -'+pulse,e.x,e.y+48,'#ffb45b',17);
                this.damageCoop(pulse,e);
            }

            if (e.role==='digger' && !e.dug && distSq(e,coopPos)<325*325) {
                e.dug=true; e.dig=.95;
                this.addFloatText('钻地 · 破甲可穿透',e.x,e.y+34,'#ffdea4',15);
            }
            if (e.dig) { e.dig=Math.max(0,e.dig-dt); currentSpeed*=1.22; }
            if (e.kind === 'wolf' && !e.lunged && dist(e, coopPos) < 215) {
                e.lunged = true; e.sprint = .65;
            }
            if (e.sprint) { e.sprint = Math.max(0, e.sprint - dt); currentSpeed *= 1.62; }
            if (!e.isAir) {
                const zone=this.region;
                const fork=e.fork && forkFor(zone.trails,e.pathSide);
                const path = fork ? fork.path : zone.routes[e.pathSide === 'left' ? 0 : 1];
                if (fork && e.pathIndex>=2 && e.pathIndex<=4) currentSpeed*=zone.trails.speed;
                if (e.pathIndex < path.length) {
                    const waypoint = path[e.pathIndex];
                    const lane = (e.id % 3 - 1) * 10;
                    const target = { x: waypoint.x, y: waypoint.y + lane };
                    const d = dist({ x: e.x, y: e.y }, target);
                    if (d < 15) {
                        e.pathIndex++;
                    } else {
                        const next = path[e.pathIndex + 1];
                        // Keep the lead point inside the 15-unit arrival circle, even at a hairpin.
                        const blend = next ? Math.min(clamp(1 - d / 46, 0, 1) * .14,
                            11 / Math.max(1,Math.hypot(next.x-waypoint.x,next.y-waypoint.y))) : 0;
                        const angle = Math.atan2(target.y - e.y + (next ? next.y - waypoint.y : 0) * blend,
                            target.x - e.x + (next ? next.x - waypoint.x : 0) * blend);
                        e.angle = angle;
                        e.x += Math.cos(angle) * currentSpeed * dt;
                        e.y += Math.sin(angle) * currentSpeed * dt;
                    }
                } else {
                    const angle = Math.atan2(coopPos.y - e.y, coopPos.x - e.x);
                    e.angle = angle;
                    const d = dist({ x: e.x, y: e.y }, coopPos);
                    if (d > 45) {
                        e.x += Math.cos(angle) * currentSpeed * dt;
                        e.y += Math.sin(angle) * currentSpeed * dt;
                    } else {
                        e.atkTimer += dt;
                        if (e.atkTimer >= e.atkCooldown) {
                            e.atkTimer = 0;
                            this.bite(e);
                        }
                    }
                }
            } else {
                const angle = Math.atan2(coopPos.y - e.y, coopPos.x - e.x);
                e.angle = angle;
                const d = dist({ x: e.x, y: e.y }, coopPos);
                if (d > 35) {
                    // Bank across the field, then straighten into the final dive.
                    const turn = Math.sin(e.wingTimer * .32 + e.id) * .43 * clamp((d - 95) / 140, 0, 1);
                    const bank=e.role==='bank' ? clamp((d-86)/48,0,1)*clamp((300-d)/50,0,1)*(d>190?.74:-.74) : 0;
                    e.angle = angle + turn + bank;
                    const diveBoost = 1 + clamp((385 - d) / 310, 0, 1) * .78;
                    e.x += Math.cos(e.angle) * currentSpeed * diveBoost * dt;
                    e.y += Math.sin(e.angle) * currentSpeed * diveBoost * dt;
                } else {
                    e.atkTimer += dt;
                    if (e.atkTimer >= e.atkCooldown) {
                        e.atkTimer = 0;
                        this.bite(e);
                    }
                }
            }
        }
    }

    /** 更新防御塔瞄准与攻击 */
    private updateTowers(dt: number): void {
        // A flag conceals its group from long-range acquisition. Shots in flight still land.
        const flags=hasVeil(this) ? this.enemies.filter(e=>flagUp(this,e)) : null;
        for (const tower of this.towers) {
            if (tower.surgeWait) tower.surgeWait=Math.max(0,tower.surgeWait-dt);
            if (tower.shove && (tower.shove.left-=dt)<=0) delete tower.shove;
            if (tower.dazed) {
                const royal=bonus(tower)==='majesty';
                tower.dazed=Math.max(0,tower.dazed-dt*(royal?2:1)); tower.targetEnemyId=null;
                if (royal && !tower.dazed) this.relicCue('ward',tower,true);
                continue;
            }
            tower.cooldownTimer -= dt;

            let target: Enemy | null = null;
            const range = this.rangeFor(tower);
            const focus=bonus(tower)==='focus';
            const patrol=tower.type==='slingshot' && partners(this,tower.type,tower,tower).length>0;
            let minDist = Infinity;

            for (const enemy of this.enemies) {
                if (enemy.dead || (enemy.role==='siege' && enemy.dig)) continue;
                if (enemy.isAir && !tower.canTargetAir) continue;
                if (!enemy.isAir && !tower.canTargetGround) continue;

                const d = dist({ x: tower.x, y: tower.y }, { x: enemy.x, y: enemy.y });
                if (d >= range) continue;
                if (flags && d>VEIL_RANGE && flags.some(f=>flagUp(this,f) && distSq(f,enemy)<=FLAG_RADIUS**2)) continue;
                const priority = tower.type === 'fox' ? (tower.alternate ? enemy.hp/enemy.maxHp*10000 : -enemy.maxHp) + d * .01
                    : tower.type === 'laser' && tower.level >= 3 ? (tower.alternate ? -enemy.hp/enemy.maxHp*10000 : enemy.hp/enemy.maxHp*10000) + d * .01
                    : tower.type === 'bull' && enemy.kind === 'tiger' ? d - range : d;
                const combo=patrol && enemy.isAir && enemy.assault
                    || tower.type==='laser' && enemy.stunTimer>0 && primed(this,tower,enemy.snaredBy?.id)
                    || tower.type==='tesla' && !tower.surgeWait && primed(this,tower,enemy.rime?.id);
                // Laser is a ground-breaker first: it only spends shots on air after no ground target is in range.
                // This preserves the need for dedicated air cover while preventing the high-rate beam from wasting its pierce window.
                const laserGround=tower.type==='laser' && !enemy.isAir;
                const score=priority-(focus && enemy.windup?1e9:0)-(combo?1e6:0)-(laserGround?5e5:0);
                if (score < minDist) {
                    minDist = score;
                    target = enemy;
                }
            }

            tower.targetEnemyId = target ? target.id : null;

            if (target) {
                tower.angle = Math.atan2(target.y - tower.y, target.x - tower.x);

                if (tower.cooldownTimer <= 0) {
                    tower.cooldownTimer = this.intervalFor(tower);
                    charge(tower,100*tower.cooldownTimer/CHARGE_TIME);
                    this.fireTower(tower, target);
                }
            }
        }
    }

    private guardHit(source:TowerType, e:Enemy, damage:number, kit:Bonus|undefined, pierce:boolean, roar:boolean, controlled=e.slowTimer>0 || !!e.frozen, critical=false) {
        if (e.dead) return;
        if ((kit==='hunt' || kit==='focus') && elite(e)) {
            damage=Math.round(damage*(kit==='focus' && e.windup ? 1.18 : 1.06));
        }
        if (kit==='fang' || kit==='pursuit') {
            const finish=e.hp<=e.maxHp*.5;
            const stop=kit==='pursuit' && (!!e.sprint || (e.affix==='rush' && !e.spent));
            if (finish) damage=Math.round(damage*1.12);
            if (finish || stop) this.relicCue('fang',e,stop);
            if (stop) {
                e.sprint=0;
                if (e.affix==='rush') e.spent=true;
                this.addFloatText('狼牙 · 截停',e.x,e.y+45,'#91f5ea',15);
            }
        }
        if (kit==='rend' || kit==='breach') {
            const armored=e.kind==='tiger' || e.affix==='iron';
            const breach=kit==='breach' && !!e.windup;
            if (armored) damage=Math.round(damage*1.1);
            if (breach) pierce=true;
            if (armored || breach) {
                this.reports.current.armorBreaks++;
                this.relicCue('rend',e,breach);
            }
        }
        if (kit==='chill' || kit==='echo') {
            if (kit==='echo' && controlled) damage=Math.round(damage*1.12);
            if (e.slowTimer<=0 || e.slowFactor>=.88) {
                e.slowTimer=Math.max(e.slowTimer,.6); e.slowFactor=.88;
            }
        }
        this.applyDamage(e,damage,pierce,roar,source,critical);
    }

    /** 防御塔发射武器 */
    private fireTower(tower: Tower, target: Enemy): void {
        // Let a pose finish even if ten simulation steps fire again in the same display frame.
        if (!tower.recoilTimer) tower.recoilTimer = ACTION_TIME.guard;
        const alt=tower.alternate, final=tower.level>=5;
        const evolved = tower.level >= 3 && !alt;
        const crit = worn(tower, 0)?.crit || 0;
        const roar = crit > 0;
        const critical = roar && Math.random() * 100 < crit;
        const damage = this.damageFor(tower) * (critical ? 2 : 1);
        // Snapshot formation on launch, just like equipment. Only one partner is required.
        const linked=paired(tower,this.towers);
        const setBonus=bonus(tower);
        const hit = (e: Enemy, value: number, pierce = false) => {
            if (linked && tower.type==='tesla' && e.isAir) value=Math.round(value*1.12);
            if (linked && (tower.type==='fox' || tower.type==='laser') && elite(e) && e.hp<e.maxHp/2) value=Math.round(value*1.10);
            this.guardHit(tower.type,e,value,setBonus,pierce,roar,undefined,critical);
        };
        if (critical) this.impact('bull', target, 30);
        switch (tower.type) {
            case 'popcorn': {
                Sfx.playPopcornShot();
                const extra = evolved && this.enemies.find(e => !e.dead && !e.isAir && e.id !== target.id && dist(tower, e) <= this.rangeFor(tower));
                for (const victim of extra ? [target, extra] : [target]) this.bullets.push({
                    id: this.nextId++,
                    type: 'popcorn', ambush:linked,
                    x: tower.x,
                    y: tower.y,
                    startX: tower.x,
                    startY: tower.y,
                    targetX: victim.x,
                    targetY: victim.y,
                    targetEnemyId: victim.id,
                    speed: 480,
                    damage, roar, critical, setBonus,
                    progress: 0,
                    life: 0.8,
                    maxLife: 0.8,
                });
                break;
            }
            case 'slingshot': {
                Sfx.playSlingshot();
                let shadow:1|2|undefined;
                if (target.shadows && setBonus!=='focus' && !partners(this,tower.type,tower,tower).length) {
                    // Reserve separate lures for simultaneous volleys. A vanished lure releases the shot.
                    shadow=([1,2] as const).find(side=>(target.shadows! & side)!==0
                        && !this.bullets.some(b=>b.targetEnemyId===target.id && b.shadow===side));
                }
                this.bullets.push({
                    shadow,
                    id: this.nextId++,
                    type: 'stone', owl:target.assault ? tower.id : undefined,
                    frost: evolved,
                    x: tower.x,
                    y: tower.y,
                    startX: tower.x,
                    startY: tower.y,
                    targetX: target.x,
                    targetY: target.y,
                    targetEnemyId: target.id,
                    speed: 400,
                    damage:linked && target.isAir ? Math.round(damage*1.12) : damage, roar, critical, setBonus,
                    progress: 0,
                    life: 1.0,
                    maxLife: 1.0,
                });
                break;
            }
            case 'trap': {
                Sfx.playTrapSnap();
                const snare=(e:Enemy,left:number)=>{
                    e.stunTimer=Math.max(e.stunTimer,left);
                    if (this.farm.level>=TEAM_LEVEL && (!e.snaredBy || left>=e.snaredBy.left)) e.snaredBy={id:tower.id,left};
                };
                snare(target,alt ? (final?4:3.5) : 2.5);
                if (alt) target.fractured=Math.max(target.fractured||0,target.stunTimer);
                hit(target, damage);
                if (evolved) {
                    for (const e of this.enemies) {
                        if (!e.dead && !e.isAir && dist(e, target) <= 100) snare(e,2);
                    }
                }
                this.addFloatText(alt?'锁喉破甲！':'藤蔓缠绕！', target.x, target.y + 20, '#ef4444', 16);
                break;
            }
            case 'tesla': {
                Sfx.playTesla();
                if (alt) target.stunTimer=Math.max(target.stunTimer,final ? .6 : .4);
                const victims = [target];
                while (victims.length < (evolved ? 5 : 3) + (this.perks.storm ? 2 : 0)) {
                    const origin = victims[victims.length - 1];
                    let nearest: Enemy | null = null, distance = 190;
                    for (const e of this.enemies) {
                        if (e.dead || victims.includes(e)) continue;
                        const gap = dist(origin, e);
                        if (gap < distance) { distance = gap; nearest = e; }
                    }
                    if (!nearest) break;
                    victims.push(nearest);
                }
                if (!tower.surgeWait) {
                    const marked=victims.find(e=>primed(this,tower,e.rime?.id));
                    if (marked) discharge(this,tower,marked,damage);
                }
                for (const e of victims) {
                    this.impact('tesla', e, e === target ? 64 : 40);
                    hit(e, e === target ? damage : Math.round(damage * .8));
                }
                // 感电：被打到的目标 1.8 秒内受到的伤害 +12%，把雷云羊变成"群体放大器"。
                for (const e of victims) if (!e.dead) e.shock = 1.8;
                if (this.perks.storm && this.weather.key === 'rain' && Math.random() < .2) {
                    this.impact('tesla', target, 90);
                    for (const e of this.enemies) if (!e.dead && distSq(e, target) <= 90 * 90) hit(e, damage);
                }
                break;
            }
            case 'frost':
            case 'bull': {
                const ice = tower.type === 'frost';
                const radius = ice ? (evolved ? 140 : 110) : 88;
                this.impact(tower.type, target, radius);
                for (const e of this.enemies) {
                    if (e.dead || (!ice && e.isAir) || dist(e, target) > radius) continue;
                    const controlled=e.slowTimer>0 || !!e.frozen;
                    let shatter = false;
                    if (ice) {
                        if ((this.perks.glacier || alt) && !e.thaw) {
                            e.frozen = alt ? (final ? .8 : .5)+(this.perks.glacier ? .35 : 0) : .65;
                            e.thaw = 4;
                            this.impact('frost', e, 25);
                        }
                        if (this.farm.level>=TEAM_LEVEL) e.rime={id:tower.id,left:1.65};
                        const factor = evolved ? .40 : .50;
                        if (e.slowTimer <= 0 || e.slowFactor >= factor) {
                            e.slowFactor = factor; e.slowTimer = 2.8;
                        }
                    } else {
                        if (e.frozen) {
                            shatter = true; e.frozen = 0;
                            this.spawnParticles(e.x, e.y, '#aeefff', 6);
                        }
                        e.fractured = Math.max(e.fractured||0,evolved ? 5 : 3);
                        if (evolved || alt) e.stunTimer = Math.max(e.stunTimer,alt ? .20 : .35);
                    }
                    const power=linked && !ice && e.slowTimer>0 ? Math.round(damage*1.15) : damage;
                    this.guardHit(tower.type,e,shatter ? power*2 : power,setBonus,false,roar,controlled,critical);
                }
                break;
            }
            case 'fox': {
                const second = evolved && this.enemies.find(e => e !== target && !e.dead && dist(target,e) <= 140);
                for (const e of second ? [target,second] : [target]) {
                    this.impact('fox', e, 25);
                    const value = alt && e.hp<e.maxHp/2 ? Math.round(damage*(final?1.95:1.85))
                        : e === target ? damage : Math.round(damage * .7);
                    if (this.perks.wildfire) this.ignite(e, Math.ceil(value * .16), roar);
                    hit(e, value, true);
                }
                break;
            }
            case 'laser': {
                Sfx.playLaser();
                this.shootCrystal(tower,target);
                const hunt=target.stunTimer>0 && primed(this,tower,target.snaredBy?.id);
                const shot=alt && target.hp>=target.maxHp/2 ? Math.round(damage*(final?1.60:1.55))
                    : evolved && target.hp < target.maxHp / 2 ? damage * 2 : damage;
                if (hunt) this.teamCue(TEAMS[2],target,28);
                // 对地穿甲是激光的核心价值；对空仍保留上面的折损，逼玩家补空防。
                hit(target,hunt?Math.round(shot*1.25):shot,!target.isAir);
                break;
            }
        }
    }

    /** 更新飞行中的子弹 */
    private updateBullets(dt: number): void {
        for (let i = this.bullets.length - 1; i >= 0; i--) {
            const b = this.bullets[i];
            b.life -= dt;
            if (b.life <= 0) {
                this.bullets.splice(i, 1);
                continue;
            }

            const target = this.enemies.find((e) => e.id === b.targetEnemyId);
            if (target) {
                if (b.shadow && !(target.shadows & b.shadow)) delete b.shadow;
                const point=b.shadow?shadowPoint(target,b.shadow):target;
                b.targetX = point.x;
                b.targetY = point.y;
            }

            const dx = b.targetX - b.x;
            const dy = b.targetY - b.y;
            const d = Math.hypot(dx, dy);
            const step = b.speed * dt;

            if (d <= step || d < 12) {
                if (target && !target.dead && b.shadow) {
                    target.shadows &= ~b.shadow;
                    if (!target.shadows) delete target.shadows;
                    this.reports.current.decoys++;
                    this.addFloatText('击中幻影',b.targetX,b.targetY+20,'#bceaff',15);
                    this.spawnParticles(b.targetX,b.targetY,'#8feaff',7);
                } else if (target && !target.dead) {
                    // Use real-time impact lifetimes: at high speed the entire flight can fit in one frame.
                    this.impact(b.type==='stone'?'stone':'popcorn',target,b.type==='stone'?22:16);
                    const power=b.ambush && target.stunTimer>0 ? Math.round(b.damage*1.35) : b.damage;
                    this.guardHit(b.type==='stone'?'slingshot':'popcorn',target,power,b.setBonus,false,!!b.roar,undefined,!!b.critical);
                    if (b.owl && !target.dead) intercept(this,target,b.owl);
                    if (b.frost && (target.slowTimer <= 0 || target.slowFactor >= .55)) { target.slowFactor = .55; target.slowTimer = 1.8; }
                }
                this.spawnParticles(b.x, b.y, b.type === 'popcorn' ? '#fde047' : '#94a3b8', 6);
                this.bullets.splice(i, 1);
            } else {
                b.x += (dx / d) * step;
                b.y += (dy / d) * step;
            }
        }
    }

    private ignite(e: Enemy, damage: number, roar: boolean) {
        // Refresh without postponing a pending tick or replacing a stronger flame.
        if (e.burn && e.burn.damage > damage) return;
        e.burn = { damage, roar, ticks: 3, timer: e.burn?.timer ?? 1 };
    }
    // The bag is already credited. Coalesce only the visual cues, never the items.
    private showDrop(enemy:Enemy,id:number) {
        const item=GEAR[id-1];
        if (!item) return;
        const x=clamp(enemy.x,-598,331), y=clamp(enemy.y,-154,164);
        const live=this.highlights.filter((h):h is GearCue=>h.type==='loot');
        const same=live.find(h=>h.id===id && h.duration-h.life<.34 && distSq(h,{x,y})<110*110);
        if (same) { same.copies++;return; }
        const priority=item.set>=CORE_SETS ? Math.max(3.5,item.grade+.25) : item.grade;
        if (live.length>=3) {
            const low=live.reduce((a,b)=>a.priority<=b.priority?a:b);
            if (low.priority>priority) return;
            this.highlights.splice(this.highlights.indexOf(low),1);
            live.splice(live.indexOf(low),1);
        }
        // Leave the sky for attack warnings and the space over the corpse for the coin spray.
        const spotY=Math.min(42,y), side=x<-100?1:-1;
        const options=[92,-92,258,-258,424,-424].map(d=>clamp(x+d*side,-551,293));
        const clear=options.filter(u=>live.every(h=>Math.abs(h.spotX-u)>158 || Math.abs(h.spotY-spotY)>128));
        const spotX=clear.find(u=>!this.towers.some(t=>Math.abs(u-t.x)<67 && Math.abs(spotY+56-t.y)<64)) ?? clear[0] ?? options[0];
        const delay=.13*live.filter(h=>h.duration-h.life<.26).length;
        const duration=item.grade===5?1.78:item.grade===4?1.64:1.46;
        this.highlights.push({type:'loot',id,icon:'gear_'+item.icon,x,y,spotX,spotY,duration,life:duration+delay,copies:1,priority});
    }
    private onDefeat(enemy: Enemy, roar: boolean) {
        endAssault(this,enemy);
        for (const leader of this.enemies) if (leader.assault) {
            const index=leader.assault.allies.indexOf(enemy.id);
            if (index>=0) leader.assault.allies.splice(index,1);
        }
        this.reports.current.kills++;
        if (enemy.isAir) this.reports.current.airKills++;
        this.journal.kills++;
        advancePass(this,0,enemy.role==='leader' || enemy.kind.endsWith('_boss'));
        this.combo++; this.comboTime=1.65;
        if (this.combo===3 || this.combo===5 || this.combo%10===0) {
            Sfx.playCombo(this.combo);
            this.addFloatText(`连击 ×${this.combo}`,enemy.x,enemy.y+58,'#ffd34f',this.combo>=10?22:19,true);
        }
        if (enemy.role==='leader') {
            if (hunt(this)) this.showDrop(enemy,10);
        }
        if (enemy.role==='leader' || enemy.kind.endsWith('_boss')) {
            this.highlights.push({type:'boss',x:enemy.x,y:enemy.y,life:1,icon:enemy.kind});
            Sfx.playTriumph();
        }
        const stun = roar && Math.random() < .15;
        if (stun) this.impact('bull', enemy, 95);
        if (stun || enemy.burn) {
            for (const e of this.enemies) {
                if (e.dead || distSq(e, enemy) > 95 * 95) continue;
                if (stun) e.stunTimer = Math.max(e.stunTimer, .6);
                if (enemy.burn) this.ignite(e, enemy.burn.damage, enemy.burn.roar);
            }
        }
        const lucky=this.chickens.filter(c=>c.type==='adult' && c.talent==='lucky').length;
        const id=loot(enemy.kind,!this.foundGear,lucky);
        const drop=relicDrop(this,enemy,lucky);
        if (drop) {
            this.relicNotice={...drop,life:3.6};
            if (drop.id) this.showDrop(enemy,drop.id);
        }
        if (!id) return;
        this.foundGear = true;
        this.bag[id]++;
        const item = GEAR[id - 1];
        if (item.grade>=3) this.showDrop(enemy,id);
        else this.addFloatText(`${GRADES[item.grade]} · ${item.name} 入袋`, -100, 195, TINTS[item.grade], 18);
    }

    /** 对敌人结算伤害 (带随机微散开防重叠) */
    public applyDamage(enemy: Enemy, dmg: number, pierce = false, roar = false, source?:TowerType, critical = false): void {
        if (enemy.dead) return;
        // The story lion cannot be accidentally deleted before its scripted collision.
        // It becomes damageable again after reaching the coop and triggering the cue.
        if (enemy.clutch && !this.nearDeathTriggered) return;
        if (enemy.isAir && this.contract?.key==='sky') dmg=Math.round(dmg*1.2);
        if (enemy.shock > 0) dmg=Math.round(dmg*1.12);
        if (!pierce && !enemy.fractured) {
            // 晶光兔走的是“穿地强、对空有折损”的取舍：它能稳定处理铁甲地兽，
            // 但空中目标仍需要巡空鸮或雷云羊补位，避免纯激光成为无脑解。
            if (source==='laser' && enemy.isAir) dmg=Math.max(1,Math.round(dmg*.78));
            // 激光是单体核心。地面兽群压在同一落点时，光束会被目标切换和遮挡拖慢，
            // 让雷云羊、霜羽鸭和赤尾狐在密集波次里有明确的补位价值。
            if (source==='laser' && !enemy.isAir) {
                const crowd=this.enemies.filter(ally=>!ally.dead && !ally.isAir
                    && distSq(ally,enemy)<=135*135).length;
                if (crowd>=4) dmg=Math.max(1,Math.round(dmg*.82));
            }
            if (source && source!=='slingshot' && highFlight(this,enemy)) {
                const factor=source==='laser' ? (this.wave===18 ? 1 : .55) : .35;
                dmg=Math.max(1,Math.round(dmg*factor));
            }
            const cover=flagCover(this,enemy);
            if (cover) dmg=Math.max(1,Math.round(dmg*(1-cover/100)));
            const shield=castArmor(this.wave,enemy);
            if (shield) dmg=Math.max(1,Math.round(dmg*(1-shield/100)));
            if (enemy.affix==='iron') dmg=Math.max(1,Math.round(dmg*.65));
            if (enemy.dig) dmg=Math.max(1,Math.round(dmg*.45));
            if (enemy.kind === 'tiger') dmg = Math.round(dmg * (dmg < 100 ? .48 : .8));
            if (enemy.kind !== 'lion' && this.enemies.some(e => e.kind === 'lion' && !e.dead && distSq(e, enemy) <= 120 * 120)) {
                dmg = Math.round(dmg * .74);
            }
        }
        if (source) recordHit(this.reports.current,source,enemy,dmg);
        enemy.hp -= dmg;
        if (enemy.affix==='heart' && !enemy.spent && enemy.hp>0 && enemy.hp<=enemy.maxHp*.5) {
            enemy.spent=true;
            const blocked=enemy.stunTimer>0 || !!enemy.frozen;
            if (!blocked) enemy.hp+=Math.round(enemy.maxHp*.22);
            this.addFloatText(blocked?'回春被阻止':'回春 +22%',enemy.x,enemy.y+45,blocked?'#ffd590':'#a3ff99',16);
        }
        if (!enemy.hitFlashTimer) enemy.hitFlashTimer = ACTION_TIME.hit;
        const boss = enemy.kind === 'weasel_boss' || enemy.kind === 'eagle_boss';
        if (boss && !enemy.enraged && enemy.hp > 0 && enemy.hp <= enemy.maxHp / 2) {
            enemy.enraged = true;
            enemy.speed *= 1.25;
            enemy.atkCooldown *= .8;
            this.addFloatText('首领狂暴！', enemy.x, enemy.y + 48, '#ff7951', 19);
        }
        // 高频攻击刷新击退而不叠加，避免把敌人永久挡在射程边缘。
        const push = boss || enemy.kind === 'lion' || enemy.kind === 'tiger' ? 12 : Math.min(60, 20 + dmg * .25);
        // 按 0.25 秒窗口限流：晶光兔 0.1 秒一发，若每发都推送就等于把敌人钉在原地。
        if (this.sceneTime - (enemy.knockAt ?? -9) > .25) {
            enemy.knockAt = this.sceneTime;
            enemy.knockbackVx = -Math.cos(enemy.angle) * push;
            enemy.knockbackVy = -Math.sin(enemy.angle) * push;
        }
        const jx = rnd(-12, 12);
        const jy = rnd(-4, 10);
        if (critical) {
            this.spawnParticles(enemy.x, enemy.y + 8, '#ffd34f', 10);
            Sfx.playCritical();
        }
        this.addFloatText(`-${dmg}`, enemy.x + jx, enemy.y + 16 + jy, critical ? '#f0b429' : '#ef4444', critical ? 22 : 14, critical);

        if (enemy.hp <= 0 && !enemy.dead) {
            const firstKill=this.journal.kills===0 && !!this.rookie.first && !this.rookie.first.end;
            enemy.dead = true;
            this.journey.energy = Math.min(100, this.journey.energy + (boss ? 16 : (enemy.affix ? 6 : 2) + (this.contract?.key==='rush' ? 1 : 0)));
            this.onDefeat(enemy, roar);
            const bounty=earlyBounty(this,!!enemy.affix);
            if (boss) {
                this.hitStopTimer = .055;
                this.farm.bosses++;
                this.chests++;
                const trophy=bossDrop(this,enemy);
                if (trophy) this.showDrop(enemy,trophy);
            }
            const reward = bounty + enemy.goldReward + 2 * (this.perks.bounty || 0) + (!boss && this.contract?.key==='bounty' ? 3 : 0) + (firstKill ? 20 : 0);
            this.gold += reward;
            this.coins.drop(enemy,reward);
            if (firstKill) {
                this.gainXP(10);
                this.addFloatText('首杀补给 +20G · +10经验',enemy.x,enemy.y+54,'#f0b429',19,true);
                Sfx.playTreasure();
            }
            if (enemy.isAir) {
                Sfx.playEagleScreech();
            } else {
                Sfx.playWeaselHit();
            }
        }
    }

    private bite(e:Enemy) {
        if (this.sceneTime-(this.lunges.get(e) ?? -Infinity)>.25) this.lunges.set(e,this.sceneTime);
        this.damageCoop(e.damage,e);
        Sfx.playCoopHit();
    }
    /** 密集拆台的余波会直接传到鸡舍，逼迫玩家在晚波分散阵型。 */
    public siegeShock(amount:number): void {
        if (!Number.isSafeInteger(amount) || amount<=0 || this.coopHp<=0) return;
        this.addFloatText('拆台冲击 -' + amount + '!', CONFIG.COOP_POS.x, CONFIG.COOP_POS.y+82, '#ffb45b', 18);
        this.damageCoop(amount);
    }
    /** Start the deterministic story danger beat at the first live contact of wave 13. */
    private triggerNearDeath(lion?: Enemy): void {
        if (this.nearDeathTriggered || this.wave !== STORY_CLUTCH_WAVE || this.wave > STORY_WAVES || this.coopHp <= 0) return;
        const target = Math.max(1, Math.floor(this.coopMaxHp * .11));
        this.coopHp = Math.min(this.coopHp, target);
        this.nearDeathTriggered = true;
        this.nearDeathLionId = lion?.id || 0;
        this.nearDeathWave = this.wave;
        this.nearDeathMinRatio = this.coopHp / Math.max(1, this.coopMaxHp);
        this.nearDeathActive = true;
        this.nearDeathGuard = true;
        this.nearDeathRecoveryTimer = 2.7;
        this.nearDeathCueLife = 2.2;
        this.hitStopTimer = Math.max(this.hitStopTimer, .16);
        this.highlights.push({type:'clutch',x:-420,y:35,life:1.25,icon:'lion'});
        this.spawnParticles(CONFIG.COOP_POS.x, CONFIG.COOP_POS.y, '#ef4444', 22);
        this.addFloatText('狮王撞栏 · 鸡舍只剩 11%', CONFIG.COOP_POS.x, CONFIG.COOP_POS.y + 76, '#ff6b61', 23, true);
        Sfx.playNearDeath();
    }

    /** Recover the scripted danger beat at a safe, readable HP before the wave can fail. */
    private recoverNearDeath(): void {
        if (!this.nearDeathActive) return;
        this.nearDeathActive = false;
        this.nearDeathRecovered = true;
        this.coopHp = Math.max(this.coopHp, Math.ceil(this.coopMaxHp * .42));
        this.nearDeathCueLife = Math.max(this.nearDeathCueLife, 1.15);
        this.addFloatText('鸡舍稳住了 · 还能撑！', CONFIG.COOP_POS.x, CONFIG.COOP_POS.y + 76, '#8ff0b0', 20, true);
        Sfx.playTriumph();
    }

    /** 鸡舍扣血（去重叠防抖，失守提示只出现一次） */
    private damageCoop(amount: number, attacker?:Enemy): void {
        if (this.coopHp <= 0) return;
        // The scripted beat absorbs follow-up hits until the recovery cue lands.
        if (this.nearDeathActive && this.wave === this.nearDeathWave) return;

        let guardHen: Chicken | undefined;
        if (this.book.shield) {
            const hen=this.chickens.find(c=>this.intents.get(c.id)==='guard' && this.chickens.some(k=>k.type==='chick' && distSq(c,k)<38*38));
            if (hen) {
                guardHen=hen;
                this.book.shield=false;
                this.addFloatText(`${nickname(hen)} · 护雏挡下 ${Math.min(amount,12)}`,hen.x,hen.y+43,'#a5ffe0',16);
                amount=Math.max(0,amount-12);
            }
        }
        amount=answer(this,amount);
        if (guardHen) {
            guardHen.history.saves++;
            if (typeof guardHen.callSign === 'number') {
                this.reports.current.helper=guardHen.callSign;
                this.reports.current.assists++;
            }
        }
        if (!amount) return;

        if (this.wave===3 && attacker?.affix) this.field.resolved=true;

        // First contact on story wave 13 always creates the same danger beat.
        // It is deterministic, visible, and protected from turning into a loss.
        if (this.wave === STORY_CLUTCH_WAVE && this.wave <= STORY_WAVES && !this.nearDeathTriggered && attacker?.clutch) {
            this.triggerNearDeath(attacker);
            return;
        }
        if (this.nearDeathGuard && this.wave === this.nearDeathWave && this.nearDeathRecovered) {
            const floor = Math.ceil(this.coopMaxHp * .34);
            amount = Math.min(amount, Math.max(0, this.coopHp - floor));
            if (!amount) return;
        }
        this.book.hurt=true;
        if (attacker) this.reports.current.loss[attacker.isAir?2:attacker.pathSide==='left'?0:1]+=Math.min(this.coopHp,amount);
        this.coopHp -= amount;
        counterattack(this);
        if (this.sceneTime-this.coopStruck>.32) this.coopStruck=this.sceneTime;
        this.hitStopTimer = Math.max(this.hitStopTimer, 0.045);

        const now = Date.now();
        if (now - this.lastCoopHitTextTime > 350) {
            this.lastCoopHitTextTime = now;
            const jx = rnd(-22, 22);
            const jy = rnd(-8, 8);
            this.addFloatText(`鸡舍受创 -${amount}!`, CONFIG.COOP_POS.x + jx, CONFIG.COOP_POS.y + 65 + jy, '#ef4444', 18);
        }

        if (this.coopHp <= 0) {
            if (!this.journey.phoenix && this.hasMutation('phoenix')) {
                this.journey.phoenix = true;
                this.gesture(this.chickens.find(c=>c.type==='adult' && c.mutation==='phoenix')!);
                this.coopHp = Math.ceil(this.coopMaxHp * .5);
                this.spawnParticles(-100,50,'#ff9158',24);
                this.addFloatText('凤凰鸡 · 浴火重生',-100,130,'#ffdb71',22);
                return;
            }
            if (!this.phoenixUsed && this.hasHen('phoenix')) {
                this.phoenixUsed = true;
                this.coopHp = Math.ceil(this.coopMaxHp * .35);
                this.spawnParticles(CONFIG.COOP_POS.x, 50, '#ffb542', 24);
                this.addFloatText('凤凰血脉 · 鸡舍重生！', -100, 130, '#ffdb71', 22);
                return;
            }
            this.coopHp = 0;
            this.waveState = 'over';
            recordFirst(this,0);
            if (!this.coopBrokenNotified) {
                this.coopBrokenNotified = true;
                this.addFloatText(this.canRunErrand?'鸡舍失守 · 可接配货自救':'鸡舍失守 · 可重建再战', CONFIG.COOP_POS.x, 85, '#ef4444', 21);
            }
        }
    }

    /** 添加浮空文字 */
    public addFloatText(text: string, x: number, y: number, color = '#ffffff', size = 16, critical = false): void {
        let targetX = x;
        let targetY = y;

        // 防叠处理：向上推开避让，只要与任何存活飘字距离过近 (|dx| < 90 且 |dy| < 24)，就推至该飘字上方并微抖横坐标
        let shifted = true;
        let passes = 0;
        while (shifted && passes < 6) {
            shifted = false;
            passes++;
            for (const ft of this.floatingTexts) {
                if (Math.abs(ft.x - targetX) < 90 && Math.abs(ft.y - targetY) < 24) {
                    targetY = ft.y + 25;
                    targetX += rnd(-15, 15);
                    shifted = true;
                }
            }
        }

        // 限制最大飘字数量，防止堆积
        if (this.floatingTexts.length > 16) {
            this.floatingTexts.shift();
        }
        this.floatingTexts.push({
            id: this.nextId++,
            text,
            x: targetX,
            y: targetY,
            color,
            size,
            life: 1.3,
            maxLife: 1.3,
            critical,
        });
    }

    /** 生成粒子 */
    public spawnParticles(x: number, y: number, color: string, count = 6): void {
        for (let i = 0; i < count; i++) {
            const a = rnd(0, Math.PI * 2);
            const spd = rnd(40, 120);
            this.particles.push({
                x,
                y,
                vx: Math.cos(a) * spd,
                vy: Math.sin(a) * spd,
                r: rnd(2, 4),
                color,
                life: 0.5,
                maxLife: 0.5,
            });
        }
    }

    private updateParticles(dt: number): void {
        for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
            const ft = this.floatingTexts[i];
            ft.life -= dt;
            ft.y += 26 * dt;
            if (ft.life <= 0) {
                this.floatingTexts.splice(i, 1);
            }
        }

        for (let i = this.particles.length - 1; i >= 0; i--) {
            const p = this.particles[i];
            p.life -= dt;
            p.x += p.vx * dt;
            p.y += p.vy * dt;
            if (p.life <= 0) {
                this.particles.splice(i, 1);
            }
        }
    }
}
