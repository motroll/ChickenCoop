// node tools/test-daily.cjs [path to the Creator TypeScript module]
const {assert,Sim,FarmSave,reload,storage,load}=require('./test-workshop.cjs');
const D=load('./Daily');
const {VillageClient}=load('./VillageClient');
const {waitingForFirstMove}=load('./Rookie');
const {run: runReturnPath}=require('./bench-return-path.cjs');
const DAY=86400000, midnight=Date.UTC(2026,11,20,16);
const realNow=Date.now;
let now=midnight-1;
Date.now=()=>now;

async function run(){
    const s=new Sim(), d=s.daily, save=new FarmSave(s,'daily');
    const claim=(i,day=d.day)=>D.claimDaily(s,day,i,()=>save.flush());
    const first=d.day;
    assert.equal(D.refreshDaily(s),false);
    assert.ok(waitingForFirstMove(s));
    assert.equal(d.streak,0,'新存档未领取前连续天数必须为 0');
    assert.equal(d.total,0,'新存档未领取前累计天数必须为 0');
    assert.equal(D.dailyNeedsAttention(d),true,'未领取登录礼时入口应显示红点');
    assert.equal(D.readyCount(d),1);
    assert.match(D.todayTask(d),/尚未签到.*今天可领 巧匠卡/);
    assert.match(D.tomorrowPrizeText(d),/明日连签礼/);
    const before=JSON.stringify(s.snapshot());
    assert.match(D.claimDaily(s,first,'login',()=>false),/未能保存/);
    assert.equal(JSON.stringify(s.snapshot()),before);
    assert.match(claim('login'),/巧匠卡/);
    assert.equal(d.streak,1); assert.equal(d.total,1); assert.equal(d.lastSign,first);
    assert.equal(D.dailyNeedsAttention(d),false,'领取登录礼后入口红点应熄灭');
    assert.match(claim('login'),/已经领过/);
    assert.ok(waitingForFirstMove(s),'领首日礼不能启动倒计时');
    assert.equal(s.album.bag.mend,1);
    assert.deepEqual(s.album.found,['mend']);
    assert.equal(s.album.drops,0,'连签不吃活跃抽卡次数');
    assert.equal(s.album.unread,1);
    assert.match(D.todayTask(d),/守住 5 波.*0\/5/);
    assert.ok(s.hatchAllEggs()>0);
    assert.equal(d.eggs,0,'入孵不等于出壳');
    s.updateEggs(999);
    assert.ok(d.eggs>0);
    assert.equal(d.eggs,s.journal.hatch);
    assert.match(claim(0),/还没完成/);
    assert.match(claim(1),/按顺序/);
    const client=new VillageClient(s,save);
    const festivalSim=new Sim(),festivalSave=new FarmSave(festivalSim,'festival-claim'),festivalClient=new VillageClient(festivalSim,festivalSave);
    const {FESTIVAL_DECOR}=load('./Manor');
    festivalSim.album.mine.harvest=5;
    assert.deepEqual(festivalClient.festivalProgress(),{mine:5,total:5,goal:5,paid:false});
    assert.match(festivalClient.claimFestival(),/丰收节奖励.*已领取/);
    assert.ok(festivalSim.manor.owned.includes(FESTIVAL_DECOR));
    assert.ok(festivalSim.manor.decor.includes(FESTIVAL_DECOR));
    const festivalRice=festivalSim.album.mine.rice;
    assert.match(festivalClient.claimFestival(),/已领取/);
    assert.equal(festivalSim.album.mine.rice,festivalRice,'重复领取不能重复发米');
    assert.equal(festivalSim.manor.decor.filter(id=>id===FESTIVAL_DECOR).length,1,'重复领取不能重复发摆件');
    const fullSim=new Sim(),fullSave=new FarmSave(fullSim,'festival-full'),fullClient=new VillageClient(fullSim,fullSave);
    const {part}=load('./Manor');
    fullSim.manor.decor.fill(part(0,2,0));fullSim.album.mine.harvest=5;
    assert.match(fullClient.claimFestival(),/丰收节奖励.*已领取/);
    assert.ok(fullSim.manor.owned.includes(FESTIVAL_DECOR));
    assert.equal(fullSim.manor.decor.includes(FESTIVAL_DECOR),false,'满位不能覆盖原有摆件');
    assert.equal(fullClient.postcard().memorial,true,'满位纪念必须出现在分享预览');
    assert.match(await client.play('like'),/请选择/);
    const broken=new VillageClient(s,{flush:()=>false});
    assert.match(await broken.play('like',broken.neighbors[0]),/撤回/);
    assert.equal(d.social,0);
    client.finish({action:'steal',trail:'!'},{ok:true});
    assert.equal(d.social,0,'放弃潜入不能刷契约');
    assert.match(await client.play('like',client.neighbors[0]),/已赞/);
    assert.equal(d.social,1);
    assert.equal(D.readyCount(d),0,'后两件提前完成还不能领取');
    s.waveState='fighting';s.updateWave(.01);
    assert.equal(d.waves,1);
    for(let i=0;i<4;i++)D.noteWave(s);
    assert.equal(D.readyCount(d),3);
    const gold=s.gold, stamps=s.journal.stamps;
    assert.match(D.claimDaily(s,first,0,()=>false),/未能保存/);
    assert.equal(s.gold,gold);assert.equal(d.got,0);
    assert.match(claim(-1),/按顺序/);
    assert.match(claim(0),/金币 ×15/);
    assert.match(claim(0),/按顺序/);
    assert.match(claim(1),/金币 ×10/);
    assert.match(claim(2),/印章 ×1/);
    assert.match(claim(2),/领完/);
    assert.equal(s.gold,gold+25);assert.equal(s.journal.stamps,stamps+1);
    assert.equal(D.readyCount(d),0);
    assert.match(D.todayTask(d),/今日三件事已完成/);
    d.seen=1;D.noteCock(s);
    const snapshot={...d};s.init();
    assert.deepEqual(s.daily,snapshot,'重建不重发奖励');
    assert.deepEqual(reload(s).daily,snapshot);
    save.suspend();now=midnight;save.resume();
    assert.deepEqual(d,{...D.makeDaily(),streak:1,best:1,total:1,lastSign:first});
    assert.match(D.todayTask(d),/尚未签到.*战鼓卡/,'第二天未领取时应预览下一阶奖励');
    assert.match(claim('login',first),/日期已变/);
    assert.equal(d.login,0);
    assert.equal(JSON.parse(storage.get(save.key)).run.daily.day,first+1);

    // 漏一天时出现一次性补签；补签后连续，且同一赛季不能再次补签。
    now=midnight-1;
    const miss=new Sim(), missSave=new FarmSave(miss,'daily-makeup');
    const missFirst=miss.daily.day;
    assert.match(D.claimDaily(miss,missFirst,'login',()=>missSave.flush()),/巧匠卡/);
    now=midnight; D.refreshDaily(miss,now); // 连续进入但不领取
    now+=DAY; D.refreshDaily(miss,now);
    assert.ok(D.canMakeup(miss.daily),'漏一天后第二次进入应提供补签');
    miss.journal.stamps=1;
    assert.match(D.claimDaily(miss,miss.daily.day,'makeup',()=>missSave.flush()),/已补签/);
    assert.equal(miss.journal.stamps,0); assert.equal(miss.daily.streak,2);
    assert.match(D.claimDaily(miss,miss.daily.day,'login',()=>missSave.flush()),/已放入卡册/);
    assert.equal(miss.daily.streak,3);
    now+=2*DAY; D.refreshDaily(miss,now);
    assert.equal(D.canMakeup(miss),false,'同一赛季补签用尽后再次断签不能继续补');
    assert.match(D.claimDaily(miss,miss.daily.day,'login',()=>missSave.flush()),/已放入卡册/);
    assert.equal(miss.daily.streak,1);

    assert.ok(D.validDaily(d));
    for(const change of [{got:4},{got:1},{seen:2},{login:-1},{waves:.5},{best:10},{makeupSeason:-2}])
        assert.equal(D.validDaily({...d,...change}),false);
    const anomaly={...D.makeDaily(),login:1};
    D.migrateDaily(anomaly); assert.equal(anomaly.streak,1); assert.equal(anomaly.total,1);

    // 实际走 v1 读档，保留当天委托进度，隔夜不回填昨天的任务。
    const old=new Sim(), writer=new FarmSave(old,'legacy-daily');
    old.journal.waves=4;old.journal.hatch=2;old.album.mine.visited=['like:bot1'];
    writer.flush();const data=JSON.parse(storage.get(writer.key));delete data.run.daily;
    for(const sameDay of [true,false]){
        storage.set(writer.key,JSON.stringify(data));
        const copy=new Sim();assert.ok(new FarmSave(copy,'legacy-daily').load());
        assert.ok(!storage.has(writer.key+'_damaged'));
        assert.deepEqual(copy.daily,{...D.makeDaily(),...(sameDay?{waves:4,eggs:2,social:1}:{})});
        now+=DAY;
    }
    panelLifecycle();
    const returnReport=await runReturnPath();
    assert.equal(returnReport.rows.length,7);
    assert.ok(returnReport.loop.stole&&returnReport.loop.stolen&&returnReport.loop.revenge);
    assert.equal(returnReport.festival.paid,true);
    console.log('Daily: gameplay, ordered payouts, failed writes, midnight, streaks, v1 migration, panel lifecycle and seven-day return gate passed');
}

// Renderless Cocos nodes: run the actual panel, buttons, clock and save callbacks.
function panelLifecycle(){
    class Node {
        static EventType={TOUCH_END:'tap',TOUCH_START:'down',TOUCH_CANCEL:'cancel'};
        constructor(name){this.name=name;this.active=true;this.children=[];this.events={};this.components=[];}
        addChild(n){this.children.push(n);}
        addComponent(T){const c=Object.assign(new T(),{node:this});this.components.push(c);return c;}
        setPosition(){} on(k,f){this.events[k]=f;}
        find(name){
            if(!this.active)return;
            if(this.name===name)return this;
            for(const child of this.children){const match=child.find(name);if(match)return match;}
        }
    }
    class Graphics {
        clear(){} fill(){} stroke(){} rect(){} roundRect(){} ellipse(){} circle(){} moveTo(){} lineTo(){} close(){}
    }
    class UITransform {setContentSize(){} setAnchorPoint(){}}
    Object.assign(load('cc'),{Node,Graphics,UITransform,Layers:{Enum:{}},Label:class{},BlockInputEvents:class{},
        Color:class{},Vec3:class{},tween:()=>({to(){return this;},start(){},stop(){}})});
    const art={sprite:()=>({node:{getComponent:()=>new UITransform(),setPosition(){}}}),show(){}};
    const {DailyView}=load('./DailyView');
    const root=new Node('root'),sim=new Sim(),save=new FarmSave(sim,'today-panel');
    let blocked=true;
    const view=new DailyView(root,sim,save,art,()=>blocked,new VillageClient(sim,save));
    const labels = node => {
        const own = (node.components || []).map(c => c.string).filter(Boolean);
        return own.concat(...(node.children || []).map(labels));
    };
    view.openIfNew();assert.ok(!view.open&&!sim.daily.seen);
    blocked=false;view.update();assert.ok(view.open&&sim.daily.seen);
    assert.ok(labels(root).some(v => v.includes('尚未签到')));
    assert.ok(labels(root).some(v => v.includes('领完再守 5 波')));
    root.find('DailyLogin').events.tap();assert.ok(!root.find('DailyLogin'));
    root.find('DailyClose').events.tap();view.openIfNew();assert.ok(!view.open);
    const copy=new Sim();assert.ok(new FarmSave(copy,'today-panel').load());
    assert.ok(copy.daily.login&&copy.daily.seen);
    sim.daily.eggs=1;view.openPanel();assert.ok(!root.find('DailyClaim1'));
    now+=DAY;view.update();assert.ok(view.open&&sim.daily.seen&&root.find('DailyLogin'));
    root.find('DailyClose').events.tap();now+=DAY;view.update();
    assert.ok(!view.open,'跨日不能打断正在进行的战斗');
    view.openIfNew();assert.ok(view.open);
}
run().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>{Date.now=realNow;});
