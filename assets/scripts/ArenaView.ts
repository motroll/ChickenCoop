import { BlockInputEvents, Graphics, Label, Node, Sprite } from 'cc';
import { ArenaPick, ArenaReport, ArenaRow, arenaBlock, preparePick } from './Arena';
import { TALENTS } from './Workshop';
import { MUTANTS } from './Adventure';
import { nameAt } from './FarmLife';
import { TACTICS } from './Cockfight';
import { SKILLS } from './CockKit';
import { board, paintSign } from './FarmBoard';
import { BREEDS } from './Growth';
import { GuardArt } from './GuardArt';
import { meter } from './MarketArt';
import { Sfx } from './Sfx';
import { UIButton, uiButton, uiLabel, uiNode, reveal } from './UIKit';
import { hexColor, rgba } from './Utils';
import { VillageClient } from './VillageClient';

// The same ruby, five feather tips and blue sash mark the champion in the village and arena.
export function crown(g:Graphics,x:number,y:number,scale=1){
    const path=(points:number[][],color:string)=>{
        points.forEach(([u,v],i)=>i?g.lineTo(x+u*scale,y+v*scale):g.moveTo(x+u*scale,y+v*scale));
        g.close();g.fillColor=hexColor(color);g.fill();g.strokeColor=hexColor('#552a15');g.lineWidth=2*scale;g.stroke();
    };
    path([[-18,0],[-32,-9],[-20,-10],[-20,-19],[0,-7],[20,-19],[20,-10],[32,-9],[18,0]],'#2d89bc');
    path([[-18,-5],[-24,16],[-13,7],[-12,20],[-6,10],[0,25],[6,10],[12,20],[13,7],[24,16],[18,-5]],'#ffcb43');
    path([[-18,-5],[-18,2],[18,2],[18,-5]],'#ffed92');
    path([[0,-6],[-6,2],[0,11],[6,2]],'#ee3c31');
}
const cream='#ffe8ae',ink='#532d19',green='#256953',blue='#346281',rust='#964421';
function text(n:Node,s:string,x:number,y:number,size=17,color=cream){
    const l=uiLabel(n,s,size,color,true);l.node.setPosition(x,y);l.lineHeight=size+6;return l;
}
function button(n:Node,k:string,s:string,x:number,y:number,w:number,fn:()=>void,c=green,h=44){
    const b=uiButton(n,'Arena'+k,w,h,s,c,fn,paintSign);b.node.setPosition(x,y);b.label.fontSize=16;return b;
}
function plaque(n:Node,x:number,y:number,w:number,h:number){
    const g=uiNode('Trim',n).addComponent(Graphics);
    for(const [a,c] of [[0,'#301d13'],[3,'#cb9955'],[5,'#103629']] as const){
        g.fillColor=hexColor(c);g.roundRect(x-w/2+a,y-h/2+a,w-a*2,h-a*2,13-a);g.fill();
    }
}
interface Row {node:Node;portrait:Sprite;badge:Node;name:Label;detail:Label;action:UIButton;}
export class ArenaView {
    private root:Node;
    private season:Label;private status:Label;private standing:Label;private deployed:Label;
    private portrait:Sprite;private badge:Node;private gear:Label;private rankBar:Graphics;
    private tabs:UIButton[]=[];private tactics:UIButton[]=[];private rows:Row[]=[];
    private post:UIButton;private sync:UIButton;private pageNo:Label;private empty:Label;
    private page=0;private tab=0;private pages=1;private attack=0;
    private rivals:ArenaRow[]=[];private logs:ArenaReport[]=[];
    private movie:Node;private actors:Sprite[]=[];private bars:Graphics[]=[];private crests:Node[]=[];
    private side:Label[]=[];private round:Label;private ending:Label;
    private report?:ArenaReport;private elapsed=0;private frame=-1;
    private draft?:ArenaPick;
    private editor:Node;private trainee:Label;private progress:Label;private choice:Sprite;
    private equipment:UIButton[]=[];private abilities:UIButton[]=[];
    get open(){return this.root.active;}
    constructor(parent:Node,private art:GuardArt,private client:VillageClient,private pending:()=>boolean){
        const n=this.root=uiNode('LiveArena',parent,1280,720);n.active=false;n.addComponent(BlockInputEvents);
        const dim=n.addComponent(Graphics);dim.fillColor=rgba('#081d19',.91);dim.rect(-640,-360,1280,720);dim.fill();
        const p=board(n,art,'ArenaBoard','oak',0,0,1176,668);
        text(p,'金羽擂台 · 真人赛',-379,283,26);
        this.season=text(p,'',30,283,17);
        this.sync=button(p,'Sync','同步',413,283,205,()=>void this.request(),blue);
        plaque(p,-336,47,392,372);
        this.standing=text(p,'',-336,199,18);
        this.rankBar=uiNode('Promotion',p).addComponent(Graphics);this.rankBar.node.setPosition(-336,173);
        this.portrait=art.sprite(p,'MyContender',94);this.portrait.node.setPosition(-456,103);
        this.badge=this.emblem(p,-456,149,.74);
        this.gear=text(p,'',-278,106,15);
        this.deployed=text(p,'',-336,37,15,'#a5e9c1');
        TACTICS.forEach((name,i)=>this.tactics.push(button(p,'Tactic'+i,name,-451+i*115,-12,109,()=>{
            if(client.busy)return;this.attack=i;this.paint();this.status.string='挑战使用当前战术 · 发布后也用于离线防守';
        })));
        button(p,'Roster','换鸡改装',-435,-77,143,()=>{
            if(client.busy||!this.draft){this.status.string=this.tip();return;}
            this.editor.active=true;this.paint();
        },blue,49);
        this.post=button(p,'Post','发布参赛阵容',-260,-77,187,()=>void this.request('post'),rust,49);
        ['真人榜','复仇','战报'].forEach((v,i)=>this.tabs.push(button(p,'Tab'+i,v,-6+i*212,206,193,()=>{
            if(client.busy)return;this.tab=i;this.page=0;this.paint();this.status.string=this.tip();
        })));
        this.empty=text(p,'',207,40,18);
        for(let i=0;i<4;i++){
            const node=uiNode('Rival'+i,p,639,68);node.setPosition(206,134-i*75);
            plaque(node,0,0,640,70);
            const portrait=art.sprite(node,'Contender',56);portrait.node.setPosition(-277,0);
            const badge=this.emblem(node,-276,20,.55);
            const name=text(node,'',-117,0,17),detail=text(node,'',80,0,16,'#b7e3c7');
            const action=button(node,'Row'+i,'挑战',233,0,141,()=>this.choose(i),rust,43);
            this.rows.push({node,portrait,badge,name,detail,action});
        }
        button(p,'Prev','上一页',26,-179,149,()=>this.turn(-1),blue);
        this.pageNo=text(p,'',206,-179,18,ink);
        button(p,'Next','下一页',388,-179,149,()=>this.turn(1),blue);
        button(p,'Back','返回电脑联赛备战室',-337,-202,320,()=>{if(!client.busy)n.active=false;},green,50);
        this.status=text(p,'',0,-268,17,ink);
        const editor=this.editor=uiNode('ArenaRoster',n,1280,720);editor.active=false;editor.addComponent(BlockInputEvents);
        const bg=editor.addComponent(Graphics);bg.fillColor=rgba('#091b19',.91);bg.rect(-640,-360,1280,720);bg.fill();
        const book=board(editor,art,'RosterBook','oak',0,0,924,578);
        text(book,'真人赛 · 我的名册',0,242,24);
        this.choice=art.sprite(book,'SelectedHen',111);this.choice.node.setPosition(-182,133);
        this.trainee=text(book,'',65,137,18);
        for(const d of [-1,1])button(book,d<0?'PrevBird':'NextBird',d<0?'上一只':'下一只',d*340,133,126,()=>{
            const birds=client.online.arena.inventory.birds,idx=birds.findIndex(b=>b.id===this.draft.bird);
            this.draft.bird=birds[(idx+d+birds.length)%birds.length].id;this.paint();
        });
        text(book,'装备 · 点击穿脱',0,55,16);
        text(book,'技能 · 最多选择两项',0,-30,16);
        for(let i=0;i<4;i++){
            const x=-282+i*188;
            this.equipment.push(button(book,'Part'+i,'',x,13,177,()=>{
                const parts=this.draft.parts;parts[i]=parts[i]?'':client.online.arena.inventory.parts[i].id;this.paint();
            }));
            this.abilities.push(button(book,'Skill'+i,'',x,-72,177,()=>{
                if(!client.online.arena.inventory.skills.includes(i))return;
                const skills=this.draft.skills,idx=skills.indexOf(i);
                if(idx>=0)skills.splice(idx,1);else if(skills.length<2)skills.push(i);
                else {this.progress.string='已选两项技能，先点亮起的技能卸下，再选新技能';return;}
                this.paint();
            }));
        }
        this.progress=text(book,'',0,-116,16);
        button(book,'Apply','完成选择 · 返回后发布',0,-213,340,()=>{editor.active=false;this.status.string='已选好备战阵容，发布后才会替换当前守擂阵容';},rust,50);
        const m=this.movie=uiNode('ArenaFilm',n,1280,720);m.active=false;m.addComponent(BlockInputEvents);
        const shade=m.addComponent(Graphics);shade.fillColor=rgba('#091b19',.91);shade.rect(-640,-360,1280,720);shade.fill();
        const ring=board(m,art,'Duel','oak',0,0,882,517);
        this.round=text(ring,'',0,216,23);this.ending=text(ring,'',0,-83,20);
        for(const i of [0,1]){
            const x=i?196:-196;
            this.side.push(text(ring,'',x,141,18));
            const bird=art.sprite(ring,'Contender'+i,145);bird.node.setScale(i?-1:1,1,1);this.actors.push(bird);
            this.crests.push(this.emblem(ring,x,83,.94));
            const g=uiNode('Life'+i,ring).addComponent(Graphics);g.node.setPosition(x,-48);this.bars.push(g);
        }
        text(ring,'VS',0,36,33);
        button(ring,'Skip','查看结果',-122,-184,196,()=>this.elapsed=100,blue);
        button(ring,'Return','返回擂台',123,-184,196,()=>{m.active=false;this.report=undefined;});
    }
    private emblem(n:Node,x:number,y:number,k:number){
        const node=uiNode('GoldPlume',n);node.setPosition(x,y);crown(node.addComponent(Graphics),0,0,k);return node;
    }
    show(attack:number){
        if(this.open||this.client.busy)return;
        this.draft=undefined;this.attack=attack;this.tab=this.page=0;
        this.root.active=true;reveal(this.root);this.paint();this.status.string=this.tip();
        if(this.client.online&&!this.pending())void this.request();
    }
    private tip(){
        if(this.pending())return '上次操作尚未确认，点右上角重连核对';
        if(!this.client.online)return '连接真人村庄后可发布阵容 · 进攻和复仇每天共 5 次';
        if(!this.client.online.arena?.inventory)return '当前村庄服务不支持真人赛，请升级后重连';
        return ['真人赛只用参赛名册 · 进攻胜 +25，守胜 +8 · 赛季冠军获永久金羽王冠',
            '守擂落败可复仇一次 · 同一对手每天限一次，复仇不再触发复仇',
            '最近 8 场 · 回放还原交手时的阵容和血量，不重复结算'][this.tab];
    }
    private turn(d:number){if(this.client.busy)return;this.page=(this.page+d+this.pages)%this.pages;this.paint();}
    private choose(i:number){
        if(this.client.busy)return;
        const k=this.page*4+i;
        if(this.tab===2)return this.play(this.logs[k]);
        const row=this.rivals[k];if(!row||row.id===this.client.mine.id)return;
        const why=arenaBlock(this.client.online!.arena!,row.id,this.tab===1);
        if(why){this.status.string=why;return;}
        void this.request('fight',row);
    }
    private async request(mode?:'post'|'fight',row?:ArenaRow){
        const c=this.client;if(c.busy)return;
        if(mode&&this.pending()){this.status.string='请先重连核对上次结果';return;}
        if(mode==='post'&&!this.draft){this.status.string=this.tip();return;}
        const old=c.online,retrying=this.pending();this.status.string=mode?'正在结算…':'正在同步村庄…';
        const result=mode?await c.compete(this.attack,mode==='post'?this.draft:undefined,row,this.tab===1):await c.connect();
        if(!this.root.isValid||!this.open)return;
        const live=c.online;
        if(old!==live && live?.arena?.inventory){
            const b=live.arena;
            this.draft=preparePick(b.inventory,mode==='fight'?this.draft:b.self?.pick);
        }
        this.paint();
        this.status.string=mode||old===live||this.pending()||retrying?result:this.tip();
        if(mode==='fight'&&old!==live&&live?.result?.ok){
            const report=live.arena?.self?.reports?.[0];if(report&&!report.home&&report.rival===row?.id)this.play(report);
        }
    }
    private paint(){
        const c=this.client,b=c.online?.arena?.inventory?c.online.arena:undefined,me=b?.rows.find(r=>r.id===c.mine.id);
        this.sync.updateText(this.pending()?'重连核对':c.online?'刷新赛况':'连接真人村庄');
        this.season.string=b?`第 ${b.season} 赛季  ·  剩 ${b.ends-c.mine.day} 天  ·  今日可战 ${b.remaining} 次`:'28 天赛季 · 离线守擂';
        this.standing.string=me?`${me.tier}  ${me.points} 分  ·  ${me.next?'晋级还差 '+(me.next-me.points)+' 分':'最高段位'}  ·  第 ${b!.rows.indexOf(me)+1} 名`:'我的参赛鸡 · 未发布';
        meter(this.rankBar,me?me.points/(me.next||me.points):0,312,'#ffba41');
        const inv=b?.inventory,def=b?.self?.entry;
        if(inv&&!this.draft)this.draft=preparePick(inv,b.self?.pick);
        const pick=this.draft,e=inv?.birds.find(v=>v.id===pick?.bird);
        this.portrait.node.active=!!e;this.badge.active=!!c.online&&!!c.mine.champion;
        this.gear.string=inv?'请选择参赛鸡':'连接村庄获取真人名册';
        if(e){
            this.art.show(this.portrait,'yard/hen_'+e.breed);
            const name=`${nameAt(e.callSign)} · ${BREEDS[e.breed].name}`,traits=TALENTS[e.talent][0]+(e.mutation?' · '+MUTANTS[e.mutation][0]:'');
            this.gear.string=`${name} · 训练 ${inv.training}\n`+pick.parts.map((id,i)=>'冠爪甲靴'[i]+(id?['','普','精','传'][inv.parts[i].grade]:'—')).join('  ')+'\n'+
                (pick.skills.map(i=>SKILLS[i].name).join(' · ')||'未带技能');
            if(this.editor.active){
                this.art.show(this.choice,'yard/hen_'+e.breed);
                this.trainee.string=`${name} · ${inv.birds.indexOf(e)+1}/${inv.birds.length}\n${traits} · 亲密 ${e.love}`;
                this.progress.string=`训练 ${inv.training}/40 · 次日起每日回村 +1，出战 +1 · 5 / 15 / 30 点解锁新鸡`;
                this.equipment.forEach((v,i)=>{
                    v.updateText('冠爪甲靴'[i]+' · '+['','普通','精良','传说'][inv.parts[i].grade]+(pick.parts[i]?' 已穿':' 穿上'));
                    v.updateBg(pick.parts[i]?rust:green);
                    const skill=this.abilities[i],owned=inv.skills.includes(i),on=pick.skills.includes(i);
                    skill.updateText(SKILLS[i].name+(owned?(on?' · 已选':''):` · 训练 ${i===2?2:10}`));
                    skill.updateBg(!owned?'#63584a':on?rust:green);
                });
            }
        }
        this.deployed.string=def?`已出战：${nameAt(def.callSign)} · 守擂${TACTICS[def.tactic]} · 战力 ${me?.power}`:'发布后离线守擂，持续到赛季结束';
        this.post.updateText(def?(b.self.training<inv?.training?'发布训练成果':'更新参赛阵容'):'发布参赛阵容');this.post.updateBg(b&&e?rust:'#63584a');
        this.tactics.forEach((t,i)=>t.updateBg(i===this.attack?rust:green));
        const claims=b?.self?.claims||[];
        this.tabs[1].updateText('复仇'+(claims.length?` · ${claims.length}`:''));
        this.tabs.forEach((v,i)=>v.updateBg(this.tab===i?rust:green));
        this.rivals=(b?.rows||[]).filter(r=>this.tab!==1||claims.includes(r.id));this.logs=b?.self?.reports||[];
        const count=this.tab===2?this.logs.length:this.rivals.length;
        this.pages=Math.max(1,Math.ceil(count/4));this.page=Math.min(this.page,this.pages-1);
        this.pageNo.string=`${this.page+1} / ${this.pages}`;
        this.empty.string=count?'':!b?'请先连接真人村庄':['还没有人参赛，发布阵容抢先守擂','暂无待复仇的对手','还没有战报'][this.tab];
        this.rows.forEach((v,i)=>{
            const k=this.page*4+i;v.node.active=k<count;if(!v.node.active)return;
            const record=this.tab===2?this.logs[k]:undefined;
            const y=record?b!.rows.find(r=>r.id===record.rival)!:this.rivals[k];
            v.badge.active=!!y?.champion;
            this.art.show(v.portrait,'yard/hen_'+(record?record.breeds[record.home?0:1]:y.breed));
            if(record){
                v.name.string=`${record.home?'守擂':record.return?'复仇':'挑战'} · ${y?.name||record.rival}`;
                v.detail.string=`${record.won?'胜':'负'}  +${record.gain} 分`;v.action.updateText('看回放');v.action.updateBg(blue);
            }else{
                const own=y.id===c.mine.id,why=arenaBlock(b!,y.id,this.tab===1);
                v.name.string=`${b!.rows.indexOf(y)+1}  ${own?'我家':y.name} · ${y.tier}`;
                v.detail.string=`${y.points} 分 · 战力 ${y.power}`;
                v.action.updateText(own?'我的阵容':!def?'先发布':!b!.remaining?'次数用尽':why?'今日已战':this.tab?'复仇':'挑战');
                v.action.updateBg(own||why?'#625847':this.tab?rust:blue);
            }
        });
    }
    private play(report?:ArenaReport){
        if(!report)return;
        this.movie.active=true;this.frame=-1;this.elapsed=0;this.report=report;
        const opponent=this.client.online?.arena?.rows.find(r=>r.id===report.rival);
        for(const i of [0,1]){
            const home=Number(report.home)===i;
            this.art.show(this.actors[i],'yard/hen_'+report.breeds[i]);
            this.side[i].string=(home?'我家':opponent?.name||report.rival)+' · '+nameAt(report.names[i])+' · '+TACTICS[report.tactics[i]];
            this.crests[i].active=!!(home?this.client.mine.champion:opponent?.champion);
        }
        this.update(0);
    }
    update(dt:number){
        const r=this.report;if(!r)return;
        this.elapsed+=dt;const t=this.elapsed/.36,index=Math.min(Math.floor(t),r.frames.length-1);
        const done=index===r.frames.length-1;
        const leap=done?0:Math.sin((t-index)*Math.PI);
        for(const i of [0,1]){
            const x=(i?1:-1)*(196-65*leap);
            this.actors[i].node.setPosition(x,30+14*leap);this.crests[i].setPosition(x+(i?-32:32),82+14*leap);
        }
        if(index===this.frame)return;
        this.frame=index;this.round.string=`${r.return?'复仇战':'真人挑战'} · 第 ${index} 回合`;
        const hp=r.frames[index];
        for(const i of [0,1])meter(this.bars[i],hp[i]/r.frames[0][i],280,i===Number(r.home)?'#64d990':'#ff825d');
        this.ending.string=done?`${r.won?'获胜':'落败'} · 本场 +${r.gain} 分`:`${hp[0]}     ·     ${hp[1]}`;
        if(done&&r.won)Sfx.playTriumph();else if(index)Sfx.playWeaselHit();
    }
}
