// node tools/test-guard-poses.cjs [path to Creator TypeScript]
const {assert,load,Sim}=require('./test-workshop.cjs');
const fs=require('node:fs'), path=require('node:path');
const {guardPose}=load('./ActorMotion');
const {CONFIG,ACTION_TIME}=load('./Config');
const pending=new Map(), frames=[], requests=[];
class Rect { constructor(x,y,width,height){Object.assign(this,{x,y,width,height});} }
class Size { constructor(width,height){Object.assign(this,{width,height});} }
class SpriteFrame {
    constructor(){frames.push(this);}
    reset(info){Object.assign(this,info);}
    destroy(){assert.ok(!this.destroyed);this.destroyed=true;}
}
Object.assign(load('cc'),{Rect,Size,SpriteFrame,resources:{load(url,_type,done){
    assert.ok(!pending.has(url));requests.push(url);pending.set(url,done);
}}});
const {guardFrame,GuardArt}=load('./GuardArt');
function complete(key,error=false){
    const url=key+'/texture',cb=pending.get(url);pending.delete(url);
    const data=fs.readFileSync(path.join(__dirname,'../assets/resources',key+'.png'));
    const width=data.readUInt32BE(16),height=data.readUInt32BE(20);
    assert.equal(width,height*(key.endsWith('_poses')?6:1));
    cb(error?new Error('missing'):null,{key,width,height});
}
const art=new GuardArt(),sprite=()=>({isValid:true});
const flock=Array.from({length:80},sprite);
for(const s of flock)art.showGuard(s,'guards/fox',1);
assert.equal(requests.length,2);
complete('guards/fox_poses');
for(const s of flock)art.showGuard(s,'guards/fox',3);
const release=flock[0].spriteFrame;
complete('guards/fox'); // A late neutral texture must not overwrite the attack.
assert.ok(flock.every(s=>s.spriteFrame===release));
const ids=new Set();
for(const type of Object.keys(CONFIG.TOWERS))for(const [level,alt] of [[1,false],[3,false],[5,false],[3,true],[5,true]]){
    const key=guardFrame(type,level,alt),s=sprite();
    const metadata=JSON.parse(fs.readFileSync(path.join(__dirname,'../assets/resources',key+'_poses.png.meta'),'utf8').replace(/^\uFEFF/,''));
    assert.ok(!ids.has(metadata.uuid));ids.add(metadata.uuid);
    assert.equal(metadata.userData.redirect,metadata.uuid+'@6c48a');
    art.showGuard(s,key,0);
    if(key!=='guards/fox'){complete(key);complete(key+'_poses');}
    const neutral=s.spriteFrame;
    assert.equal(neutral.texture.key,key);
    for(const [index,pose] of [-3,-2,-1,1,2,3].entries()){
        art.showGuard(s,key,pose);
        const {texture,rect,originalSize}=s.spriteFrame;
        assert.equal(texture.key,key+'_poses');assert.equal(rect.x,index*texture.height);
        assert.equal(rect.width,rect.height);assert.equal(originalSize.width,texture.height);
    }
    art.showGuard(s,key,0);assert.equal(s.spriteFrame,neutral);
}
assert.equal(requests.length,80);assert.equal(pending.size,0);art.dispose();
// Switching back before another rank arrives must cancel that pending neutral request.
const swap=new GuardArt(),returning=sprite();
swap.showGuard(returning,'guards/fox',1);complete('guards/fox_poses');
swap.showGuard(returning,'guards/fox',1);const first=returning.spriteFrame;
swap.showGuard(returning,'guards/fox_3',0);swap.showGuard(returning,'guards/fox',1);
complete('guards/fox_3');complete('guards/fox_3_poses');complete('guards/fox');
assert.equal(returning.spriteFrame,first);swap.dispose();
const later=new GuardArt(),s=sprite();
later.showGuard(s,'guards/tesla',-1);later.showGuard(s,'guards/tesla_5',1);
complete('guards/tesla_5');complete('guards/tesla_5_poses',true);
complete('guards/tesla');complete('guards/tesla_poses');
for(let i=0;i<120;i++)later.showGuard(s,'guards/tesla_5',3);
assert.equal(s.spriteFrame.texture.key,'guards/tesla_5');assert.equal(pending.size,0);
later.showGuard(s,'guards/bull',-1);later.dispose();
complete('guards/bull');complete('guards/bull_poses');assert.ok(frames.every(f=>f.destroyed));
const t={...new Sim().towers[0],type:'tesla',fireRate:.78,targetEnemyId:8,cooldownTimer:.02};
assert.ok(guardPose(t,1)<0);t.recoilTimer=ACTION_TIME.guard*.6;
assert.ok(guardPose(t,1)>0);t.dazed=.5;assert.equal(guardPose(t,1),0);
const idle=flock.map((_,id)=>guardPose({...t,id,dazed:0,recoilTimer:0,targetEnemyId:null},2));
assert.ok(idle.some(Boolean) && idle.filter(Boolean).length<40);
console.log('Guard poses: 40 strips, 80 simultaneous guards, staggered idle, rank changes, delayed loads, fallback and disposal passed.');
