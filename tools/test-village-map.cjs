// node tools/test-village-map.cjs <Creator TypeScript path> [isolated empty test server URL]
const {assert, Sim, FarmSave, load}=require('./test-workshop.cjs');
const {VillageClient}=load('./VillageClient');
const {address,plots,opportunity,nextPlot}=load('./VillageAtlas');
const {arrange}=load('./Manor');
const make=k=>{const sim=new Sim();return {sim,c:new VillageClient(sim,new FarmSave(sim,k))};};
const {sim,c}=make('home');const rows=plots(sim,c);
assert.equal(new Set(Array.from({length:200},(_,i)=>JSON.stringify(address(i)))).size,200);
assert.equal(rows.length,4);assert.ok(!opportunity(c,rows[0]));
sim.album.bots[0].hens=1;sim.album.mine.rice=8;
assert.equal(nextPlot(plots(sim,c),'home',p=>opportunity(c,p)).yard.id,'bot2');
const {preparePick,validOrder}=load('./Arena');
const inv={training:0,birds:[{id:'1001/b0'}],parts:[0,1,2,3].map(i=>({id:`1001/p${i}/1`,grade:1})),skills:[0,1]};
const pick=preparePick(inv);pick.parts[2]='';pick.skills.pop();
assert.deepEqual(inv.skills,[0,1]);assert.deepEqual(preparePick(inv,pick),pick);
assert.deepEqual(Object.keys(pick).sort(),['bird','parts','skills']);
const order={day:sim.album.day,own:0,attack:2,actor:'1001',training:0,pick};
assert.ok(validOrder('arenaPost',order));assert.ok(!validOrder('arenaFight',order));
assert.ok(!validOrder('arenaPost',{...order,pick:{...pick,skills:[1,1]}}));
assert.ok(!validOrder('arenaPost',{...order,actor:'1002'}));
sim.album.pending={action:'arenaPost',target:'',revision:0,seq:1,arena:order};
assert.ok(new FarmSave(sim,'publish').flush());
const restored=new Sim();assert.ok(new FarmSave(restored,'publish').load());
assert.deepEqual(restored.album.pending,JSON.parse(JSON.stringify(sim.album.pending)));
async function live(url){
    let lost=false;
    global.wx={request:async req=>{
        try {
            const res=await fetch(url,{method:'POST',body:JSON.stringify(req.data)});
            const data=await res.json();
            if(lost){lost=false;req.fail();return;}
            req.success({statusCode:res.status,data});
        }catch{req.fail();}
    }};
    const a=make('visitor');a.sim.album.bag.steal=2;
    await a.c.connect();assert.ok(a.c.online);
    for(let i=0;i<6;i++)await make('n'+i).c.connect();
    const b=make('owner');b.sim.pass.houses=2;b.sim.pass.skin=2;
    b.sim.manor.decor=arrange(b.sim,3,0,2).decor;
    await b.c.connect();await a.c.connect();
    const target=b.c.mine.id,find=client=>plots(client.sim,client).find(p=>p.yard.id===target);
    assert.equal(a.c.neighbors.length,3);assert.ok(!a.c.neighbors.some(y=>y.id===target));
    const p=find(a.c);assert.deepEqual(p.preview.decor,b.sim.manor.decor);assert.equal(p.preview.skin,2);
    assert.ok(!('rice' in p.yard)&&!('visited' in p.yard));
    b.sim.album.bag.trap=1;await b.c.play('trap');
    assert.match(await a.c.play('steal',p.yard),/重新确认/);assert.equal(a.sim.album.bag.steal,2);
    const now=find(a.c);assert.ok(now.yard.trap);assert.deepEqual([now.x,now.y],[p.x,p.y]);
    lost=true;await a.c.play('steal',now.yard);assert.ok(a.sim.album.pending);
    const retry=make('visitor');assert.ok(new FarmSave(retry.sim,'visitor').load());
    await retry.c.connect();assert.equal(retry.sim.album.pending,null);assert.equal(retry.sim.album.bag.steal,1);
    await retry.c.connect();assert.equal(retry.sim.album.bag.steal,1);assert.ok(!find(retry.c).yard.trap);
    assert.ok(retry.c.mine.visited.includes(target));assert.ok(!opportunity(retry.c,find(retry.c)));
    const defender=make('holder'),attacker=make('fighter');
    for(const x of [defender,attacker]){
        x.sim.farm.level=6;await x.c.connect();
        const lineup=preparePick(x.c.online.arena.inventory);
        if(x===attacker){
            const other=preparePick(defender.c.online.arena.inventory);
            assert.match(await x.c.compete(1,other),/检查参赛阵容/);
            assert.match(await x.c.compete(1,{...lineup,skills:[3]}),/不在你的名册/);
        }
        lost=true;await x.c.compete(1,lineup);assert.equal(x.sim.album.pending.action,'arenaPost');
        assert.match(await x.c.connect(),/已发布/);
        assert.match(await x.c.compete(1,lineup),/无需重复发布/);
        assert.equal(x.c.online.arena.self.revision,1);
    }
    const row=attacker.c.online.arena.rows.find(r=>r.id===defender.c.mine.id);
    assert.ok(row&&!('entry' in row));
    lost=true;await attacker.c.compete(2,undefined,row);assert.equal(attacker.sim.album.pending.action,'arenaFight');
    const again=make('fighter');assert.ok(new FarmSave(again.sim,'fighter').load());
    await again.c.connect();assert.equal(again.sim.album.pending,null);await again.c.connect();
    const board=again.c.online.arena;assert.equal(board.remaining,4);assert.equal(board.self.reports.length,1);
    assert.equal(again.sim.album.used,0);assert.equal(board.self.entry.tactic,1);
    await defender.c.connect();const home=defender.c.online.arena.self,report=board.self.reports[0];
    assert.deepEqual(home.reports[0].frames,report.frames);assert.deepEqual(report.tactics,[2,1]);
    assert.deepEqual(report.names,[board.self.entry.callSign,home.entry.callSign]);
    assert.equal(board.inventory.training,1);assert.equal(defender.c.online.arena.inventory.training,0);
    assert.equal(home.reports[0].won,!report.won);assert.equal(home.points,report.won?0:8);
    assert.equal(board.self.points,report.won?25:0);assert.ok(report.frames.length>1);
    if(report.won){
        const foe=defender.c.online.arena.rows.find(r=>r.id===again.c.mine.id);
        assert.deepEqual(home.claims,[foe.id]);assert.match(await defender.c.compete(0,undefined,foe,true),/复仇/);
        assert.equal(defender.c.online.arena.remaining,4);assert.ok(!defender.c.online.arena.self.claims?.length);
    }else assert.ok(!home.claims?.length);
    console.log('Live arena: offline defence, exactly-once retry after reload and matching reports passed.');
    console.log('Live atlas: distant decorated manor, stale confirmation, dropped reply, reload and single card spend passed.');
}
console.log('Atlas: 200 unique addresses and practice targeting passed.');
if(process.argv[3])live(process.argv[3]).catch(e=>{console.error(e);process.exitCode=1;});
