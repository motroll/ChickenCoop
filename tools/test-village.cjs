// node tools/test-village.cjs <Creator TypeScript path> [isolated test server URL]
const {assert,Sim,FarmSave,reload,load}=require('./test-workshop.cjs');
const {VillageClient}=load('./VillageClient');
const {yard,resolveMove,neighbor,newDay,FESTIVAL_GOAL,villageWeek}=load('./Village');
const {OPEN_DAY}=load('./HarvestPass');
const {coopTier}=load('./Growth');
const me=yard('a','甲',10), other=yard('b','乙',10);
const act=(x,y,action,roll)=>resolveMove(x,y,{action,target:y.id,revision:y.revision,seq:1},()=>roll);
const festival=yard('festival','丰收',OPEN_DAY);festival.harvest=4;newDay(festival,OPEN_DAY+6);assert.equal(festival.harvest,4,'赛季第 1–7 天不应提前清空丰收进度');assert.equal(FESTIVAL_GOAL,5);assert.notEqual(villageWeek(OPEN_DAY),villageWeek(OPEN_DAY+7),'第 8 天才进入下一村庄周');
const {album,tickAlbum,albumLandingPage}=load('./Album');const practice=album(Date.now());assert.equal(albumLandingPage(practice),0);tickAlbum(practice,480,Date.now(),()=>0);assert.equal(practice.visits,1,'每天 10 分钟应遇到一次练习场来访');assert.deepEqual(practice.mine.tracks,['bot0']);assert.equal(albumLandingPage(practice),2,'被偷后入口应直达足迹反击');
practice.mine.tracks=[];assert.ok(practice.mine.incidents?.length);assert.equal(albumLandingPage(practice),2,'有现场记录时仍应直达足迹页');
assert.equal(act(me,other,'revenge',0).ok,false);
act(other,me,'steal',0);other.trap=true;
assert.deepEqual(me.tracks,['b']);
assert.equal(act(me,other,'revenge',.35).ok,true);
assert.equal(me.rice,14);assert.equal(other.rice,46);assert.equal(other.trap,false);
assert.equal(act(me,other,'revenge',0).ok,false);
newDay(me,11);newDay(other,11);act(other,me,'steal',0);
other.hens=1;assert.equal(act(me,other,'revenge',0).ok,false);
other.hens=2;assert.equal(act(me,other,'revenge',.74).ok,true);
assert.deepEqual(other.tracks,[]);assert.equal(other.hens,1);
assert.deepEqual([1,3,6,10,15,20].map(coopTier),[0,1,2,3,4,5]);
{
    const now=Date.UTC(2026,11,18,10,0,0),{album,tickAlbum}=load('./Album'),{freshSeconds}=load('./Village');
    const a=album(now),home=a.mine,bot=a.bots[0];tickAlbum(a,720,now,()=>0);
    const start=now/1000;assert.equal(freshSeconds(home,bot.id,start+1799),1);
    const move={action:'revenge',hot:true,target:bot.id,revision:bot.revision,seq:1};
    assert.ok(!resolveMove(home,bot,move,()=>0,start+1800).ok);assert.deepEqual(home.tracks,[bot.id]);
    assert.equal(home.rice,30);assert.ok(resolveMove(home,bot,move,()=>.89,start+1799).ok);
    assert.equal(home.hens,3);assert.equal(home.incidents.length,1);assert.equal(freshSeconds(home,bot.id,start+1799),0);
    newDay(home,home.day+1);assert.ok(!home.incidents);
    const f=new Sim();f.album=album(now);tickAlbum(f.album,720,now,()=>0);
    const c=new VillageClient(reload(f),new FarmSave(f,'midnight'));
    const original=Date.now;
    try {
        Date.now=()=>Date.UTC(2026,11,18,16);assert.ok(c.expireTracks());
        assert.equal(c.mine.hens,2);assert.equal(c.mine.rice,30);assert.equal(c.pursuit.length,0);
        assert.ok(!c.mine.incidents);assert.ok(!c.expireTracks());
    } finally {Date.now=original;}
}
const s=new Sim();s.album.mine.tracks=['bot1'];
const copy=reload(s);const client=new VillageClient(copy,new FarmSave(copy,'test'));
assert.equal(client.pursuit[0].id,'bot1');
for(const action of ['revenge','raid']) {
    s.album.pending={action,target:'1',revision:20200,seq:1};
    assert.deepEqual(reload(s).album.pending,s.album.pending);
}
// Old saves have no watermark. Trusted deltas survive reload, a full nest and repeated sync.
{
    const {validLedger,deliver}=load('./FarmLedger');
    const legacy=new Sim();delete legacy.album.credit;legacy.gold=321;legacy.bag[5]=2;
    const f=reload(legacy);f.album.token='a'.repeat(64);
    while(f.freeBeds>0)f.addChicken('adult');
    const l={version:1,day:21000,season:1,points:30,daily:6,prizes:0,gold:15,paid:45,produced:90,
        forge:1,hatch:1,pity:0,gear:Array(54).fill(0),birds:[0,0,0,0,0,1]};
    l.gear[4]=1;
    assert.ok(validLedger(l,1));assert.ok(!validLedger({...l,gold:9999},1));assert.ok(!validLedger(l,5));
    assert.match(deliver(f,l),/待接回/);assert.equal(f.gold,366);assert.equal(f.bag[5],3);
    const recovered=reload(f);recovered.chickens.pop();deliver(recovered,l);
    const again=reload(recovered);deliver(again,l);
    assert.equal(again.gold,366);assert.equal(again.bag[5],3);
    assert.equal(again.chickens.filter(c=>c.mutation==='king' && c.locked).length,1);
    assert.equal(again.album.credit.birds[5],1);
}
async function online(url) {
    let lose=false;const sent=[];
    global.wx={request:async req=>{
        try {
            sent.push(req.data);
            const response=await fetch(url,{method:'POST',body:JSON.stringify(req.data)});
            const data=await response.json();
            if(lose){lose=false;req.fail();return;}
            req.success({statusCode:response.status,data});
        } catch {req.fail();}
    }};
    const farm=new Sim(), v=new VillageClient(farm,new FarmSave(farm,'online'));
    farm.farm.incubatorLevel=4;
    farm.pass.points=farm.pass.best=185;farm.pass.houses=1;farm.pass.skin=1;
    farm.chickens[0].mutation='king';farm.chickens[1].breed='diamond';
    await v.connect();assert.ok(v.online?.weekly);
    farm.farm.incubatorLevel=1;
    await v.connect();assert.equal(farm.incubatorLevel,4);
    assert.equal(v.online.ranking[0].value,20);
    assert.equal(v.online.account.gold,120);assert.equal(farm.pass.points,185);
    assert.equal(farm.chickens[0].mutation,'king');
    assert.equal(v.online.ranking[0].preview.skin,1);
    assert.equal(v.online.ranking[0].preview.points||0,0);
    assert.equal(v.online.ranking[0].score,0);
    assert.ok(!('points' in sent.at(-1).postcard));
    assert.equal(v.online.ranking[0].power,100);
    const second=new Sim(),u=new VillageClient(second,new FarmSave(second,'second'));
    await u.connect();assert.equal(u.online.ranking.length,2);
    const w=v.online.weekly, damage=w.hits[w.weak];
    lose=true;await v.raid(w.weak);
    assert.equal(farm.album.pending.action,'raid');
    assert.deepEqual(Object.keys(sent.at(-1)).sort(),['move','page','token']);
    const next=new Sim(),save=new FarmSave(next,'online');assert.ok(save.load());
    const retry=new VillageClient(next,save);await retry.connect();
    assert.equal(next.album.pending,null);assert.equal(next.album.used,0);
    assert.equal(retry.online.weekly.damage,damage);assert.equal(retry.online.weekly.left,2);
    assert.equal(retry.mine.rice,30+Math.floor(damage/20));
    await u.connect();assert.equal(u.online.weekly.total,damage);
    await u.raid(0);assert.equal(u.online.ranking.length,2);await retry.connect();
    assert.equal(retry.online.weekly.total,damage+u.online.weekly.damage);
    assert.equal(retry.online.weekly.leaders.length,2);
    // A lost milestone reply must grant the local reward exactly once, even after a reload.
    const high=new Sim();high.farm.level=30;high.farm.bestWave=35;high.farm.legacyXP=1950;
    high.farm.generation=2;high.farm.path=3;high.farm.bestLove=70;high.farm.service[1]=15;
    const elite=new VillageClient(high,new FarmSave(high,'high'));
    high.towers=['fox','laser','laser','frost','frost'].map((type,i)=>({...high.towers[0],id:high.nextId++,x:50*i,type,level:5}));
    await elite.connect();assert.ok(elite.online.weekly.boosts);
    assert.deepEqual(elite.online.weekly.hits,w.hits); // Same village squads regardless of local gear.
    await elite.raid(elite.online.weekly.weak);
    assert.equal(elite.online.weekly.damage,damage);
    const twoHits=damage+elite.online.weekly.hits[elite.online.weekly.weak];
    lose=true;await elite.raid(elite.online.weekly.weak);assert.equal(high.watch.ore,0);
    const restored=new Sim(),persist=new FarmSave(restored,'high');assert.ok(persist.load());
    const third=new VillageClient(restored,persist);await third.connect();
    assert.equal(third.online.weekly.damage,twoHits);assert.equal(restored.watch.ore,1);
    restored.farm.path=restored.farm.generation=restored.farm.legacyXP=0;restored.farm.bestLove=0;restored.farm.service.fill(0);
    await third.connect();assert.equal(restored.watch.ore,1);assert.equal(restored.farm.path,3);
    assert.equal(restored.farm.bestLove,70);assert.equal(restored.farm.service[1],15);
    const rank=third.online.ranking.find(p=>p.id===third.mine.id);
    assert.equal(rank.prosperity,68);assert.equal(rank.prosperity,load('./FarmLife').prosperity(restored.farm));
    assert.equal(restored.farm.reputation,150);assert.equal(restored.album.pending,null);
    const seed=new Sim(),bank=new VillageClient(seed,new FarmSave(seed,'bank'));
    seed.gold=456;seed.bag[5]=4;await bank.connect();
    lose=true;await bank.farm('farmForge');assert.equal(seed.album.pending.action,'farmForge');
    assert.equal(seed.gold,456);assert.equal(seed.bag.reduce((a,b)=>a+b),4);
    const back=new Sim(),store=new FarmSave(back,'bank');assert.ok(store.load());
    const wallet=new VillageClient(back,store);await wallet.connect();
    assert.equal(wallet.online.account.gold,60);assert.equal(wallet.online.account.forge,1);
    assert.equal(back.album.pending,null);assert.equal(back.bag.reduce((a,b)=>a+b),5);
    await wallet.connect();assert.equal(back.bag.reduce((a,b)=>a+b),5);
    await wallet.farm('farmGold');assert.equal(back.gold,501);await wallet.connect();assert.equal(back.gold,501);
    assert.equal(wallet.online.account.gold,15);
    await wallet.farm('farmForge');assert.equal(wallet.online.account.forge,1);
    const before=second.chickens.length;await u.connect();await u.farm('farmHatch');
    assert.equal(second.chickens.length,before+1);assert.ok(second.chickens.at(-1).mutation);
    assert.equal(u.online.ranking.find(r=>r.id===u.mine.id).value,80);
    console.log('Live Go: verified farm grants, lost forge receipt, withdrawal and hatch passed');
    console.log('Live Go: weekly milestone replay, local inventory and permanent path sync passed');
    console.log('Live Go: two farms, four boards and skins, shared HP, lost response, reload and idempotent retry passed');
}
console.log('Village: tracks, trap failure, protected hen, saved requests and six coops passed');
// 新手体验卡：默认到账 1 张，只放行电脑庄园，用掉不补。
{
    const {trialLeft,useTrial}=load('./Album');
    const fresh=new Sim(),save=new FarmSave(fresh,'test'),c=new VillageClient(fresh,save);
    const bot=c.neighbors[0];
    assert.equal(trialLeft(fresh.album),1);
    assert.equal(fresh.album.bag.steal,0);
    assert.equal(c.why('steal',bot),'');
    assert.equal(c.why('steal',{...bot,id:'live-1'}),'');
    useTrial(fresh.album);
    assert.equal(trialLeft(fresh.album),0);
    assert.match(c.why('steal',bot),/缺少偷鸡卡/);
    const kept=new Sim();kept.album.trial=undefined;
    assert.equal(trialLeft(kept.album),1);
    console.log('Village: free trial steal card gates computer yards only');
}
if(process.argv[3])online(process.argv[3]).catch(e=>{console.error(e);process.exitCode=1});
