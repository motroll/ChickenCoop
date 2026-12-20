// node tools/test-sneak.cjs <Creator TypeScript path> [isolated empty test village URL]
const {assert,Sim,FarmSave,load}=require('./test-workshop.cjs');
const {VillageClient}=load('./VillageClient');
const {Sneak,replay,exampleTrail,counterPlan}=load('./Sneak');
function player(key,reload=false){
    const s=new Sim(),save=new FarmSave(s,key);
    if(reload)assert.ok(save.load());else s.album.bag.steal=3;
    return {s,c:new VillageClient(s,save)};
}
function route(y,out,back,span=300){
    const r=new Sneak(y.id,y.revision,y.trap,y.watch,!!y.aid);
    for(const [x,h] of [[-span,out],[span,out],[455,0],[span,back],[-span,back],[-478,0]]){
        while(!r.end&&Math.hypot(r.x-x,r.y-h)>6)r.toward(x,h);
    }
    assert.equal(replay(y.id,y.revision,y.trap,r.trail,y.watch,!!y.aid),r.end);
    return r;
}
function winning(y){
    const lanes=[175,205,-175,-205,100,-100,0];
    for(const span of [300,350,370])for(const out of lanes)for(const back of lanes){
        const r=route(y,out,back,span);if(r.end==='escape')return r.trail;
    }
    assert.fail(`No viable path: ${JSON.stringify(y)}`);
}
for(let watch=0;watch<6;watch++)for(let revision=0;revision<96;revision++)for(const trap of [false,true])for(const aid of [false,true]){
    const y={id:'bot0',revision,trap,watch,aid};winning(y);
    if(trap&&!watch)assert.equal(route(y,0,0).end,'alarm');
}
let stopped=0;
for(const assisted of [false,true])for(const trap of [true,false])for(let watch=0;watch<6;watch++)for(let revision=0;revision<96;revision++){
    const path=exampleTrail('home',revision,trap,watch,assisted);
    assert.equal(replay('home',revision,trap,path,watch,assisted),'escape');
    const plan=counterPlan('home',revision,trap,path,watch,assisted);
    if(plan!==undefined){
        assert.notEqual(plan,watch);const run=new Sneak('home',revision,trap,plan,assisted);
        for(const c of path)run.step(c.charCodeAt(0)-97);
        assert.equal(run.end,'alarm');stopped++;
    }
}
assert.ok(stopped>0);
async function practice(){
    const local=player('help'),home=local.c.mine,friend=local.c.neighbors[0];
    const before=JSON.stringify(local.s.album);
    const failed=new VillageClient(local.s,{flush:()=>false});
    assert.match(await failed.play('aid',friend),/撤回/);assert.equal(JSON.stringify(local.s.album),before);
    await local.c.play('like',friend);await local.c.play('aid',friend);
    await local.c.play('like',local.c.neighbors[2]);await local.c.play('like',local.c.neighbors[1]);
    assert.equal(local.c.festivalProgress().mine,5);assert.ok(local.c.festivalProgress().total>=5);
    assert.match(local.c.claimFestival(),/已领取/);
    assert.equal(local.c.mine.rice,42);
    assert.match(local.c.claimFestival(),/已领取/);
    assert.equal(local.c.mine.rice,42);
    const saved=player('help',true);
    assert.equal(saved.c.mine.rice,42);assert.ok(saved.c.mine.aid);assert.equal(saved.s.album.used,0);
    assert.equal(saved.c.neighbors[0].aid.from,home.id);
    assert.match(saved.c.why('steal',saved.c.neighbors[0]),/守夜/);
    assert.match(saved.c.why('like',saved.c.neighbors[0]),/已经点过/);
    await saved.c.play('like',saved.c.neighbors[2]);assert.equal(saved.c.mine.rice,42);
    const trial=player('trial-only');trial.s.album.bag.steal=0;
    const bot=trial.c.neighbors[0];assert.equal(trial.c.beginSneak(bot),'');
    assert.match(await trial.c.finishSneak(winning(bot)),/得手/);
    const resumed=player('trial-only',true);assert.equal(resumed.s.album.trial,0);
    assert.equal(resumed.s.album.bag.steal,0);assert.match(resumed.c.why('steal',resumed.c.neighbors[1]),/缺少偷鸡卡/);
    const {s,c}=player('practice');
    const {plots}=load('./VillageAtlas'),{watchPlan}=load('./Manor');
    for(const p of plots(s,c))assert.equal(p.yard.watch,watchPlan(p.preview.decor));
    const y=c.neighbors[0];assert.equal(c.beginSneak(y),'');assert.ok(c.beginSneak(y));
    assert.equal(await c.connect(),'潜入中');
    const restored=player('practice',true);
    assert.equal(restored.c.mine.rice,22);assert.equal(restored.s.album.bag.steal,2);
    assert.equal(player('practice',true).c.mine.rice,22);
    const guarded=restored.c.neighbors[1];assert.equal(restored.c.beginSneak(guarded),'');
    assert.match(await restored.c.finishSneak('q'.repeat(300)),/潜入超时/);
    assert.equal(restored.c.mine.rice,6);assert.equal(restored.s.album.bag.steal,1);
    assert.ok(!restored.c.neighbors[1].trap);assert.ok(restored.c.beginSneak(restored.c.neighbors[2]));
    assert.equal(s.album.bag.steal,3);
    console.log('Sneak: routes in 2304 patrol setups, reload forfeiture, timeout, trap, rice gate passed.');
}
async function live(url){
    let loseReply=false;
    global.wx={request:async req=>{
        try{
            const res=await fetch(url,{method:'POST',body:JSON.stringify(req.data)});
            const data=await res.json();
            if(loseReply){loseReply=false;req.fail();return;}
            req.success({statusCode:res.status,data});
        }catch{req.fail();}
    }};
    const a=player('visitor'),b=player('owner'),d=player('defender');
    await a.c.connect();await b.c.connect();await d.c.connect();await a.c.connect();
    const target=(c,owner)=>c.atlas.find(y=>y.id===owner.c.mine.id);
    b.s.manor.owned=[9,11];b.s.manor.decor[20]=9;b.s.manor.decor[11]=11;
    await b.c.connect();await a.c.connect();const before=target(a.c,b);assert.equal(before.watch,5);
    assert.equal(a.c.beginSneak(before),'');b.s.manor.decor[11]=0;b.s.manor.decor[2]=11;
    await b.c.connect();assert.match(await a.c.finishSneak(winning(before)),/重新确认/);
    assert.equal(a.s.album.bag.steal,3);assert.equal(target(a.c,b).watch,3);
    const first=target(a.c,b);assert.equal(a.c.beginSneak(first),'');
    b.s.album.bag.trap=1;await b.c.play('trap');
    assert.match(await a.c.finishSneak(winning(first)),/重新确认/);assert.equal(a.s.album.bag.steal,3);
    const y=target(a.c,b);assert.ok(y.trap);
    assert.equal(a.c.beginSneak(y),'');assert.match(await a.c.finishSneak('aa'),/路线无效/);
    assert.equal(a.s.album.bag.steal,3);assert.ok(target(a.c,b).trap);
    assert.equal(a.c.beginSneak(y),'');loseReply=true;
    assert.match(await a.c.finishSneak(winning(y)),/待确认/);
    const retry=player('visitor',true);assert.match(await retry.c.connect(),/得手/);
    await retry.c.connect();await b.c.connect();assert.equal(retry.s.album.bag.steal,2);
    assert.equal(retry.c.mine.hens,4);assert.equal(b.c.mine.hens,2);
    assert.deepEqual(b.c.mine.tracks,[retry.c.mine.id]);assert.match(b.c.mine.logs[0],/偷走/);
    const [incident]=b.c.mine.incidents;
    assert.equal(incident.thief,retry.c.mine.id);assert.equal(incident.watch,3);assert.equal(incident.trap,true);
    assert.equal(incident.trail,winning(y));assert.equal(replay(b.c.mine.id,incident.revision,incident.trap,incident.trail,incident.watch),'escape');
    assert.ok(!target(retry.c,b).incidents);assert.ok(b.c.fresh(incident.thief)>0);
    d.s.album.bag.trap=1;await d.c.play('trap');await retry.c.connect();
    const victim=target(retry.c,d);assert.equal(retry.c.beginSneak(victim),'');
    assert.match(await retry.c.finishSneak(route(victim,0,0).trail),/触发警报/);
    await d.c.connect();assert.match(d.c.mine.logs[0],/触发警报/);assert.equal(d.c.mine.rice,46);
    assert.equal(retry.c.mine.rice,14);assert.equal(retry.s.album.bag.steal,1);
    assert.ok(retry.c.beginSneak(target(retry.c,b)));
    await b.c.connect();const thief=b.c.pursuit[0];loseReply=true;
    assert.match(await b.c.play('revenge',thief,true),/待确认/);
    const owner=player('owner',true);assert.equal(owner.s.album.pending.hot,true);
    assert.match(await owner.c.connect(),/反击/);assert.equal(owner.c.pursuit.length,0);
    assert.equal(owner.s.album.bag.steal,3);assert.deepEqual(owner.c.mine.incidents,[incident]);
    assert.match(await owner.c.play('revenge',thief),/脚印已失效/);
    const host=player('host'),helper=player('helper'),intruder=player('intruder'),runner=player('runner');
    for(const who of [host,helper,intruder,runner])await who.c.connect();
    const unguarded=target(intruder.c,host);assert.equal(intruder.c.beginSneak(unguarded),'');
    await helper.c.play('like',target(helper.c,host));assert.equal(target(helper.c,host).revision,unguarded.revision);
    loseReply=true;assert.match(await helper.c.play('aid',target(helper.c,host)),/待确认/);
    const resend=player('helper',true);assert.equal(resend.s.album.pending.action,'aid');
    assert.match(await resend.c.connect(),/支援/);assert.equal(resend.c.mine.harvest,3);
    assert.equal(resend.s.album.used,0);assert.match(resend.c.why('steal',target(resend.c,host)),/守夜/);
    assert.match(await intruder.c.finishSneak(winning(unguarded)),/重新确认/);assert.equal(intruder.s.album.bag.steal,3);
    const guarded=target(intruder.c,host);assert.equal(guarded.aid.from,resend.c.mine.id);assert.equal(guarded.likes,1);
    assert.equal(intruder.c.beginSneak(guarded),'');
    const failed=route(guarded,0,0);assert.equal(failed.end,'alarm');
    assert.match(await intruder.c.finishSneak(failed.trail),/触发警报/);
    await resend.c.connect();assert.match(resend.c.mine.logs[0],/驻防捷报/);
    await runner.c.connect();const current=target(runner.c,host);assert.equal(current.stops,1);
    assert.equal(runner.c.beginSneak(current),'');assert.match(await runner.c.finishSneak(winning(current)),/得手/);
    await host.c.connect();const event=host.c.mine.incidents[0];assert.deepEqual(event.aid,guarded.aid);
    assert.equal(replay(host.c.mine.id,event.revision,event.trap,event.trail,event.watch,!!event.aid),'escape');
    for(const who of [owner,d]){await who.c.connect();await who.c.play('like',target(who.c,host));}
    await runner.c.connect();loseReply=true;assert.match(await runner.c.play('like',target(runner.c,host)),/待确认/);
    const rejoin=player('runner',true);await rejoin.c.connect();await rejoin.c.connect();
    assert.equal(rejoin.c.mine.rice,42);assert.equal(rejoin.c.mine.heists,1);assert.equal(target(rejoin.c,host).likes,4);
    await resend.c.connect();assert.equal(resend.c.mine.rice,42);assert.equal(target(resend.c,host).revision,event.revision+1);
    console.log('Live village: assistance, snapshots, receipts, stale route and festival payout passed.');
    console.log('Live sneak: stale yard, incomplete trail, lost reply, single spend, footprints and alarm logs passed.');
}
practice().then(()=>process.argv[3]&&live(process.argv[3])).catch(e=>{console.error(e);process.exitCode=1;});
