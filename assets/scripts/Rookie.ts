import { MASTERY, PROJECTS, RECIPES, SPECIALTY } from './Estate';
import { CONFIG } from './Config';
import type { Sim } from './Sim';
import type { Tower, TowerType } from './Types';
import { GEAR, GRADES } from './Workshop';
import { MAX_LEVEL, xpFor } from './Growth';

// All milestones are independent, permanent and retroactive when a save contains evidence.
export const LESSONS = [
    {name:'安顿鸡群', hint:'在「养鸡」点击饲养小鸡或孵化鸡蛋', item:7},
    {name:'穿上装备', hint:'首次击杀掉装备，进工坊选护卫穿戴', item:13},
    {name:'吹响战鼓', hint:'敌人进场后点顶部「鼓舞」', item:37},
    {name:'初试流派', hint:'守住第 7 波，选择一次强化', item:43},
    {name:'双王之战', hint:'守住第 5 波，留 30 能量打断首领', item:26},
    {name:'邻里来信', hint:'当天游玩满 10 分钟，领取首批技能卡', item:32},
    {name:'蛋液强化', hint:'点场上一位护卫，在管理面板点击「喂蛋」', item:19},
];
// Keep the original six save bits stable, even though feeding is shown second.
export const LESSON_ORDER=[0,6,1,2,3,4,5];
export const ALL_LESSONS=(1<<LESSONS.length)-1;
// Local first-run milestones. No user identifiers, network requests or wall-clock timestamps.
const STEPS=['首次布防','首次饲养或入孵','首次喂蛋','守住第 7 波','首只变异鸡','首次进村','首次打开演练','守住第 5 波'];
export function firstRun(){return {seconds:0,at:STEPS.map(()=>-1),end:0};}
function validFirst(v:ReturnType<typeof firstRun>){
    return !!v && Number.isFinite(v.seconds) && v.seconds>=0 && Number.isInteger(v.end) && v.end>=0 && v.end<=31
        && Array.isArray(v.at) && v.at.length===STEPS.length && v.at.every(t=>Number.isInteger(t)&&t>=-1&&t<=v.seconds);
}
export function recordFirst(s:Sim,dt:number,visit=false,drill=false){
    const f=s.rookie.first;
    if(!f||f.end)return;
    f.seconds+=Math.max(0,Math.min(.5,dt));
    const mark=(i:number)=>{if(f.at[i]<0)f.at[i]=Math.floor(f.seconds);};
    if(s.towers.length>CONFIG.STARTER_TOWERS.length)mark(0);
    if(s.rookie.done&1)mark(1);
    if(s.rookie.done&64)mark(2);
    if(s.wave>7)mark(3);
    if(s.journey.seen.length)mark(4);
    if(visit)mark(5);
    if(drill)mark(6);
    if(s.wave>5)mark(7);
    if(s.waveState==='over'||s.wave>30)f.end=Math.min(31,s.wave);
}
export function firstReport(s:Sim){
    const f=s.rookie.first;
    if(!f)return '此存档从旧版本迁入，未记录首局时间';
    const time=(v:number)=>v<0?'未达成':Math.floor(v/60)+':'+('0'+Math.floor(v%60)).slice(-2);
    const rows=STEPS.map((k,i)=>k+'  '+time(f.at[i]));
    const state=f.end===31?'主线通关':f.end?`第 ${f.end} 波失守`:'进行中';
    return [`首局足迹 · ${state} · 前台 ${time(f.seconds)}`,...rows.slice(0,4).map((r,i)=>r+'      /      '+rows[i+4])].join('\n');
}
export function rookie() { return {first:undefined as ReturnType<typeof firstRun>|undefined,done:0, claimed:0, muted:false, guided:undefined as boolean|undefined, accessFloor:undefined as number|undefined}; }
export type Rookie=ReturnType<typeof rookie>;
export function validRookie(r:Rookie) {
    return !!r && (r.first===undefined || validFirst(r.first)) && (r.accessFloor===undefined || [1,2,5].includes(r.accessFloor)) && (r.guided===undefined || typeof r.guided==='boolean') && typeof r.muted==='boolean' && [r.done,r.claimed].every(n=>Number.isInteger(n) && n>=0 && n<=ALL_LESSONS)
        && (r.claimed & r.done)===r.claimed;
}
// Farm progression persists across runs. Skipping combat lessons never grants farm levels.
export const UNLOCK = { workshop:2, talents:3, village:4, season:5, cock:6 } as const;

/**
 * The first-run ladder is intentionally expressed as data and pure predicates.
 * UI code consumes these helpers so an unopened system has no reason to create
 * an entry node just to paint it disabled.
 */
export const ONBOARDING_SEQUENCE = ['养成','任务','签到','赛季','社交'] as const;
export type OnboardingStage = 0 | 1 | 2 | 3 | 4 | 5;
export function firstChoiceComplete(s:Sim): boolean {
    // Bit 8 is written by Sim.choose(). Older saves that already reached the
    // first choice checkpoint are treated as complete for one-time migration.
    return !!(s.rookie.done & 8) || s.farm.bestWave >= 7;
}
export const FIRST_DAILY_SECONDS = 144;
export function dailyStageUnlocked(s:Sim): boolean {
    // Daily is deliberately a level-4/second-day tea break. Keep the small
    // clock floor as a presentation guard: background hatching may grant XP,
    // but it must not make the sign-in tab jump into the first two minutes.
    return farmAccess(s) >= UNLOCK.village
        && (!firstRunActive(s) || (s.wave >= 5 && openingSeconds(s) >= FIRST_DAILY_SECONDS));
}
export function seasonStageUnlocked(s:Sim): boolean {
    // Keep the sign-in tea break alone on its first minute for a new player.
    return farmAccess(s) >= UNLOCK.season && dailyStageUnlocked(s)
        && (!firstRunActive(s) || openingSeconds(s) >= 660);
}
export function socialStageUnlocked(s:Sim): boolean {
    // A successful steal is the one existing, player-driven social milestone
    // that can open the gate early without adding a new save field. The first
    // session still waits for the ten-minute opening clock before showing it.
    return (!firstRunActive(s) || openingSeconds(s) >= FIRST_SOCIAL_SECONDS)
        && (farmAccess(s) >= UNLOCK.cock || !!s.album.mine.tracks?.length);
}
export function growthUpgradeComplete(s:Sim): boolean {
    return s.towers.some(t=>t.level>1);
}
export function growthStageUnlocked(s:Sim): boolean {
    return farmAccess(s) >= UNLOCK.workshop && growthUpgradeComplete(s) && (!firstRunActive(s) || s.wave >= 11);
}
export function taskStageUnlocked(s:Sim): boolean {
    // Let the first choice breathe for one more checkpoint before the next
    // system appears; this prevents two new concepts landing in one minute.
    return farmAccess(s) >= UNLOCK.talents && firstChoiceComplete(s) && (s.wave >= 13 || s.farm.bestWave >= 13) && (!firstRunActive(s) || s.wave >= 13);
}
export function onboardingStage(s:Sim): OnboardingStage {
    if (farmAccess(s) < UNLOCK.workshop) return 0;
    if (!taskStageUnlocked(s)) return 1;
    if (!dailyStageUnlocked(s)) return 2;
    if (!seasonStageUnlocked(s)) return 3;
    if (!socialStageUnlocked(s)) return 4;
    return 5;
}
export function nextOnboardingUnlock(s:Sim): {stage:OnboardingStage; level:number; text:string} | undefined {
    const a=farmAccess(s);
    if (a < UNLOCK.workshop) return {stage:0,level:UNLOCK.workshop,text:'Lv.2 开放升级'};
    if (!growthUpgradeComplete(s)) return {stage:1,level:UNLOCK.workshop,text:'先升级一座护卫，再开放工坊'};
    if (!growthStageUnlocked(s)) return {stage:1,level:UNLOCK.workshop,text:'守到第 11 波，再开放工坊'};
    if (!taskStageUnlocked(s)) return {stage:1,level:UNLOCK.talents,text:'Lv.3 开放天赋、套装与流派手册'};
    if (!dailyStageUnlocked(s)) return {stage:2,level:UNLOCK.village,text:'Lv.4 开放今日签到'};
    if (!seasonStageUnlocked(s)) return {stage:3,level:UNLOCK.season,text:'Lv.5 开放赛季手册'};
    if (!socialStageUnlocked(s)) return {stage:4,level:UNLOCK.cock,text:'Lv.6 开放村庄与斗鸡'};
    return undefined;
}
// Keep the first ten minutes focused on the core defense loop. The free computer
// steal and the first mutation are both delayed until this clock has elapsed so
// the player sees the social and breeding systems in a deliberate order.
export const FIRST_SOCIAL_WAVE = 9;
export const FIRST_SOCIAL_SECONDS = 600;
export const FIRST_MUTATION_SECONDS = 600;
// Keep the existing village destination visibly actionable until the player actually
// opens it. The marker is cleared by AlbumView.openMap via recordFirst(..., true).
export function firstVillageHint(s:Sim): boolean {
    return !!s.rookie.first && s.rookie.first.at[5] < 0;
}
export function firstSocialLocked(wave:number, hasStealCard:boolean, trial:boolean, seconds=0):boolean {
    return trial && !hasStealCard && (wave < FIRST_SOCIAL_WAVE || seconds < FIRST_SOCIAL_SECONDS);
}
const milestones = [
    {level:UNLOCK.workshop, name:'工坊、庄园布置、孵化升级与蛋餐'},
    {level:UNLOCK.talents, name:'鸡群陪伴、天赋、套装与流派手册'},
    {level:UNLOCK.village, name:'血统繁育、变异图鉴与村庄委托'},
    {level:UNLOCK.season, name:'赛季手册与农场繁荣度'},
    {level:UNLOCK.cock, name:'斗鸡擂台 · 装备改装与周期折算'},
    {level:PROJECTS.nursery.levels[0], name:'庄园建设 · 育雏房'},
    {level:7, name:'赤尾狐'},
    {level:8, name:'护卫队长与高级升级'},
    {level:SPECIALTY, name:'护卫转职'},
    {level:PROJECTS.pasture.levels[0], name:'牧场扩建'},
    {level:RECIPES[0].level, name:'定向培育 · 财神鸡和冰晶鸡'},
    {level:PROJECTS.nursery.levels[1], name:'二级育雏房'},
    {level:15, name:'石墙堡垒'},
    {level:RECIPES[2].level, name:'定向培育 · 雷神鸡和战斗鸡'},
    {level:PROJECTS.pasture.levels[1], name:'二期牧场'},
    {level:20, name:'金羽城堡'},
    {level:MASTERY, name:'护卫职业精通'},
    {level:PROJECTS.nursery.levels[2], name:'三级育雏房'},
    {level:RECIPES[4].level, name:'定向培育 · 凤凰鸡'},
    {level:PROJECTS.pasture.levels[2], name:'三期牧场'},
    {level:RECIPES[5].level, name:'定向培育 · 七彩鸡王、农场传承'},
];
export function farmAccess(s:Sim) {
    // Skipping the guide only silences the coach, never hands out higher-level content.
    return Math.max(s.farm.level, s.rookie.accessFloor ?? 1);
}
export function nextUnlock(s:Sim) {
    return milestones.find(m=>m.level>farmAccess(s));
}
/** 从现在这个等级到目标等级还差多少经验（含当前等级已攒的部分）。 */
export function xpToLevel(s:Sim, level:number):number {
    let need = 0, bank = s.farm.xp;
    for (let l = s.farm.level; l < Math.min(level, MAX_LEVEL); l++) {
        need += xpFor(l) - (l === s.farm.level ? Math.min(bank, xpFor(l)) : 0);
    }
    return Math.max(0, need);
}
export function newUnlocks(s:Sim, oldLevel:number) {
    return milestones.filter(m=>m.level>oldLevel && m.level<=s.farm.level).map(m=>m.name);
}
// Counters follow the wave even after the guide is skipped, so systems keep arriving one by one.
export function lessonStage(s:Sim):number {
    return Math.min(6,Math.max(s.wave,s.farm.bestWave+1));
}

// The first-run clock is deliberately the only time gate for cognitive load.
// Existing saves and players who skipped the guide keep the original level gates.
export const FIRST_DEFENSE_SECONDS = 180;
export const FIRST_SKILL_SECONDS = 300;
export const SIMPLE_TOWERS: readonly TowerType[] = ['trap','popcorn','slingshot'];
function firstRunActive(s:Sim): boolean {
    return !!s.rookie.first && !!s.rookie.guided && !s.rookie.first.end;
}
export function openingSeconds(s:Sim): number {
    return firstRunActive(s) ? s.rookie.first!.seconds : Number.POSITIVE_INFINITY;
}
export function openingGrowthLocked(s:Sim): boolean {
    return firstRunActive(s) && openingSeconds(s) < FIRST_DEFENSE_SECONDS;
}
export function openingSkillsLocked(s:Sim): boolean {
    return firstRunActive(s) && openingSeconds(s) < FIRST_SKILL_SECONDS;
}
export function openingMutationLocked(s:Sim): boolean {
    return firstRunActive(s) && openingSeconds(s) < FIRST_MUTATION_SECONDS;
}
export function openingDefenseOnly(s:Sim): boolean {
    return firstRunActive(s) && s.wave <= 1;
}
export function rookieTowerLock(s:Sim, type:TowerType): string {
    if (!openingGrowthLocked(s) || SIMPLE_TOWERS.includes(type)) return '';
    return '先熟悉堆塔 · 3分钟后开放进阶护卫';
}
export function waitingForFirstMove(s:Sim) {
    return lessonStage(s)===1 && s.arranging && s.waveTimer>1.2 && !(s.rookie.done&1)
        && s.towers.length===CONFIG.STARTER_TOWERS.length && s.gold===CONFIG.INIT_GOLD;
}
// Optional, affordable defenses for the first mixed waves. Only recommend clear ground.
const spots=[
    {type:'popcorn',x:157,y:90,why:'守住右路'},
    {type:'slingshot',x:-185,y:132,why:'拦截飞鹰'},
    {type:'tesla',x:-284,y:-35,why:'左路防空地'},
    {type:'tesla',x:73,y:-66,why:'右路防空地'},
] as const;
function reaches(s:Sim,t:Tower,p:{x:number;y:number}) {
    return Math.hypot(t.x-p.x,t.y-p.y)<=s.rangeFor(t);
}
export function airCover(s:Sim) {
    return s.towers.filter(t=>t.canTargetAir && reaches(s,t,CONFIG.COOP_POS)).length;
}
// Check the approach before the final bend. A trap buys time but cannot hold a lane alone.
function laneFire(s:Sim,side:number,except?:Tower) {
    return s.towers.some(t=>t!==except && t.canTargetGround && t.type!=='trap' && reaches(s,t,s.region.routes[side][3]));
}
function clearSpot(s:Sim,x:number,y:number,move?:Tower) {
    return !s.placementError(x,y,move) && !s.towers.some(t=>t!==move && Math.hypot(t.x-x,t.y-y)<68);
}
export function openingMove(s:Sim) {
    if (!s.arranging || !s.rookie.guided || s.rookie.muted || s.wave>4 || s.wave!==lessonStage(s)) return;
    for (const side of [1,0]) {
        if (laneFire(s,side)) continue;
        const x=side?157:-260, lane=side?'右路':'左路';
        const guard=s.towers.slice().reverse().find(t=>t.type==='popcorn' && laneFire(s,1-side,t));
        if (!guard) continue;
        for (const y of side?[90,20,-50]:[35,-35,105]) {
            if (clearSpot(s,x,y,guard)) return {guard,x,y,why:`补${lane}火力`,reason:`${lane}缺火力`};
        }
    }
    if (s.wave<2 || airCover(s)>=2) return;
    const guard=s.towers.find(t=>t.type==='slingshot' && !reaches(s,t,CONFIG.COOP_POS));
    if (guard) for (const x of [-185,-15,-270,70]) {
        if (clearSpot(s,x,132,guard)) return {guard,x,y:132,why:'覆盖鸡舍',reason:'巡空鸮离鸡舍太远'};
    }
}
export function openingSpot(s:Sim) {
    if (!s.arranging || !s.rookie.guided || s.rookie.muted || s.wave>4 || s.wave!==lessonStage(s) || openingMove(s)) return;
    const n=s.towers.length;
    const right=spots[0];
    if (s.wave>1 && s.wave<=3 && !laneFire(s,1)
        && s.gold>=s.guardCost(right.type)) {
        for (const y of [right.y,20,-50]) {
            if (clearSpot(s,right.x,y)) return {...right,y};
        }
    }
    if (s.wave===1 && n>CONFIG.STARTER_TOWERS.length) return;
    if (s.wave===2 && airCover(s)>=2) return;
    if (s.wave>=3 && s.towers.filter(t=>t.type==='tesla').length>=2) return;
    const from=s.wave<3?s.wave-1:2, end=s.wave<3?from+1:spots.length;
    for (let i=from;i<end;i++) {
        const spot=spots[i];
        // Never point the coach at a card that the shelf is currently hiding.
        // Farm-level unlocks and the first three-minute advanced-guard lock use
        // the same fallback as Panels, so the instruction and visible cards stay
        // in sync during the opening.
        const def=CONFIG.TOWERS[spot.type];
        const locked=s.farm.level<(def.unlock||1) || !!rookieTowerLock(s,spot.type);
        const type=locked?'slingshot':spot.type;
        if (s.gold<s.guardCost(type)) return;
        if (s.wave>=3 && s.towers.some(t=>t.type===type && (t.x<-100)===(spot.x<-100))) continue;
        if (clearSpot(s,spot.x,spot.y)) return {...spot,type};
    }
}
export function catchUp(s:Sim) {
    const r=s.rookie;
    if (s.farm.hatched || s.eggs.some(e=>e.incubating) || s.chickens.some(c=>c.type==='chick' && c.raising)) r.done|=1;
    if (s.towers.some(t=>t.gear?.some(Boolean))) r.done|=2;
    if (s.rallySeconds>=0) r.done|=4;
    if (Object.values(s.perks).some(Boolean) || s.farm.bestWave>3) r.done|=8;
    if (s.farm.bestWave>=5) r.done|=16;
    if (s.album.days) r.done|=32;
    if (s.towers.some(t=>(t.fed||0)>0)) r.done|=64;
}
export function prize(i:number) {
    const gear=GEAR[LESSONS[i].item-1];
    return GRADES[gear.grade]+'·'+gear.name;
}
export function takePrize(s:Sim,i:number) {
    const r=s.rookie;
    if (!Number.isInteger(i) || !LESSONS[i] || !(r.done & (1<<i)) || r.claimed & (1<<i)) return false;
    r.claimed|=1<<i;
    s.bag[LESSONS[i].item]++;
    return true;
}
export function lessonHint(s:Sim, i:number) {
    if (i===0 && !s.chickens.some(c=>c.type==='chick' && !c.raising)) {
        if (!s.freeBeds) return '鸡窝满了，到「科技」扩建或卖鸡腾空位';
        if (!s.eggs.length) return '等大鸡产蛋，再点击「孵化鸡蛋」';
        return '在「养鸡」点击孵化鸡蛋';
    }
    if (i===6 && !s.commonEggs.length) return s.nestFull ? '先卖鸡或扩建，再留普通蛋喂护卫' : s.autoHatch ? '关闭自动入孵，留普通蛋喂护卫' : '留一枚普通蛋，点场上护卫喂蛋';
    if (i===1 && s.bag.some(Boolean)) return '点此进工坊，选中装备后点「穿戴到当前护卫」';
    if (i===5) {
        const left=Math.max(0,Math.ceil(600-s.album.seconds));
        return `距首批技能卡 ${Math.floor(left/60)} 分 ${left%60} 秒 · 暂停和离线不计时`;
    }
    return LESSONS[i].hint;
}
export function nextLesson(s:Sim) {
    const r=s.rookie;
    const ready=LESSONS.findIndex((_,i)=>(r.done & ~r.claimed & (1<<i))!==0);
    if (ready>=0) return ready;
    if (!(r.done&4) && s.canRally && s.threatened) return 2;
    if (s.wave===5 && !(r.done&16)) return 4;
    const next=LESSON_ORDER.find(i=>!(r.done & (1<<i)) && (i!==6 || s.commonEggs.length));
    return next ?? (r.done&64 ? -1 : 6);
}
