// node tools/test-manor.cjs [path to the Creator TypeScript module]
const {Sim,load,assert,FarmSave,storage,reload}=require('./test-workshop.cjs');
const {applyLayout,quote,validManor,newManor,arrange,part,cost,PLOTS,STYLES}=load('./Manor');
const {CHAPTERS}=load('./Adventure');
const {roadGap}=load('./Siege');
const s=new Sim(),free=arrange(s,0,0,0),noSave=()=>assert.fail('unexpected save');
assert.match(applyLayout(s,free,noSave),/Lv.2/);
s.farm.level=2;s.waveState='fighting';
assert.match(applyLayout(s,free,noSave),/备战/);
s.waveState='prepare';s.gold=0;
assert.equal(quote(s,free).total,0);
assert.equal(applyLayout(s,free,()=>true),'');
const draft={decor:free.decor.slice(),skin:0};
const windmill=part(0,1,1);
draft.decor[1]=draft.decor[4]=windmill;
assert.deepEqual(quote(s,draft),{buys:[windmill],total:45});
assert.match(applyLayout(s,draft,noSave),/45G/);
assert.deepEqual(s.manor.decor,free.decor);
s.gold=100;s.pass.houses=2;draft.skin=2;
assert.match(applyLayout(s,draft,()=>false),/未扣/);
assert.deepEqual(s.manor,{owned:[],decor:free.decor});assert.equal(s.pass.skin,0);assert.equal(s.gold,100);
assert.equal(applyLayout(s,draft,()=>new FarmSave(s,'paid').flush()),'');
const saved=new Sim();assert.ok(new FarmSave(saved,'paid').load());
assert.equal(saved.gold,55);assert.deepEqual(saved.manor.owned,[windmill]);assert.equal(saved.pass.skin,2);
draft.decor.fill(0);assert.equal(saved.manor.decor[4],windmill);assert.deepEqual(saved.manor,s.manor);
saved.init();const rebuilt=reload(saved);
assert.deepEqual(rebuilt.manor,s.manor);assert.equal(cost(rebuilt,windmill),0);
for(let i=0;i<12;i++)assert.equal(cost(s,37+i),0);
for(let theme=0;theme<STYLES.length;theme++)for(let v=0;v<3;v++){
    const d=arrange(s,theme,v,0),q=quote(s,d);
    assert.ok(validManor({decor:d.decor,owned:s.manor.owned.concat(q.buys)},s.pass.houses));
    for(let i=0;i<PLOTS.length;i++) if(d.decor[3*i]===part(theme,0,2))
        assert.deepEqual(d.decor.slice(i*3+1,i*3+3),[0,0]);
    if(theme===3){assert.equal(d.skin,2);assert.equal(q.total,0);}
}
assert.ok(applyLayout(s,{...free,skin:1},noSave));
const run=s.snapshot();delete run.manor;
function read(key,run){
    storage.set('chicken_coop_v1_'+key,JSON.stringify({version:1,run}));
    const game=new Sim();return new FarmSave(game,key).load()?game:null;
}
assert.deepEqual(read('old',run).manor,newManor());
for(const malformed of [{owned:[6,6]},{owned:[61]},{decor:[]},{decor:[5,...Array(26).fill(0)]},{decor:[0,6,...Array(25).fill(0)]}]){
    assert.equal(read('bad',{...run,manor:{...newManor(),...malformed}}),null);
}
const gap=Math.min(...CHAPTERS.flatMap(c=>PLOTS.map(([x,y])=>roadGap(c.trails.all,{x,y}))));
assert.ok(gap>=65,`plot too close to road: ${gap}`);
console.log(`Manor: payment, rollback, rebuild, migration, seasonal styles and ${CHAPTERS.length} routes passed. Gap: ${gap.toFixed(1)} px.`);
