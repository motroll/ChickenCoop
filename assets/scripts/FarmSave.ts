import { newManor, validManor } from './Manor';
import { reports, validReports } from './BattleReport';
import { CAPTAINS, HEROES, NAMES, newHistory, nextName, validLife } from './FarmLife';
import { validEstate, validTraining, RECIPES } from './Estate';
import { isKing, withinMark } from './BeastKings';
import { hunter } from './Maneuvers';
import { validArrival } from './WildPacks';
import { guardHP, RAID_TARGETS } from './Siege';
import { fieldOrders, validOrders } from './FieldTactics';
import { huntBook, validWatch, watchBook } from './NightWatch';
import { makePass, refreshPass, validPass, THEMES } from './HarvestPass';
import { makeDaily, migrateDaily, refreshDaily, validDaily } from './Daily';
import { isAffix, scout } from './Seasons';
import { flockBook, validBook } from './Orchard';
import { consign, journal, refresh, validJournal } from './Journal';
import { forkFor } from './Trails';
import { chapter, KING_LIMIT, STORY_WAVES, journey, validJourney, MUTATION_KEYS, WINDUP } from './Adventure';
import { catchUp, firstRun, rookie, validRookie } from './Rookie';
import { validAwake, RESIST_WAVE } from './Awakening';
import { BONUSES, CORE_DESIGNS, DESIGNS, relicBook, emptyBag, GEAR, TALENTS, Talent } from './Workshop';
import { album, validAlbum } from './Album';
import { sys } from 'cc';
import { CONFIG } from './Config';
import { BREED_KEYS, validLegacy, MAX_LEVEL, PERK_KEYS, xpFor } from './Growth';
import { Sim } from './Sim';
import { clearBook } from './Cockfight';
import { clearKit } from './CockKit';

type Snapshot = ReturnType<Sim['snapshot']>;
const validRole = (e: {kind:string; role?:string}) => e.role === 'siege' ? e.kind === 'weasel'
    : e.role === undefined || ['leader','treasure','digger','roar','pack','bank'].includes(e.role);
const kinds = ['weasel', 'weasel_boss', 'eagle', 'eagle_boss', 'wolf', 'tiger', 'lion'];
const count = (n: number) => Number.isSafeInteger(n) && n >= 0;

// A sold target may still be marked until the attack lands. Never rebind it to its replacement.
function validAttack(e: Snapshot['enemies'][number], spread: boolean): boolean {
    if (e.claw !== undefined || e.swiped !== undefined) {
        if (!['wolf','tiger','lion'].includes(e.kind)) return false;
        if (e.claw !== undefined && (e.swiped || !count(e.claw.id) || !Number.isFinite(e.claw.left)
            || e.claw.left <= 0 || e.claw.left > .3)) return false;
    }
    const ids = e.markedGuards;
    if (e.assault!==undefined) {
        const a=e.assault;
        const distinct=(values:number[],limit:number)=>Array.isArray(values) && values.length<=limit
            && values.every(count) && new Set(values).size===values.length;
        return !!a && !e.maneuver && !e.claw && !e.role && !e.affix && !!e.windup
            && [a.x,a.y,e.targetX,e.targetY].every(Number.isFinite)
            && distinct(a.allies,e.kind==='lion'?3:e.kind==='wolf'?1:0) && !a.allies.includes(e.id)
            && !!ids && ids.length>0 && distinct(ids,e.kind==='tiger'?3:1);
    }
    if (e.role === 'siege') {
        if (!e.windup) return !e.dig && ids === undefined;
        return e.dig === e.windup && Number.isFinite(e.targetX) && Number.isFinite(e.targetY)
            && Array.isArray(ids) && ids.length > 0 && ids.length <= RAID_TARGETS
            && ids.every(count) && new Set(ids).size === ids.length;
    }
    if (ids!==undefined && (e.role==='roar' || e.role==='pack')) {
        return e.prepared===true && !!e.windup && !e.claw && !e.secondCast && !e.isAir
            && [e.targetX,e.targetY].every(Number.isFinite) && Array.isArray(ids)
            && (e.role==='roar' ? e.kind==='tiger' && ids.length===1 : e.kind==='lion' && ids.length<=3)
            && ids.every(count) && new Set(ids).size===ids.length;
    }
    return ids === undefined || (e.kind === 'eagle_boss' && e.secondCast && e.windup > 0
        && Array.isArray(ids) && ids.length <= (spread ? 5 : 2) && ids.every(count));
}

/** Validate a complete candidate before modifying the running farm. */
function valid(s: Snapshot, defaults: Snapshot): boolean {
    if (!s || !validReports(s.reports,s.wave) || !validBook(s.book,s.chickens,s.eggs) || !validRookie(s.rookie) || !validJournal(s.journal) || !validAlbum(s.album) || !validDaily(s.daily) || !s.farm || !s.perks || Array.isArray(s.perks)) return false;
    const profile=s.farm;
    if (!validLife(profile.level,profile.bestLove,profile.service)
        || !count(s.book.leader) || typeof s.book.cared!=='boolean' || typeof s.book.ordered!=='boolean'
        || (s.book.leader && (profile.level<CAPTAINS || !s.towers.some(t=>t.id===s.book.leader)))
        || !s.chickens.every(c=>count(c.callSign) && c.callSign<NAMES && count(c.love) && c.love<=profile.bestLove)) return false;
    for (const c of s.chickens) {
        if (c.motherId!==undefined && (!count(c.motherId) || c.motherId>=c.id)) return false;
        if (c.shelter!==undefined && (c.type!=='chick' || !Number.isFinite(c.shelter) || c.shelter<0 || c.shelter>1.1)) return false;
        const h=c.history;
        if (!h || ![h.since,h.waves,h.bosses,h.best,h.eggs,h.chicks,h.saves].every(count)
            || (h.counters!==undefined && !count(h.counters)) || h.bosses>h.waves || h.chicks>h.eggs || (h.parent!==undefined && (!count(h.parent) || h.parent>=NAMES))) return false;
    }
    if (s.eggs.some(e=>e.mother===undefined ? e.motherName!==undefined :
        !count(e.mother) || e.mother>=e.id || !count(e.motherName) || e.motherName>=NAMES)) return false;
    if (!validLegacy(profile.level,profile.bestWave,profile.legacyXP,profile.generation,profile.path)) return false;
    if (!validPass(s.pass) || !validManor(s.manor,s.pass.houses) || !validWatch(s.watch,s.wave)) return false;
    const hunt=s.watch.hunt;
    if (!validOrders(s.field,s.wave,s.waveState==='prepare',hunt.active) || (hunt.active && s.journey?.settlement)
        || (hunt.last && !s.journey?.settlement) || (hunt.active && s.reports.current.from!==s.wave-(s.wave-1)%5)) return false;
    const editions = new Set<number>();
    for (const c of [...s.chickens, ...s.eggs]) {
        const k=c.edition;
        if(k===undefined)continue;
        if(!Number.isInteger(k) || !THEMES[k] || !(s.pass.birds & (1<<k)) || editions.has(k)
            || ('incubating' in c && (!c.incubating || c.cross!==undefined)))return false;
        editions.add(k);
    }
    for (const shape of [defaults, defaults.farm]) {
        const value = shape === defaults ? s : s.farm;
        for (const key of Object.keys(shape)) {
            if (typeof shape[key] !== typeof value[key] || Array.isArray(shape[key]) !== Array.isArray(value[key])) return false;
            if (typeof shape[key] === 'number' && !Number.isFinite(value[key])) return false;
        }
    }
    const talent = (key?: Talent) => key === undefined || Object.prototype.hasOwnProperty.call(TALENTS, key);
    const flag = (value?: boolean) => value === undefined || typeof value === 'boolean';
    const timer = (value?: number) => value === undefined || (Number.isFinite(value) && value >= 0);
    // An effect may outlive its caster, but cannot refer to a future deployment.
    const source=(id:number)=>count(id) && id>0 && id<s.nextId;
    const mark=(m:{id:number;left:number},limit:number)=>m===undefined ||
        !!m && source(m.id) && Number.isFinite(m.left) && m.left>0 && m.left<=limit;
    if (!s.enemies.every(e=>e.shadows===undefined || (s.wave>=10 && e.kind==='eagle_boss' && e.prepared
        && !!e.windup && !e.secondCast && [1,2,3].includes(e.shadows)))
        || !s.bullets.every(b=>b.shadow===undefined || b.type==='stone' && [1,2].includes(b.shadow))) return false;
    if (!s.towers.every(t=>validAwake(t,s.nextId)) || s.towers.filter(t=>t.volley).length>1
        || (s.waveState==='prepare' && s.towers.some(t=>t.volley))
        || !s.enemies.every(e=>e.resolve===undefined || (s.wave>=RESIST_WAVE && mark(e.resolve,5)))) return false;
    if (!s.enemies.every(e=>mark(e.rime,1.65) && mark(e.snaredBy,4)
        && (e.interceptedBy===undefined || e.kind==='eagle' && !!e.assault && Array.isArray(e.interceptedBy)
            && e.interceptedBy.every(source) && new Set(e.interceptedBy).size===e.interceptedBy.length))
        || !s.towers.every(t=>t.surgeWait===undefined || t.type==='tesla' && timer(t.surgeWait) && t.surgeWait<=3)
        || !s.bullets.every(b=>b.owl===undefined || b.type==='stone' && source(b.owl))) return false;
    if (!validJourney(s.journey) || (s.journey.settlement && (s.wave<=STORY_WAVES || s.wave%5!==1
        || s.waveState!=='prepare' || s.journey.event>=0 || s.chests!==0 || s.farm.bestWave<s.wave-1
        || (s.journey.settlement.first && s.wave!==STORY_WAVES+1))) || (s.journey.event >= 0 && s.waveState !== 'prepare')
        || !s.chickens.every(c => (c.mutation === undefined || MUTATION_KEYS.includes(c.mutation)) && timer(c.powerTimer) && flag(c.paidOnce))
        || !s.enemies.every(e => (e.affix===undefined || (isAffix(e.affix) && !e.role && ['weasel','wolf','eagle'].includes(e.kind)))
            && flag(e.spent) && (!e.spent || e.affix==='heart' || e.affix==='rush') && timer(e.windup) && (e.windup || 0)<=WINDUP && flag(e.prepared)
            && flag(e.enraged) && flag(e.secondCast) && (!e.secondCast || (e.prepared && e.enraged && e.kind.endsWith('_boss')))
            && (e.escort===undefined || (e.escort===true && e.kind==='weasel' && (!!e.affix || e.role==='siege')))
            && timer(e.dig) && flag(e.dug) && validRole(e) && flag(e.swiped) && validAttack(e,s.watch.plan==='spread'))) return false;
    if (s.bag.length !== GEAR.length + 1 || s.bag[0] !== 0 || !s.bag.every(count)
        || !s.chickens.every(c => talent(c.talent) && flag(c.locked) && flag(c.breeder)
            && (!c.breeder || (c.locked && c.type === 'adult'))) || s.chickens.filter(c => c.breeder).length > 1 || !s.eggs.every(e => talent(e.parentTalent))
        || !s.towers.every(t => t.gear === undefined || (Array.isArray(t.gear) && t.gear.length === 3
            && t.gear.every((id, slot) => count(id) && (!id || GEAR[id - 1]?.slot === slot))))
        || !s.bullets.every(b => flag(b.ambush) && flag(b.roar) && (b.setBonus===undefined || BONUSES.includes(b.setBonus))) || !s.enemies.every(e => timer(e.frozen) && timer(e.thaw)
            && (e.burn === undefined || (e.burn && count(e.burn.damage) && [1, 2, 3].includes(e.burn.ticks)
                && typeof e.burn.roar === 'boolean' && Number.isFinite(e.burn.timer))))) return false;
    const f = s.farm;
    if (!validEstate(f) || (s.book.training!==null && !validTraining(s.book.training,f.level))) return false;
    const pedigrees=new Set<string>();
    for (const e of s.eggs) if (e.pedigree!==undefined) {
        const recipe=RECIPES.find(r=>r.key===e.pedigree);
        if (!recipe || f.level<recipe.level || !e.incubating || e.breed!=='common' || e.cross!==undefined
            || e.edition!==undefined || e.rare || pedigrees.has(e.pedigree)) return false;
        pedigrees.add(e.pedigree);
    }
    if (!count(f.nestLevel) || !CONFIG.NESTS[f.nestLevel - 1] || !count(s.errandWave) || s.errandWave > s.wave
        || (s.regrouping && (s.errandWave !== s.wave || s.waveState === 'over'))) return false;
    if (![f.level, f.xp, f.hatched, f.bestWave, f.bosses, s.wave, s.gold, s.chests, s.nextId].every(count)
        || !f.level || f.level > MAX_LEVEL || (f.level===MAX_LEVEL && f.xp!==0) || f.xp >= xpFor(f.level) || !s.wave || !s.nextId
        || (s.rallySeconds !== -1 && (s.rallySeconds < 0 || s.rallySeconds > 5))
        || s.coopMaxHp <= 0 || s.coopHp < 0 || s.coopHp > s.coopMaxHp || s.weatherSeconds < 0
        || !count(f.incubatorLevel) || !CONFIG.INCUBATORS[f.incubatorLevel - 1]
        || !count(s.fortifications) || s.fortifications > CONFIG.FORTIFY_LIMIT || ![1, 2, 5, 10].includes(s.timeScale)
        || !['prepare','spawning','fighting','over'].includes(s.waveState)) return false;
    if (!f.discovered.every(b => BREED_KEYS.includes(b)) || ![0,3].includes(s.choices.length)
        || new Set(s.choices).size !== s.choices.length || !s.choices.every(k => PERK_KEYS.includes(k))
        || !Object.keys(s.perks).every(k => PERK_KEYS.some(p => p === k) && count(s.perks[k]))) return false;
    const scheduled=hunter(s.wave);
    let tactics=0;
    for (const actor of [...s.spawnQueue,...s.enemies]) {
        if (actor.maneuver!==undefined && actor.maneuver!==true) return false;
        if (!actor.maneuver && !('assault' in actor && actor.assault!==undefined)) continue;
        if (++tactics>1 || actor.kind!==scheduled || actor.role || actor.affix || actor.escort) return false;
    }
    const trails=chapter(s.wave).trails;
    const coords = (obj: {id: number; x: number; y: number}) => count(obj.id) && obj.id < s.nextId && Number.isFinite(obj.x) && Number.isFinite(obj.y);
    return s.chickens.every(c => coords(c) && BREED_KEYS.includes(c.breed) && ['adult','chick'].includes(c.type) && Number.isFinite(c.eggTimer))
        && s.eggs.every(e => count(e.id) && BREED_KEYS.includes(e.breed) && e.incTotalTime > 0 && Number.isFinite(e.incTimer))
        && s.towers.every(t => coords(t) && Object.keys(CONFIG.TOWERS).includes(t.type) && [1,2,3,4,5].includes(t.level) && t.range > 0 && t.damage > 0)
        && s.enemies.every(e => coords(e) && (e.fork===undefined || (e.fork===true && !e.isAir && !!forkFor(trails,e.pathSide))) && kinds.includes(e.kind) && Number.isFinite(e.hp) && count(e.pathIndex))
        && s.spawnQueue.every(e => (e.affix===undefined || (isAffix(e.affix) && !e.role && ['weasel','wolf','eagle'].includes(e.kind))) && kinds.includes(e.kind) && Number.isFinite(e.delay)
            && validRole(e) && validArrival(e) && (!e.fork || !!forkFor(trails,e.fork)))
        && s.towers.every(t=>flag(t.alternate) && (!t.alternate || t.level>=3) && timer(t.dazed)
            && (t.shove===undefined || (t.shove && Number.isFinite(t.shove.angle) && t.shove.left>0 && t.shove.left<=.58 && Number.isFinite(t.shove.left)))
            && (t.wear===undefined || (count(t.wear) && t.wear<guardHP(t)))
            && (t.fed===undefined || (count(t.fed) && t.fed<=CONFIG.EGG_FEED_MAX)))
        && s.bullets.every(b => coords(b) && Number.isFinite(b.life));
}

/** A device-local save per login mode. A temporary WeChat auth code is not a stable account ID. */
export class FarmSave {
    private key: string;
    private elapsed = 0;
    private last = '';
    public status = '本机自动存档';
    private unavailable = false;
    constructor(private sim: Sim, mode: string) { this.key = `chicken_coop_v1_${mode}`; }

    public load(): boolean {
        try {
            const raw = sys.localStorage.getItem(this.key);
            if (!raw) return false;
            const data = JSON.parse(raw);
            // 早期 v1 存档没有鼓舞状态，读档时补一次本波可用次数。
            if (data?.run && data.run.rallySeconds === undefined) data.run.rallySeconds = -1;
            if (data?.run && data.run.album === undefined) data.run.album = album(Date.now());
            const run = data?.run;
            if (run && run.reports===undefined) run.reports=reports(run.wave,run.waveState!=='prepare' || run.wave%5!==1);
            if (run?.reports) for (const report of [run.reports.current,run.reports.previous]) if (report) {
                if (report.airKills===undefined) report.airKills=0;
                if (report.armorBreaks===undefined) report.armorBreaks=0;
            }
            if (run?.album && run.album.raidOre===undefined && run.album.raidCards===undefined) run.album.raidOre=run.album.raidCards=0;
            if (run?.farm && run.farm.legacyXP===undefined && run.farm.generation===undefined && run.farm.path===undefined)
                run.farm.legacyXP=run.farm.generation=run.farm.path=0;
            if (run?.album && run.album.friends === undefined) run.album.friends = [];
            if (run && run.journey === undefined) run.journey = { ...journey(), due:run.wave,
                kingMisses:Math.min(KING_LIMIT-1,run.farm.hatched) };
            if (run?.journey && run.journey.kingMisses===undefined) {
                // A previous king has no recorded hatch date; only the current dry streak is certain.
                run.journey.kingMisses=run.journey.seen.includes('king') ? run.journey.missed : Math.min(KING_LIMIT-1,run.farm.hatched);
            }
            if (run?.journey && run.journey.settlement===undefined) run.journey.settlement=null;
            if (run?.journey && run.journey.scout===undefined) run.journey.scout=run.waveState==='prepare'?scout(run.wave):'';
            if (run?.journey && run.journey.meal===undefined) run.journey.meal=false;
            if (run?.journey && run.journey.fangs===undefined && run.journey.quills===undefined) {
                run.journey.fangs=0; run.journey.quills=0;
            }
            if (run && run.field===undefined) run.field=fieldOrders();
            const beforeRelics=run?.watch?.relics===undefined;
            if (run && run.watch===undefined) run.watch=watchBook();
            if (run?.watch && run.watch.relics===undefined) {
                run.watch.relics=relicBook();
                const old=run.watch.levels;
                if (Array.isArray(old) && old.length===CORE_DESIGNS) old.push(...Array(DESIGNS.length-CORE_DESIGNS).fill(0));
            }
            if (run?.watch && run.watch.hunt===undefined) run.watch.hunt=huntBook();
            if (run?.watch && run.watch.evolution===undefined) run.watch.evolution='';
            if (run && run.pass===undefined) run.pass=makePass();
            if (run && run.daily===undefined) {
                run.daily=makeDaily();
                if (run.journal?.day===run.daily.day) {
                    run.daily.waves=run.journal.waves;
                    run.daily.eggs=run.journal.hatch;
                }
                const yard=run.album?.mine;
                if (yard?.day===run.daily.day && yard.visited?.some((v:string)=>/^(like:|gift:|aid:)/.test(v)))
                    run.daily.social=1;
            }
            if (run?.daily) migrateDaily(run.daily);
            if (run && run.manor===undefined) run.manor=newManor();
            if (run && run.journal === undefined) run.journal = journal();
            if (run?.journal && run.journal.reunionDay===undefined && run.journal.reunions===undefined) {
                run.journal.reunions=0;
                run.journal.reunionDay=run.farm?.bestLove>0?run.journal.day:-1;
            }
            const oldFormation=run && run.book?.answered===undefined;
            if (run && run.book===undefined) {
                run.book=flockBook(); run.book.hurt=run.waveState!=='prepare';
                for (const c of run.chickens) c.trait=c.id%3;
            }
            if (run?.farm && run.farm.service===undefined && run.farm.bestLove===undefined) {
                run.farm.service=HEROES.map(()=>0);run.farm.bestLove=0;
                Object.assign(run.book,{leader:0,ordered:false,cared:false});
                for (const c of run.chickens) {c.love=0;c.callSign=nextName(c,run.chickens);}
            }
            if (oldFormation) {
                run.book.answered=false;
                for (const c of run.chickens) c.history=newHistory(run.journal.day);
                // Legacy guards shared a health curve. Keep their fraction of remaining HP.
                for (const t of run.towers) if (t.wear!==undefined) {
                    const old=120+40*(t.level-1);
                    if (!count(t.wear) || t.wear>=old) throw Error('Invalid legacy wear');
                    t.wear=Math.floor(t.wear*guardHP(t)/old);
                }
            }
            if (run?.book && run.book.countered===undefined) run.book.countered=false;
            if (run?.book && run.book.training===undefined) run.book.training=null;
            if (run?.farm && run.farm.nursery===undefined && run.farm.pasture===undefined) {
                run.farm.nursery=run.farm.pasture=0;
            }
            const legacy=run && run.rookie===undefined;
            if (legacy) run.rookie={...rookie(), muted:run.farm?.bestWave>=5};
            // Only expand the two published legacy layouts. Never renumber worn or stored gear.
            if (Array.isArray(run?.bag) && (run.bag.length===25 || (beforeRelics && run.bag.length===55))) run.bag.push(...Array(GEAR.length+1-run.bag.length).fill(0));
            if (run && run.bag === undefined) run.bag = emptyBag();
            if (run && run.foundGear === undefined) run.foundGear = false;
            if (run && run.phoenixUsed === undefined) run.phoenixUsed = false;
            if (run?.farm && run.farm.incubatorLevel === undefined) {
                run.farm.incubatorLevel = run.incubatorLevel === undefined ? 1 : run.incubatorLevel;
            }
            if (run?.farm && run.fortifications === undefined) {
                // 旧版每次加固 +200。开局声望额外提供 0–95 点，向下取整即可剔除。
                // 老档即使超过新上限也只封顶次数，不扣当前耐久。
                const extra = run.coopMaxHp - CONFIG.INIT_COOP_HP - (run.farm.level - 1) * 30;
                run.fortifications = Math.max(0, Math.min(CONFIG.FORTIFY_LIMIT, Math.floor(extra / 200)));
            }
            if (run?.farm && run.farm.nestLevel === undefined) {
                // 老档不删鸡，已有鸡群分配能容纳它们的最小鸡窝。超过最高级则只暂停生产。
                const tier = CONFIG.NESTS.findIndex(n => n.capacity >= run.chickens.length);
                run.farm.nestLevel = tier < 0 ? CONFIG.NESTS.length : tier + 1;
            }
            if (run && run.errandWave === undefined) run.errandWave = 0;
            if (run && run.regrouping === undefined) run.regrouping = false;
            if (data.version !== 1 || !valid(data.run, this.sim.snapshot())) throw Error('Invalid save');
            // Migrate a wave-guided save once. Preserve tabs already visible under the old rules.
            if (run.rookie.guided && run.rookie.accessFloor===undefined) {
                const stage=Math.max(run.wave,run.farm.bestWave+1);
                run.rookie.accessFloor=stage>=6 ? 5 : stage>=3 ? 2 : 1;
            }
            this.sim.restore(data.run);
            if (legacy) catchUp(this.sim);
            this.departure = Number.isSafeInteger(data.savedAt) && data.savedAt>0 ? data.savedAt : Date.now();
            this.resume();
            this.last = this.signature();
            return true;
        } catch {
            // Keep an unreadable original for recovery; do not silently replace it on the next tick.
            try {
                const raw = sys.localStorage.getItem(this.key);
                if (raw) sys.localStorage.setItem(this.key + '_damaged', raw);
                this.status = '旧档异常，已备份';
            } catch { this.unavailable = true; this.status = '存档不可用'; }
            return false;
        }
    }
    private departure = 0;
    public suspend() {
        if (!this.departure) this.departure = Date.now();
        this.flush();
    }
    public resume() {
        if (!this.departure) return;
        const now=Date.now(), elapsed=now-this.departure;
        this.departure=0;
        const changed=refresh(this.sim.journal,now);
        const rolled=refreshPass(this.sim,now);
        const dailyChanged=refreshDaily(this.sim,now);
        if (elapsed>=1800000) consign(this.sim,elapsed);
        // Persist the new timestamp and consignment together, even when no beds were free.
        if (dailyChanged || rolled || changed || elapsed>=1800000) this.flush();
    }
    private signature(): string {
        const s = this.sim;
        const king=s.enemies.find(e=>!e.dead && e.windup && isKing(e));
        const marked=king?.role==='roar' && s.towers.some(t=>t.id===king.markedGuards?.[0] && withinMark(king,t));
        const d=s.daily;
        return [d.day,d.seen,d.login,d.got,d.waves,d.eggs,d.social,d.cock,d.streak,d.total,d.lastSign,d.makeupSeason,
            king?.id,marked,...s.watch.relics.map(r=>r.kills),s.watch.hunt.active,s.watch.hunt.last,s.field.resolved,!!s.field.haze,!!s.field.rescue,!!s.field.front,s.field.front?.moved,s.book.answered,s.book.countered,s.towers.map(t=>Number(!!t.alternate)+2*Number(!!t.manual)+4*Number(!!t.volley)+8*Number(t.charge===100)).join(','),s.towers.length, s.towers.reduce((n,t)=>n+(t.wear||0),0), s.watch.trial,s.watch.ore,s.pass.day,s.pass.points,s.pass.claimed,s.pass.skin,Math.sign(s.book.lamp),s.book.hurt,s.book.shield,s.book.cared,s.book.ordered,s.book.leader,s.farm.bestLove,s.journal.reunionDay,s.journal.reunions,s.rookie.guided, s.rookie.accessFloor, s.rookie.muted, s.rookie.done, s.rookie.claimed, s.journey.event, s.journey.fangs, s.journey.quills, s.journey.energy, s.journey.kingMisses, !!s.journey.settlement, s.journey.meal, s.journey.phoenix, s.phoenixUsed, s.farm.nursery, s.farm.pasture, s.book.training?.type, s.book.training?.job, s.farm.nestLevel, s.farm.incubatorLevel, s.fortifications, s.errandWave, s.regrouping, s.album.fame, s.album.drops, s.wave, s.waveState, Math.sign(s.rallySeconds), s.gold, s.farm.level, s.farm.xp, s.farm.legacyXP, s.farm.generation, s.farm.path, s.chests, s.choices.length,
            s.autoHatch, s.chickens.length, s.eggs.length, s.timeScale,
            s.chickens.reduce((n, c) => n + Number(c.raising), 0),
            s.eggs.reduce((n, e) => n + Number(e.incubating), 0)].join(':');
    }
    public tick(dt: number): void {
        this.elapsed += dt;
        // Autosave on meaningful changes; coalesce consecutive combat payouts.
        if (this.elapsed >= 5 || (this.elapsed >= .3 && this.last !== this.signature())) this.flush();
    }
    public inherit(path:number,generation:number): boolean {
        if (!this.flush()) return false;
        // init() reclaims equipped gear in place. Restore a deep copy on write failure.
        const before=JSON.parse(JSON.stringify(this.sim.snapshot()));
        if (!this.sim.inherit(path,generation)) return false;
        if (this.flush()) return true;
        this.sim.restore(before);
        return false;
    }
    /** 清档：删掉本机存档，并把当前这一局整体替换成"全新农场"的快照。
     *  只调 sim.init() 是不够的——init 会保留 farm 等级/声望/血统，清完还是满级鸡舍。 */
    public wipe(): void {
        try {
            sys.localStorage.removeItem(this.key);
            sys.localStorage.removeItem(this.key + '_damaged');
            // 斗鸡的改装与战绩是独立存档，清档要一起清，否则新农场还挂着上周的装备。
            clearBook();
            clearKit();
        } catch { /* 读不到存储也要继续把内存里的这一局清掉 */ }
        const fresh = new Sim();
        this.sim.restore(fresh.snapshot());
        // 与"没有存档时首次进入"保持一致：跳过新手指引，但农场从 Lv.1 开始。
        this.sim.rookie.first=firstRun();
        this.sim.rookie.guided = true;
        this.sim.rookie.accessFloor = 1;
        this.elapsed = 0;
        this.last = '';
        this.flush();
    }
    public flush(): boolean {
        if (this.unavailable) return false;
        this.elapsed = 0;
        this.last = this.signature();
        try {
            sys.localStorage.setItem(this.key, JSON.stringify({ version: 1, savedAt: this.departure || Date.now(), run: this.sim.snapshot() }));
            this.status = '已保存到本机';
            return true;
        } catch { this.status = '本机存档失败'; }
    }
}
