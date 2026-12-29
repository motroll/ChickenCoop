import { PrefabUI, uiChild, uiPart } from './PrefabUI';
import { BlockInputEvents, EventTouch, Graphics, Label, Node, Sprite, UITransform, Vec3 } from 'cc';
import { crown } from './ArenaView';
import { paintSign } from './FarmBoard';
import { trialLeft } from './Album';
import { firstSocialLocked, openingSeconds } from './Rookie';
import { guardFrame, GuardArt } from './GuardArt';
import { coopTier } from './Growth';
import { skinKey } from './HarvestPass';
import { design, watchLabel } from './Manor';
import { paintDecorLayer, paintFestivalMemorial, paintPart } from './ManorArt';
import type { Sim } from './Sim';
import { reveal, UIButton, uiButton, uiLabel, uiNode } from './UIKit';
import { clamp, hexColor, rgba } from './Utils';
import { FESTIVAL_GOAL, Neighbor, odds, Social } from './Village';
import { mapState, nextPlot, opportunity, Plot, plots } from './VillageAtlas';
import { GUARD_KEYS, VillageClient } from './VillageClient';

// 统一按钮语义：绿色是导航/安全操作，暖红是当前主要行动，棕灰是辅助操作。
// 之前同时使用蓝、绿、橙、红、棕多套颜色，所有按钮都像主按钮，辨识度很低。
const gold='#ffde89', green='#2f6653', red='#a44b28', utility='#5b4a38', muted='#645342';
function text(parent:Node,str:string,x:number,y:number,size=17,c='#fff2c7') {
    const label=uiLabel(parent,str,size,c,true);label.node.setPosition(x,y);label.lineHeight=size+7;return label;
}
function btn(parent:Node,key:string,str:string,x:number,y:number,w:number,fn:()=>void,color=green,h=46) {
    const b=uiButton(parent,'Map_'+key,w,h,str,color,fn,paintSign);
    b.node.setPosition(x,y);b.label.fontSize=16;b.label.lineHeight=21;return b;
}
function panel(g:Graphics,x:number,y:number,w:number,h:number,c='#184639') {
    for(const [a,col] of [[0,'#38241c'],[3,'#dea751'],[5,'#744025'],[8,c]] as const) {
        g.fillColor=hexColor(col);g.roundRect(x+a,y+a,w-2*a,h-2*a,Math.max(1,12-a));g.fill();
    }
}
type Pin={root:Node;house:Sprite;name:Label;state:Label;sign:Graphics;hen:Sprite;id:string};
type Point={x:number;y:number};
export class VillageMap {
    private root:Node;
    private terrain:Node;
    private tiles:Sprite[]=[];
    private pins:Pin[]=[];
    private rows:Plot[]=[];
    private camera={x:0,y:0};
    private zoom=1;
    private selected='';
    private drag?:{id:number;start:Point;origin:Point;moved:boolean};
    private visit:Node;
    private photo:Sprite;
    private house:Sprite;
    private regalia:Node;
    private garden:Graphics;
    private guards:Sprite[]=[];
    private hens:Sprite[]=[];
    private scenes:Sprite[]=[];
    private title:Label;
    private stats:Label;
    private detail:Label;
    private summary:Label;
    private marker:Label;
    private drill:UIButton;
    private track:UIButton;
    private caseFile:Node;
    private caseNote:Label;
    private film:UIButton;
    private caseSecond=-1;
    private like:UIButton;
    private send:UIButton;
    private help:Sprite;
    private support:Label;
    private heart:Sprite;
    private likedAt=0;
    private festival:UIButton;
    private hall:Node;
    private harvest:Label;
    private prize:Label;
    private meter:Graphics;
    private podium:UIButton[][]=[];
    private leaders:Plot[][]=[];
    private totals:Label[]=[];
    private vacancies:Label[]=[];
    private stale=false;
    private hint:Label;
    private connect:UIButton;
    private zoomButton:UIButton;
    private noticeUntil=0;
    private confirm:UIButton;
    private controls:Node;
    private choices:UIButton[]=[];
    private action?:()=>void;
    private lastFrame=-1;
    get open(){return this.root.active;}
    constructor(parent:Node,private s:Sim,private c:VillageClient,private art:GuardArt,
        private quote:(action:Social,other?:Neighbor)=>void,sync:()=>void,yard:()=>void,close:()=>void,arena:()=>void,practice:()=>void,playback:(thief:Neighbor)=>void) {
        const root=this.root=PrefabUI.mount(parent,'VillageMap',1280,720);root.active=false;
        const g=uiPart(root,'Scrim',Graphics);g.fillColor=hexColor('#79a755');g.rect(-640,-360,1280,720);g.fill();
        this.terrain=uiChild(root,'Valley');
        for(let i=0;i<9;i++) {
            const tile=art.sprite(this.terrain,'Meadow'+i,1200);tile.node.getComponent(UITransform)!.setContentSize(1200,720);
            art.show(tile,'yard/village_valley');this.tiles.push(tile);
        }
        const field=uiChild(root,'MapField');
        field.on(Node.EventType.TOUCH_START,(e:EventTouch)=>{
            if(!this.drag&&!c.busy)this.drag={id:e.getID(),start:this.point(e),origin:{...this.camera},moved:false};
        });
        field.on(Node.EventType.TOUCH_MOVE,(e:EventTouch)=>this.move(e));
        field.on(Node.EventType.TOUCH_END,(e:EventTouch)=>{
            const d=this.drag;if(!d||d.id!==e.getID())return;
            this.move(e);this.drag=undefined;if(d.moved||c.busy)return;
            const p=this.point(e),x=p.x/this.zoom+this.camera.x,y=p.y/this.zoom+this.camera.y;
            const hit=this.rows.find(v=>Math.abs(v.x-x)<107&&Math.abs(v.y-y)<100);
            if(hit)this.enter(hit);
        });
        field.on(Node.EventType.TOUCH_CANCEL,()=>this.drag=undefined);
        this.visit=uiChild(root,'VisitManor');
        const vg=uiPart(this.visit,'',Graphics);vg.fillColor=rgba('#102d29',.82);vg.rect(-640,-289,1280,578);vg.fill();
        panel(vg,-625,-266,929,532);panel(vg,313,-266,311,532);
        this.photo=art.sprite(this.visit,'Panorama',908);this.photo.node.setPosition(-160,0);
        this.photo.node.getComponent(UITransform)!.setContentSize(908,511);
        for(const x of [-510,235]) {
            const pic=art.sprite(this.visit,'Landscape',123);pic.node.setPosition(-160+x*.71,-126);
            pic.node.getComponent(UITransform)!.setContentSize(123,82);this.scenes.push(pic);
        }
        this.garden=uiPart(this.visit,'VisitDecor',Graphics);
        this.house=art.sprite(this.visit,'VisitCoop',142);this.house.node.setPosition(-231,34);
        this.regalia=uiChild(this.visit,'ChampionCrest');this.regalia.setPosition(-231,100);
        crown(uiPart(this.regalia,'',Graphics),0,0,1.15);
        for(let i=0;i<24;i++)this.guards.push(art.sprite(this.visit,'HostGuard'+i,56));
        for(let i=0;i<8;i++)this.hens.push(art.sprite(this.visit,'HostHen'+i,33));
        // 右侧信息栏按“标题 → 状态 → 事件 → 说明 → 操作”顺序留出独立层级，避免事件条压住标题。
        this.title=text(this.visit,'',468,242,25,gold);
        this.stats=text(this.visit,'',468,185,16);
        this.detail=text(this.visit,'',468,35,16,'#ffdd94');
        for(let i=0;i<3;i++)this.choices.push(btn(this.visit,'Action'+i,'',468,-43-i*59,236,()=>this.choose(i),i===0?red:i===1?green:utility,50));
        btn(this.visit,'Back','返回地图',468,-236,200,()=>{if(!c.busy)this.overview();},utility);
        const ribbon=uiChild(this.visit,'NeighborRibbon');ribbon.setPosition(-160,-204);
        panel(uiPart(ribbon,'',Graphics),-413,-37,826,74,'#433226');
        this.help=art.sprite(ribbon,'Sentinel',59);this.help.node.setPosition(-364,0);
        this.support=text(ribbon,'',-194,0,16,gold);
        const social=(action:'like'|'aid')=>{
            const row=this.rows.find(p=>p.yard.id===this.selected);
            if(row&&!c.busy&&!c.outdated&&row.yard.id!==c.mine.id)this.quote(action,row.yard);
        };
        this.like=btn(ribbon,'Like','点赞',47,0,175,()=>social('like'),green);
        this.send=btn(ribbon,'Aid','派出援卫',266,0,244,()=>social('aid'),green);
        this.heart=art.sprite(this.visit,'LikeSpark',47);this.heart.node.active=false;art.show(this.heart,'yard/board_elite_heart');
        const file=this.caseFile=uiChild(this.visit,'Incident');file.setPosition(-160,125);
        panel(uiPart(file,'',Graphics),-411,-42,822,84,'#3d3027');
        const badge=art.sprite(file,'MissingHen',64);badge.node.setPosition(-355,0);art.show(badge,'yard/card_steal');
        this.caseNote=text(file,'',-46,0,18,gold);
        this.film=btn(file,'Replay','路线回放',286,0,197,()=>{
            const row=this.rows.find(p=>p.yard.id===this.selected);
            if(row&&!c.busy)playback(row.yard);
        },utility,50);
        const chrome=uiPart(root,'MapChrome',Graphics);
        panel(chrome,-653,279,1306,94);panel(chrome,-653,-375,1306,102);
        const crest=art.sprite(root,'Compass',58);crest.node.setPosition(-594,319);art.show(crest,'yard/board_route_adventure');
        text(root,'村庄地图',-489,320,26,gold);
        this.summary=text(root,'',-199,320,17);
        this.connect=btn(root,'Connect','连接真人村庄',54,320,159,()=>{if(!c.busy)sync();},green);
        btn(root,'Yard','鸡栏管理',208,320,129,()=>{if(!c.busy)yard();});
        btn(root,'Arena','擂台赛区',355,320,135,()=>{if(!c.busy)arena();},red);
        btn(root,'Exit','返回农场',532,320,161,()=>{if(!c.busy)close();},utility);
        this.controls=uiChild(root,'CompassBar');
        // CompassBar 里原本还留着一个静态 Map_Confirm，运行时又在 root 下挂了一个确认按钮，
        // 两个按钮占同一位置，导致“确认”下方露出另一块按钮和“找可偷的庄园”文字重叠。
        // 确认按钮只保留 root 这一份，底部工具条不再保留无用副本。
        uiChild(this.controls,'Map_Confirm').active=false;
        this.festival=btn(this.controls,'Festival','丰收节',-485,239,246,()=>{
            if(!c.busy)this.openFestival();
        },utility,49);
        this.drill=btn(this.controls,'Drill','免费潜入 · 首胜奖',485,239,244,()=>{if(!c.busy)practice();},red,49);
        btn(this.controls,'Home','我家',-548,-318,130,()=>this.center(this.rows[0]),green);
        const zoom=this.zoomButton=btn(this.controls,'Zoom','看全景',-402,-318,137,()=>{
            this.zoom=this.zoom===1?.65:1;zoom.updateText(this.zoom===1?'看全景':'放大');this.paint();
        },utility);
        this.marker=text(this.controls,'',-220,-318,16,gold);
        btn(this.controls,'Next','下一家',-37,-318,136,()=>this.find('next'),green);
        btn(this.controls,'Friend','找好友',112,-318,133,()=>this.find('friend'),green);
        this.track=btn(this.controls,'Track','追脚印',266,-318,144,()=>{if(!c.busy)this.find('track');},utility);
        btn(this.controls,'Find','找可偷的庄园',490,-318,226,()=>this.find('steal'),red);
        this.hint=text(root,'',0,0,16);this.hint.node.active=false;this.hint.enableOutline=true;this.hint.outlineWidth=3;this.hint.outlineColor=hexColor('#372317');
        this.confirm=btn(root,'Confirm','',466,-318,239,()=>{
            const go=this.action;if(!go||c.busy)return;this.action=undefined;this.confirm.node.active=false;go();
        },red,49);
        this.buildFestival();
    }
    private buildFestival(){
        const n=this.hall=uiChild(this.root,'FestivalHall');n.active=false;
        const g=uiPart(n,'',Graphics);g.fillColor=rgba('#0b201c',.78);g.rect(-640,-360,1280,720);g.fill();
        panel(g,-551,-301,1102,602);panel(g,-481,111,962,97,'#423021');
        text(n,'村庄丰收节',0,254,32,gold);
        for(const x of [-173,173]){
            const badge=this.art.sprite(n,'Wheat',65);badge.node.setPosition(x,254);this.art.show(badge,'yard/board_route_season');
        }
        this.harvest=text(n,'',-246,177,19,gold);this.prize=text(n,'',210,158,17);
        this.meter=uiPart(n,'HarvestMeter',Graphics);
        for(let i=0;i<3;i++){
            const x=(i-1)*337;
            panel(g,x-154,-200,308,288,'#273d34');
            const badge=this.art.sprite(n,'Category'+i,75);badge.node.setPosition(x-72,47);
            this.art.show(badge,'yard/'+['card_steal','card_trap','board_elite_heart'][i]);
            text(n,['神偷榜','守卫榜','人气榜'][i],x+32,49,23,gold);
            this.podium[i]=[];
            for(let j=0;j<3;j++)this.podium[i].push(btn(n,'Rank'+i+j,'',x,-17-j*55,268,()=>{
                const p=this.leaders[i]?.[j];if(!p)return;
                this.hall.active=false;this.center(p);this.enter(p);
            },[red,green,utility][j],46));
            this.vacancies.push(text(n,'',x,-72,16,'#ced6ae'));
            this.totals.push(text(n,'',x,-171,16,gold));
        }
        text(n,'每周一零点重置   ·   点庄园名去串门',-148,-249,17);
        btn(n,'LeaveFestival','返回地图',349,-249,205,()=>{n.active=false;this.overview();});
    }
    private get points(){return this.rows.reduce((sum,p)=>sum+(p.yard.harvest||0),0);}
    private openFestival(){
        if(this.c.outdated)return this.message('已跨日，请先同步全村');
        this.drag=undefined;this.hall.active=true;reveal(this.hall);
        const me=this.c.mine,total=this.points,bar=this.meter;bar.clear();
        this.harvest.string=`${this.c.online?'全村':'练习场'}进度  ${Math.min(total,FESTIVAL_GOAL)} / ${FESTIVAL_GOAL}    ·    我的贡献  ${me.harvest||0}`;
        for(let i=0;i<FESTIVAL_GOAL;i++){
            bar.fillColor=hexColor(i<total?'#ffce5d':'#816040');bar.roundRect(-436+i*64,134,59,15,6);bar.fill();
        }
        this.prize.string=(me.festivalPaid?'本周已到账  +12 米':total>=FESTIVAL_GOAL?'已达标 · 参与一次即得 12 米':'达标后，每位参与者获得 12 米')+'\n点赞、送米 +1   ·   驻防 +2';
        (['heists','stops','likes'] as const).forEach((key,i)=>{
            const list=this.leaders[i]=this.rows.filter(p=>p.yard[key]).sort((a,b)=>b.yard[key]!-a.yard[key]!||a.yard.id.localeCompare(b.yard.id));
            const unit=['只','次','赞'][i],mine=me[key]||0;
            this.podium[i].forEach((b,j)=>{
                const p=list[j];b.node.active=!!p;
                if(p)b.updateText(`${j+1}    ${p.yard.id===me.id?'我家':p.yard.name}    ${p.yard[key]} ${unit}`);
            });
            this.vacancies[i].string=list.length?'':['成功潜入后上榜','守住鸡栏后上榜','收获点赞后上榜'][i];
            this.totals[i].string=`本周我${['偷到','拦下','收到'][i]} ${mine} ${unit}`+(mine?`   ·   第 ${list.findIndex(p=>p.yard.id===me.id)+1} 名`:'');
        });
    }
    private point(e:EventTouch) {
        const p=e.getUILocation();return this.root.getComponent(UITransform)!.convertToNodeSpaceAR(new Vec3(p.x,p.y,0));
    }
    private move(e:EventTouch) {
        const d=this.drag;if(!d||d.id!==e.getID())return;
        const p=this.point(e),dx=p.x-d.start.x,dy=p.y-d.start.y;
        if(!d.moved && Math.hypot(dx,dy)<9)return;
        d.moved=true;this.camera={x:d.origin.x-dx/this.zoom,y:d.origin.y-dy/this.zoom};this.paint();
    }
    show(reset=false) {
        const wasOpen=this.root.active;
        this.root.active=true;this.drag=undefined;
        if(!wasOpen && typeof (this.root as any).setScale === 'function') reveal(this.root, .985);
        this.hall.active=false;this.c.refreshPractice();this.stale=this.c.outdated;
        const prior=this.rows[0]?.yard.id;
        this.rows=plots(this.s,this.c);
        const me=this.c.mine;
        this.festival.node.active=!this.c.online||this.c.online.socialVersion===1;
        this.festival.updateText(this.stale?'跨日 · 待同步':this.points>=FESTIVAL_GOAL?'丰收节达成  ·  周榜':`丰收节 ${this.points}/${FESTIVAL_GOAL}  ·  周榜`);
        this.summary.string=`${this.c.online?'真人村庄':'电脑练习场'} · ${this.rows.length} 家    ${me.rice} 米`;
        this.connect.updateText(this.s.album.pending?'重连确认结果':this.c.online?'同步全村':'连接真人村庄');
        if(reset || prior!==me.id) {
            this.zoom=1;this.zoomButton.updateText('看全景');this.selected=me.id;
            const home=this.rows[0];
            this.camera=this.rows.length>=4?{x:home.x+150,y:home.y-120}:{x:home.x,y:home.y};
        }
        this.pins.forEach(pin=>pin.id='');
        const current=this.rows.find(p=>p.yard.id===this.selected);
        if(!reset && prior===me.id && current && this.visit.active)this.enter(current);
        else this.overview();
    }
    hide(){this.hall.active=false;this.action=undefined;this.drag=undefined;this.root.active=false;}
    message(value:string,button='',fn?:()=>void) {
        this.action=fn;this.confirm.node.active=!!fn;this.confirm.updateText(button);
        this.hint.node.active=true;this.hint.node.setPosition(fn?-145:0,-317);
        this.hint.string=value;this.controls.active=false;
        if(!this.visit.active&&!fn) {
            this.controls.active=true;this.hint.node.setPosition(0,214);
            this.noticeUntil=Date.now()+3800;
        }
    }
    private overview() {
        this.visit.active=false;this.terrain.active=true;this.controls.active=true;
        const count=this.c.mine.tracks?.length||0;
        this.track.updateText(count?`追脚印 · ${count}`:this.c.mine.incidents?.length?'今日现场':'追脚印');
        this.track.updateBg(count?red:utility);
        this.drill.updateText(this.s.album.drillWon?'潜入练习 · 不耗卡':'免费潜入 · 首胜得印章');
        this.action=undefined;this.confirm.node.active=this.hint.node.active=false;
        this.marker.string=this.c.online&&!this.c.online.atlas?'旧服务 · 本页':'拖动地图 · 点屋参观';this.paint();
    }
    private center(p:Plot) {
        this.selected=p.yard.id;this.camera={x:p.x,y:p.y};this.marker.string=p.yard.name;this.paint();
    }
    private find(mode:string) {
        const p=nextPlot(this.rows,this.selected,q=>{
            if(q.yard.id===this.c.mine.id)return false;
            if(mode==='friend')return this.s.album.friends.includes(q.yard.id);
            if(mode==='track')return this.c.mine.tracks?.length ? this.c.mine.tracks.includes(q.yard.id) : !!this.c.mine.incidents?.some(e=>e.thief===q.yard.id);
            return mode!=='steal'||opportunity(this.c,q);
        });
        if(p){this.center(p);if(mode==='track')this.enter(p);}
        else this.marker.string=mode==='friend'?'暂无好友':mode==='track'?'暂无脚印':mode==='steal'?'暂无合适目标':'暂无其他庄园';
    }
    private newPin():Pin {
        // 每个庄园标记必须有独立的根节点。uiNode 会复用同名的编辑器节点，
        // 如果这里一直叫 VillagePlot，第二个标记会拿到第一个标记的根，
        // 然后把名称/状态 Label 继续叠加到同一位置，表现为庄园名字重影。
        const root=uiNode(`VillagePlot_${this.pins.length}`,this.terrain,216,202);
        const house=this.art.sprite(root,'MapCoop',139);house.node.setPosition(0,22);
        const hen=this.art.sprite(root,'MapHen',38);hen.node.setPosition(-65,-8);this.art.show(hen,'yard/hen_common');
        const signNode=uiNode('Address',root);
        const sign=signNode.getComponent(Graphics) || signNode.addComponent(Graphics);
        const name=text(root,'',0,-53,16),state=text(root,'',0,-77,15,gold);
        const pin={root,house,hen,sign,name,state,id:''};this.pins.push(pin);return pin;
    }
    private paint() {
        const cam=this.camera,z=this.zoom,xx=this.rows.map(p=>p.x),yy=this.rows.map(p=>p.y);
        cam.x=clamp(cam.x,Math.min(...xx),Math.max(...xx));cam.y=clamp(cam.y,Math.min(...yy),Math.max(...yy));
        this.terrain.setScale(z,z,1);
        const midX=450+1200*Math.round((cam.x-450)/1200),midY=-240+720*Math.round((cam.y+240)/720);
        this.tiles.forEach((tile,i)=>{
            const x=midX+(i%3-1)*1200-cam.x,y=midY+(Math.floor(i/3)-1)*720-cam.y;
            tile.node.active=Math.abs(x)<600+641/z&&Math.abs(y)<360+361/z;
            tile.node.setPosition(x,y);
        });
        let count=0;
        for(const p of this.rows) {
            const x=p.x-cam.x,y=p.y-cam.y;
            if(Math.abs(x)>640/z+115||Math.abs(y)>285/z+105)continue;
            const pin=this.pins[count++]||this.newPin(),v=p.yard,own=v.id===this.c.mine.id;
            pin.root.active=true;pin.root.setPosition(x,y);
            const key=v.id+':'+(v.id===this.selected);
            if(pin.id===key)continue;
            pin.id=key;this.art.show(pin.house,skinKey(p.preview?.skin||0,coopTier(p.level)));
            const g=pin.sign;g.clear();
            if(v.id===this.selected) {
                g.lineWidth=4;g.strokeColor=hexColor('#ffed73');g.ellipse(0,2,94,48);g.stroke();
            }
            if(this.c.mine.tracks?.includes(v.id)){
                // A paw-print seal follows the intruder, even across map pages.
                g.fillColor=hexColor('#7c2d1b');g.circle(-64,62,25);g.fill();
                g.strokeColor=hexColor('#ffcf6b');g.lineWidth=3;g.circle(-64,62,25);g.stroke();
                g.fillColor=hexColor('#ffe6a3');g.ellipse(-64,57,10,7);g.fill();
                for(const dx of [-10,0,10]){g.circle(-64+dx,dx?68:73,4);g.fill();}
            }
            panel(g,-94,-94,188,60,own?'#20654c':v.trap?'#783e2a':'#44352a');
            pin.name.string=(this.s.album.friends.includes(v.id)?'★ ':'')+v.name+(own&&this.c.online?' · 我家':'');
            const status=own?(v.trap?'已设防':'未设防'):mapState(this.c,v);
            pin.state.string=`${v.hens} 只鸡  ·  ${this.stale?'待同步':v.aid&&status==='未设防'?'援卫驻防':status}`;
            if(v.champion)crown(g,0,80,.95);
            if(v.aid&&!this.stale){
                g.fillColor=hexColor('#244962');g.circle(67,59,22);g.fill();
                g.strokeColor=hexColor('#ffd578');g.lineWidth=3;g.circle(67,59,22);g.stroke();
                g.fillColor=hexColor('#ffe19b');g.moveTo(56,68);g.lineTo(78,68);g.lineTo(76,53);g.lineTo(67,46);g.lineTo(58,53);g.close();g.fill();
            }
            const item=p.preview?.decor?.find(id=>id&&design(id)>=4);
            if(item)paintPart(g,item,65,3,.54);
        }
        for(let i=count;i<this.pins.length;i++)this.pins[i].root.active=false;
    }
    private enter(p:Plot) {
        this.selected=p.yard.id;this.visit.active=true;this.terrain.active=false;
        const y=p.yard,own=y.id===this.c.mine.id,pic=p.preview,risk=odds(y.trap),bag=this.s.album.bag;
        const sender=this.rows.find(p=>p.yard.id===y.aid?.from)?.yard;
        const mine=this.c.mine,liked=mine.visited.includes('like:'+y.id),sent=mine.visited.includes('aid');
        const available=!this.stale&&(!this.c.online||this.c.online.socialVersion===1);
        this.help.node.parent!.active=available;
        this.like.node.active=this.send.node.active=!own;
        this.like.updateText(`${liked?'已赞':'点赞'}  ·  ${y.likes||0}`);this.like.updateBg(liked?muted:green);
        this.send.updateText(y.aid?.from===mine.id?'我正在驻防':y.aid?'已有援卫':sent?'今日已派出':'派援卫  ·  免费');
        this.send.updateBg(y.aid||sent?muted:green);
        this.art.show(this.help,y.aid?guardFrame(GUARD_KEYS[y.aid.kind],y.aid.level):'yard/card_trap');
        this.support.node.setPosition(own?0:-194,0);
        this.support.string=(y.aid?`${sender?.id===mine.id?'我家':sender?.name||'邻居'}援卫 Lv.${y.aid.level} · 守到零点`:'暂无援卫  ·  可增派一名巡逻哨')+
            (own?`     |     本周 ${y.likes||0} 赞   ·   守住 ${y.stops||0} 次`:'');
        this.regalia.active=!!y.champion;
        this.title.string=(y.champion?'擂主 · ':'')+(own?'我的庄园':y.name);
        this.stats.string=pic?`农场 Lv.${p.level}  ·  ${pic.birds} 只鸡\n${pic.guards.length} 位护卫  ·  ${pic.decor?.filter(Boolean).length||0} 件布置`:'尚未同步庄园\n仅展示默认鸡舍';
        const helping=!this.stale&&y.aid?.from===mine.id;
        const defense=this.stale?'待同步':y.aid?(y.trap?'双重设防':'援卫驻防'):y.trap?'已设防':'未设防';
        this.detail.string=`邻里鸡栏  ${y.hens} 只  ·  ${defense}\n`+
            (own?`库存 ${this.c.mine.rice} 米`:helping?'今天已支援，不能潜入':y.hens<=1||y.losses>=2?'保护中 · 仍可拜访':this.c.mine.visited.includes(y.id)?'今日已偷过':`潜入 15 秒  ·  失手赔 ${risk.cost} 米`);
        this.art.show(this.photo,'weather/'+(pic?.chapter?'chapter_'+pic.chapter:'sunny'));
        this.art.show(this.house,skinKey(pic?.skin||0,coopTier(p.level)));
        for(const sc of this.scenes){sc.node.active=!!pic?.scene;if(pic?.scene)this.art.show(sc,'yard/scenery_'+pic.scene);}
        this.guards.forEach((g,i)=>{
            const row=pic?.guards[i];g.node.active=!!row;if(!row)return;
            const [kind,x,y,level]=row;g.node.setPosition(-160+.71*x,.71*y);this.art.show(g,guardFrame(GUARD_KEYS[kind],level));
        });
        this.hens.forEach((h,i)=>{
            h.node.active=i<(pic?.birds||0);if(!h.node.active)return;
            this.art.show(h,i%3?'yard/hen_common':'yard/chick_common');
        });
        const trialLocked=!own&&!this.c.online&&firstSocialLocked(this.s.wave,!!bag.steal,!!trialLeft(this.s.album),openingSeconds(this.s));
        this.choices[0].node.active=!trialLocked;
        this.choices[0].updateBg(helping?muted:red);
        this.choices[0].updateText(helping?'驻防中 · 暂停潜入':own?`布置逮贼卡  ×${bag.trap}`:`偷鸡  ·  ${bag.steal?'持卡 '+bag.steal:(!this.c.online&&trialLeft(this.s.album))?'体验 1 次':'无卡'}`);
        this.choices[1].updateText(own?'接鸡回家':`拜访送米  ·  持卡 ${bag.gift}`);
        const revenge=!!this.c.mine.tracks?.includes(y.id);
        this.choices[2].node.active=!own && (revenge||!!this.c.online);
        this.choices[2].updateText(revenge?'追踪反击':this.s.album.friends.includes(y.id)?'取消好友':'加为好友');
        this.message(trialLocked
            ? `电脑练习场   ·   游玩满 10 分钟后开放首访体验   ·   先守住前几波`
            : (this.c.online?(own?'我的庄园':'邻居最近同步的庄园'):'电脑练习场')+'   ·   '+watchLabel(y.watch)+'   ·   只影响邻里鸡栏，主农场安全'+
                (!own&&!this.c.online&&!bag.steal&&trialLeft(this.s.album)?'   ·   体验卡可用 1 次':''));
        this.caseSecond=-1;this.lastFrame=-1;this.update();
    }
    celebrateLike(){this.likedAt=Date.now();}
    private showIncident(){
        const y=this.rows.find(p=>p.yard.id===this.selected)?.yard;
        const e=this.c.mine.incidents?.find(row=>row.thief===this.selected);
        this.caseFile.active=!!e && !!y;
        if(!e||!y)return;
        const left=this.c.fresh(y.id),active=this.c.mine.tracks?.includes(y.id);
        const clock=(n:number)=>('0'+Math.floor(n/60)).slice(-2)+':'+('0'+n%60).slice(-2);
        const time=clock(Math.floor((e.at+8*3600)%86400/60));
        const note=!active?'已追捕 · 结果见成长足迹':left?`趁热追捕 +15% · 剩 ${clock(left)}`:'普通反击 · 北京时间零点截止';
        this.caseNote.string=`${time}  偷走 1 只鸡  ·  ${e.trap?'突破逮贼卡':e.aid?'绕过援卫':'未设防'}\n${note}`;
        this.film.node.active=!!e.trail||!this.c.online;
        this.film.updateText(e.trail?'查看路线回放':'查看电脑推演');
        if(active)this.choices[2].updateText(`追捕 · 胜率 ${odds(y.trap,true,left>0).chance}%`);
    }
    private choose(i:number) {
        if(this.c.busy)return;
        const p=this.rows.find(r=>r.yard.id===this.selected);if(!p)return;
        const v=p.yard;
        if(v.id===this.c.mine.id)return this.quote(i?'take':'trap');
        if(i<2)return this.quote(i?'gift':'steal',v);
        if(this.c.mine.tracks?.includes(v.id))return this.quote('revenge',v);
        const ids=this.s.album.friends,idx=ids.indexOf(v.id);
        if(idx<0)ids.push(v.id);else ids.splice(idx,1);
        this.pins.forEach(pin=>pin.id='');this.enter(p);
        this.message(idx<0?'已加为好友，回地图点「找好友」可定位':'已取消好友');
    }
    update() {
        if(!this.open)return;
        const frame=Math.floor(Date.now()/100);if(frame===this.lastFrame)return;
        this.lastFrame=frame;const t=frame/10;
        if(!this.stale&&this.c.outdated&&!this.c.busy){this.show();this.message('已跨日，请同步全村');return;}
        if(this.hall.active)return;
        const pulse=(Date.now()-this.likedAt)/850;
        this.heart.node.active=pulse>=0&&pulse<1;
        if(this.heart.node.active){this.heart.node.setPosition(-113+12*Math.sin(pulse*6),-158+86*pulse);this.heart.node.setScale(1-pulse*.52,1-pulse*.52,1);}
        if(!this.visit.active) {
            if(Date.now()>this.noticeUntil)this.hint.node.active=false;
            this.pins.forEach((p,i)=>{if(p.root.active)p.hen.node.setPosition(-66+6*Math.sin(t+i),-8+Math.abs(3*Math.sin(t*3+i)));});return;
        }
        const second=Math.floor(t);
        if(second!==this.caseSecond){this.caseSecond=second;this.showIncident();}
        this.hens.forEach((h,i)=>{if(h.node.active)h.node.setPosition(-380+i*44+8*Math.sin(t+i),-55+19*Math.cos(i*7+t*.5));});
        const row=this.rows.find(p=>p.yard.id===this.selected);
        const decor=row?.preview?.decor;
        this.garden.clear();if(!decor && !row?.preview?.memorial)return;
        if(decor)for(let l=0;l<3;l++)paintDecorLayer(this.garden,decor,l,t,0,false,.71,-160);
        if(row?.preview?.memorial)paintFestivalMemorial(this.garden,t,0,false,.71,-160);
    }
}
