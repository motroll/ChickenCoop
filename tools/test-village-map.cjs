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
    console.log('Live atlas: distant decorated manor, stale confirmation, dropped reply, reload and single card spend passed.');
}
console.log('Atlas: 200 unique addresses and practice targeting passed.');
if(process.argv[3])live(process.argv[3]).catch(e=>{console.error(e);process.exitCode=1;});
