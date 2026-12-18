// node tools/test-pass.cjs <Creator TypeScript path>
const {assert, Sim, FarmSave, reload, storage, enemy, load}=require('./test-workshop.cjs');
const {advancePass,collectPass,period,themeOf,rankOf,refreshPass,hatchEdition,validPass,THEMES}=load('./HarvestPass');
const {plumage}=load('./Orchard');
const clock=Date.now, day=86400000, start=Date.UTC(2026,11,15,16);
let now=start;
Date.now=()=>now;
try {
    const legacy=new Sim().snapshot();delete legacy.pass;legacy.farm.level=5;
    storage.set('chicken_coop_v1_pre',JSON.stringify({version:1,run:legacy}));
    const s=new Sim();assert.ok(new FarmSave(s,'pre').load());
    assert.equal(period(s.pass.day),0);assert.equal(s.pass.points,0);
    for(let i=0;i<12;i++)s.applyDamage(enemy(s),1e6);
    assert.equal(s.pass.points,10);assert.equal(s.pass.weekly[0],0);
    s.enemies=[];s.waveState='fighting';s.updateWave(.1);
    assert.equal(s.pass.points,20);s.init();assert.equal(s.pass.points,20);
    s.hatchAllEggs();s.updateEggs(200);assert.equal(s.pass.points,35);
    assert.equal(collectPass(s,0).length,1);assert.equal(collectPass(s,0).length,0);
    assert.equal(reload(s).journal.stamps,2);
    const adult=new Sim();for(let i=0;i<4;i++)adult.applyDamage(enemy(adult,'eagle_boss'),1e6);
    assert.equal(adult.pass.points,50);
    const p=new Sim(),days=[];p.farm.level=5;
    for(let i=0;i<28;i++) {
        now=start+i*day;refreshPass(p);
        if(i%7===0)assert.deepEqual(p.pass.weekly,[0,0,0]);
        for(let k=0;k<20;k++)for(let n=0;n<3;n++)advancePass(p,n,k<4);
        assert.equal(p.pass.points,35*(i+1)+150*(1+Math.floor(i/7)));
        assert.ok(validPass(p.pass));for(let r=1;r<=rankOf(p.pass.points);r++)if(!days[r])days[r]=i+1;
        if(i===0) {
            assert.equal(collectPass(p,0).length,2);
            assert.equal(p.journal.stamps,2);assert.equal(p.pass.birds,1);
        }
        if(i===7){const q=p.pass.points;now-=day;advancePass(p,0,true);assert.equal(p.pass.points,q);now+=day;}
    }
    assert.equal(p.pass.points,1580);assert.equal(p.pass.champions,0);
    const writer=new FarmSave(p,'transition');writer.flush();
    now=start+28*day-1;assert.equal(refreshPass(p),false);now++;
    const q=new Sim();assert.ok(new FarmSave(q,'transition').load());
    assert.equal(q.pass.previous,1580);assert.equal(q.pass.points,0);assert.equal(themeOf(q.pass.day),1);
    assert.equal(q.pass.birds,1);assert.equal(q.pass.houses,1);assert.equal(q.journal.stamps,2);
    assert.equal(q.pass.champions,1);assert.equal(q.bag[47],1);assert.equal(q.bag[48],1);
    assert.deepEqual(collectPass(q,0),[]);assert.equal(reload(q).bag[48],1);
    const again=new Sim();assert.ok(new FarmSave(again,'transition').load());assert.equal(again.bag[47],1);
    q.pass.skin=1;q.init();assert.equal(q.pass.skin,1);assert.equal(q.pass.best,1580);
    assert.ok(!hatchEdition(q,1));q.hatchAllEggs();assert.ok(!hatchEdition(q,0));q.init();
    q.eggs[0].breed='gold';q.eggs[1].parentTalent='phoenix';
    assert.ok(hatchEdition(q,0));assert.equal(q.eggs[2].edition,0);assert.ok(!hatchEdition(q,0));
    const h=reload(q);h.journey.kingMisses=119;h.updateEggs(200);
    const bird=h.chickens.at(-1);assert.equal(bird.mutation,'king');assert.equal(bird.edition,0);assert.ok(bird.locked);
    assert.equal(plumage(bird,true),'rare_chick_festival_0_low');assert.ok(!hatchEdition(h,0));
    h.startRaisingAllChicks();h.updateChickens(200);assert.equal(bird.type,'adult');
    assert.equal(h.eggRate({...bird,talent:undefined},1),1.25);bird.breeder=true;h.init();
    assert.equal(reload(h).chickens[0].edition,0);
    h.pass.birds=7;assert.ok(hatchEdition(h,1));assert.ok(hatchEdition(h,2));
    h.updateEggs(200);h.startRaisingAllChicks();h.updateChickens(200);
    const speed=h.chickRate;const flower=h.chickens.find(c=>c.edition===1);delete flower.edition;
    assert.ok(Math.abs(speed/h.chickRate-1.1)<1e-6);
    const control=reload(h);delete control.chickens.find(c=>c.edition===2).edition;
    // Both simulations share one device. Give each the same prior-cycle inventory so
    // a random feather from the first wave cannot pay only the first simulation +4G.
    const kit=load('./CockKit'),prior=kit.emptyKit(start);prior.mats[0]=1;
    for(const x of [h,control]){
        kit.saveKit(prior);x.waveState='fighting';x.updateWave(.1);
    }
    assert.equal(h.gold-control.gold,3);
    const replay=new Sim();replay.farm.level=5;replay.pass.birds=replay.pass.houses=1;
    now=start+84*day;refreshPass(replay);replay.pass.points=replay.pass.best=660;
    assert.ok(collectPass(replay,3).some(t=>t.includes('金羽卡')));
    assert.equal(replay.album.bag.golden,1);assert.equal(replay.bag[47],2);
    assert.deepEqual(collectPass(replay,3),[]);assert.equal(reload(replay).album.bag.golden,1);
    const bad=h.snapshot();bad.pass.skin=3;storage.set('chicken_coop_v1_bad',JSON.stringify({version:1,run:bad}));
    assert.ok(!new FarmSave(new Sim(),'bad').load());
    console.log('Harvest pass: 28 days, 1580 points, max-play tier days '+days.slice(1).join('/')+', rollover, legacy save, three traits, reserved slots, breeder and king pity passed');
} finally {Date.now=clock;}
