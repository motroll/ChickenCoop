// node tools/bench-opening.cjs [path to Creator TypeScript]
// Same 24 seeds per strategy, no active skills or optional events. Stop after wave 3.
const {Sim,load,assert}=require('./test-workshop.cjs');
const {openingSpot}=load('./Rookie');
// Same purchases, order, timing and 80G budget. Only the two positions change.
const positions={
    stacked:[[-350,85],[-185,132]],
    split:[[157,90],[-185,132]],
    distant:[[157,90],[295,150]],
};
function play(mode,seed){
    const rand=Math.random;
    try {
        Math.random=()=>((seed=(1664525*seed+1013904223)>>>0)/4294967296);
        const s=new Sim(),eggs=s.eggs.length;
        s.rookie.guided=true;s.journey.due=999;s.timeScale=1;
        let wave=0,placed=0;
        for(let tick=0;tick<6000 && s.coopHp>0 && s.wave<=3;tick++){
            if(s.wave!==wave){
                wave=s.wave;
                const p=openingSpot(s);
                if(positions[mode] && wave<=2){
                    const [x,y]=positions[mode][wave-1],type=wave===1?'popcorn':'slingshot';
                    assert.equal(s.guardCost(type),wave===1?35:45);
                    assert.ok(s.placeTower(x,y,type));placed++;
                }
                if(mode==='guide' && p)placed+=Number(s.placeTower(p.x,p.y,p.type));
                if(mode==='ground')placed+=Number(s.placeTower(157,90-70*(wave-1),'popcorn'));
                if(mode==='air' && wave<3){
                    const [x,y]=wave===1?[-185,132]:[157,90];
                    assert.ok(s.placeTower(x,y,'slingshot'));placed++;
                }
            }
            s.update(.1);
        }
        assert.ok(s.wave>3 || s.coopHp<=0,`Stalled: ${mode}, wave ${wave}`);
        const [left,right,air]=s.reports.current.loss;
        return {hp:s.coopHp,placed,eggs:s.eggs.length-eggs,left,right,air};
    } finally {Math.random=rand;}
}
for(const mode of ['idle','guide','ground','air',...Object.keys(positions)]){
    const rows=Array.from({length:24},(_,i)=>play(mode,11802+i*1321));
    const avg=k=>Number((rows.reduce((a,r)=>a+r[k],0)/rows.length).toFixed(1));
    console.log(mode,{runs:rows.length,defeats:rows.filter(r=>r.hp<=0).length,meanHp:avg('hp'),
        meanLoss:[avg('left'),avg('right'),avg('air')],meanPlaced:avg('placed'),meanNewEggs:avg('eggs'),minNewEggs:Math.min(...rows.map(r=>r.eggs))});
}
