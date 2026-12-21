// node tools/test-coins.cjs [Creator TypeScript module]
const {assert,Sim,enemy,reload,load}=require('./test-workshop.cjs');
const {CoinRain}=load('./CoinRain');
for(const [kind,affix,role,count] of [['weasel',null,null,4],['tiger',null,null,10],['lion',null,null,10],['weasel',null,'treasure',10],['tiger',null,'roar',22],['lion',null,'pack',22],['wolf','rush',null,10],['wolf',null,'leader',22],['eagle_boss',null,null,22]]) {
    const s=new Sim(),e=enemy(s,kind),before=s.gold,b=s.coins;
    if (role)e.role=role;if(affix)e.affix=affix;
    b.advance(.01,before);s.applyDamage(e,15000,true);s.applyDamage(e,15000,true);
    assert.equal(s.gold,before+e.goldReward);assert.equal(b.bursts.length,1);assert.equal(b.bursts[0].count,count);
    for(let i=0;i<6;i++) {b.advance(.1,s.gold);assert.equal(b.shown,before);}
    const seen=new Set();for(let i=0;i<140;i++){b.advance(.016,s.gold);seen.add(b.shown);assert(b.shown<=s.gold);}
    assert(seen.size>1);assert.equal(b.shown,s.gold);assert.equal(b.bursts.length,0);assert.equal(b.labels.length,0);
}
{
    const s=new Sim(),e=enemy(s);s.coins.advance(.01,s.gold);s.applyDamage(e,12000);
    const c=reload(s);assert.equal(c.gold,s.gold);assert.equal(c.coins.bursts.length,0);
    s.gold-=40;for(let i=0;i<20;i++){s.coins.advance(.1,s.gold);assert.equal(s.coins.shown,s.gold);}
    s.init();assert(!s.coins.bursts.length);
}
{
    const b=new CoinRain();b.advance(.016,0);let gold=0,prizes=0;
    for(let i=0;i<90;i++){
        const amount=i%6?7:50;gold+=amount;b.drop({x:i*13,y:0,kind:i%6?'weasel':'weasel_boss'},amount);
        assert(b.bursts.reduce((n,k)=>n+k.count,0)<=66);assert(b.labels.length<=8);
        if (b.advance(.016,gold)===4)prizes++;
    }
    for(let i=0;i<240;i++)if(b.advance(.016,gold)===4)prizes++;
    assert.equal(prizes,1);assert.equal(b.shown,gold);assert.equal(b.bursts.length,0);
    assert.equal(b.advance(.016,gold+1500),4);assert(b.shown>gold && b.shown<gold+1500);
}
// A late, high-value kill must not ride a nearly landed batch when the sprite pool is full.
{
    const b=new CoinRain(),boss={kind:'eagle_boss',x:30,y:0};b.advance(0,0);
    for(let i=0;i<3;i++) b.drop(boss,50);
    b.advance(.61,150);b.drop(boss,2200);
    let jackpots=0;
    for(let i=0;i<180;i++){
        if(b.advance(1/60,2350)===4)jackpots++;
        if(i<36){assert(b.shown<=150);assert(b.jackpot<=150);}
        if(i===72)assert.equal(b.jackpot,2350);
    }
    assert.equal(jackpots,1);assert.equal(b.shown,2350);assert.equal(b.banner,0);
    b.drop({kind:'weasel',x:0,y:0},3);
    for(let i=0;i<80;i++)b.advance(1/60,2353);
    assert.equal(b.banner,0);assert.equal(b.shown,2353);
}
{
    const s=new Sim();s.wave=2;s.waveState='fighting';const before=s.gold;
    s.coins.advance(0,before);
    for(let i=0;i<3;i++)s.applyDamage(enemy(s,'weasel',i*110),15000,true);
    assert.equal(s.gold,before+17); // 3 x 3G and the first three-kill objective
    assert.ok(s.floatingTexts.some(v=>v.text==='连击 ×3'&&v.critical),'三连击应有战场飘字');
    s.coins.advance(.6,s.gold);assert.equal(s.coins.shown,before);
    for(let i=0;i<50;i++)s.coins.advance(1/60,s.gold);
    assert.equal(s.coins.caption,'连收 ×3');assert.equal(s.coins.jackpot,17);assert.equal(s.coins.shown,s.gold);
}
{
    const s=new Sim();s.chests=2;const before=s.gold,amount=s.chestGold;
    s.coins.advance(0,before);assert(s.openChests());assert(!s.openChests());
    assert.equal(s.coins.bursts.length,1);assert.equal(s.coins.bursts[0].count,22);
    assert.equal(s.gold,before+amount);s.coins.advance(.60,s.gold);assert.equal(s.coins.shown,before);
    for(let i=0;i<120;i++)s.coins.advance(1/60,s.gold);
    assert.equal(s.coins.shown,s.gold);assert.equal(s.coins.jackpot,amount);
    assert(!reload(s).openChests());
}
console.log('Coins: enemy tiers, early bounty, chests, flight, spending, reload, overflow and exact jackpot passed.');
