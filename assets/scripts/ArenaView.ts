import { isPrefabNode, PrefabUI, placeRuntime, runtimeGraphics } from './PrefabUI';
import { farmIcon, PART_ICONS, qualityFrame, SKILL_ICONS } from './FarmIcons';
import { HenOutfit } from './HenOutfit';
import { BlockInputEvents, Graphics, Label, Node, Sprite } from 'cc';
import { ArenaPick, ArenaReport, ArenaRow, arenaBlock, preparePick } from './Arena';
import { TALENTS } from './Workshop';
import { MUTANTS } from './Adventure';
import { TRAITS } from './Orchard';
import { nameAt } from './FarmLife';
import { TACTICS } from './Cockfight';
import { SKILLS } from './CockKit';
import { board, paintSign } from './FarmBoard';
import { BREEDS } from './Growth';
import { GuardArt } from './GuardArt';
import { meter } from './MarketArt';
import { Sfx } from './Sfx';
import { UIButton, gameButton, gameLabel, uiNode, reveal, UI, ACTION, TypeSize, shortText, panelStyle } from './UIKit';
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
const {font:F,color:C}=UI;
const {primary:rust,secondary:green,info:blue}=ACTION;
const ink=C.ink;
function text(n:Node,s:string,x:number,y:number,size:TypeSize=F.body,color:string=C.text){
    const key=`Text_${Math.round(x*10)}_${Math.round(y*10)}_${size}`;
    const cursors=(text as any)._cursors||((text as any)._cursors=new WeakMap<Node,Map<string,number>>());
    const map=cursors.get(n)||new Map<string,number>();
    const index=map.get(key)||0;map.set(key,index+1);cursors.set(n,map);
    const authored=n.children.filter(child=>child.name===key)[index];
    const l=authored?.getComponent(Label)||gameLabel(n,s,size,color);
    l.string=s;
    if (!isPrefabNode(l.node)) {
        l.fontSize=size;l.lineHeight=size+5;l.color=hexColor(color);l.isBold=true;
        l.enableOutline=color!==ink;l.outlineWidth=2;l.outlineColor=hexColor('#2b1c12');
    }
    placeRuntime(l.node,x,y);
    return l;
}
function button(n:Node,k:string,s:string,x:number,y:number,w:number,fn:()=>void,role:keyof typeof ACTION='secondary',large=false){
    const b=gameButton(n,'Arena'+k,w,s,role,fn,paintSign,large);placeRuntime(b.node,x,y);return b;
}
function plaque(n:Node,x:number,y:number,w:number,h:number){
    const trim=uiNode('Trim',n);
    const g=trim.getComponent(Graphics)||trim.addComponent(Graphics);
    for(const [a,c] of [[0,C.ink],[3,C.rim],[5,C.deep]] as const){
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
    private frames:((grade:number)=>void)[]=[];
    private checks:Node[]=[];
    private check(parent:Node){
        const node=uiNode('Equipped',parent);placeRuntime(node,64,0);
        const g=runtimeGraphics(node);g.clear();g.lineWidth=4;g.strokeColor=hexColor(C.gold);
        g.moveTo(-8,0);g.lineTo(-2,-6);g.lineTo(9,8);g.stroke();
        return node;
    }
    private preview:HenOutfit;
    private outfit:HenOutfit;
    private slot=0;
    private partInfo:Label;private partAction:UIButton;private skillHint:Label;
    private equipment:UIButton[]=[];private abilities:UIButton[]=[];
    get open(){return this.root.active;}
    constructor(parent:Node,private art:GuardArt,private client:VillageClient,private pending:()=>boolean){
        const n=this.root=PrefabUI.mount(parent,'Arena',1280,720); n.name='LiveArena';n.active=false;
        if(!n.getComponent(BlockInputEvents))n.addComponent(BlockInputEvents);
        const dim=n.getChildByName('Scrim')?.getComponent(Graphics);
        if(dim){dim.clear();dim.fillColor=rgba(C.base, panelStyle().scrimAlpha);dim.rect(-640,-360,1280,720);dim.fill();}
        const p=board(n,art,'ArenaBoard','oak',0,0,1200,680);
        text(p,'金羽擂台',-400,272,F.title);
        this.season=text(p,'',0,272,F.body,C.sub);
        this.sync=button(p,'Sync','同步',416,272,192,()=>void this.request(),'info');
        plaque(p,-328,32,416,384);
        this.standing=text(p,'',-328,192,F.note,C.gold);
        const promotion=uiNode('Promotion',p);this.rankBar=promotion.getComponent(Graphics)||promotion.addComponent(Graphics);placeRuntime(promotion,-328,168);
        this.portrait=art.sprite(p,'MyContender',104);placeRuntime(this.portrait.node,-464,96);
        this.outfit=new HenOutfit(this.portrait,104);
        this.badge=this.emblem(p,-496,136,.62);
        this.gear=text(p,'',-272,104,F.note);
        this.deployed=text(p,'',-328,24,F.note,C.sub);
        TACTICS.forEach((name,i)=>this.tactics.push(button(p,'Tactic'+i,name,-456+i*128,-32,120,()=>{
            if(client.busy)return;this.attack=i;this.paint();this.status.string='挑战使用当前战术 · 发布后也用于离线防守';
        })));
        button(p,'Roster','换鸡改装',-432,-104,160,()=>{
            if(client.busy||!this.draft){this.status.string=this.tip();return;}
            this.editor.active=true;this.paint();
        },'secondary',true);
        this.post=button(p,'Post','发布阵容',-240,-104,208,()=>void this.request('post'),'primary',true);
        ['真人榜','复仇','战报'].forEach((v,i)=>this.tabs.push(button(p,'Tab'+i,v,i*216,200,208,()=>{
            if(client.busy)return;this.tab=i;this.page=0;this.paint();this.status.string=this.tip();
        },'info')));
        this.empty=text(p,'',216,40,F.body);
        for(let i=0;i<4;i++){
            const node=uiNode('Rival'+i,p,640,72);placeRuntime(node,216,128-i*80);
            plaque(node,0,0,640,72);
            const portrait=art.sprite(node,'Contender',56);placeRuntime(portrait.node,-272,0);
            const badge=this.emblem(node,-272,0,.55);
            const name=text(node,'',-120,0,F.note),detail=text(node,'',72,0,F.note,C.sub);
            const action=button(node,'Row'+i,'挑战',232,0,144,()=>this.choose(i),'primary');
            this.rows.push({node,portrait,badge,name,detail,action});
        }
        button(p,'Prev','上一页',8,-208,160,()=>this.turn(-1),'info');
        this.pageNo=text(p,'',216,-208,F.body,ink);
        button(p,'Next','下一页',424,-208,160,()=>this.turn(1),'info');
        button(p,'Back','返回备战室',-328,-208,248,()=>{if(!client.busy)n.active=false;});
        this.status=text(p,'',0,-264,F.note,ink);
        const editor=this.editor=uiNode('ArenaRoster',n,1280,720);editor.active=false;
        if(!editor.getComponent(BlockInputEvents))editor.addComponent(BlockInputEvents);
        const editorShade=editor.getChildByName('Scrim')?.getComponent(Graphics);
        if(editorShade){editorShade.clear();editorShade.fillColor=rgba(C.base, panelStyle().scrimAlpha);editorShade.rect(-640,-360,1280,720);editorShade.fill();}
        const book=board(editor,art,'RosterBook','oak',0,0,1120,672);
        text(book,'真人参赛名册',-304,272,F.title);
        this.progress=text(book,'',224,272,F.note,C.sub);
        text(book,'装备部位',-400,184,F.section,C.gold);
        this.choice=art.sprite(book,'SelectedHen',208);placeRuntime(this.choice.node,-144,96);
        this.preview=new HenOutfit(this.choice,208);
        this.trainee=text(book,'',232,152,F.body);
        this.partInfo=text(book,'',128,40,F.body,C.gold);
        this.partAction=button(book,'Equip','穿上',392,40,152,()=>{
            const parts=this.draft.parts,i=this.slot;
            parts[i]=parts[i]?'':client.online.arena.inventory.parts[i].id;this.paint();
        },'primary');
        for(let i=0;i<4;i++){
            this.equipment.push(button(book,'Part'+i,'',-400,120-i*72,184,()=>{this.slot=i;this.paint();},'info',true));
            this.abilities.push(button(book,'Skill'+i,'',-192+i*192,-112,184,()=>{
                const skill=SKILLS[i];
                if(!client.online.arena.inventory.skills.includes(i)){
                    this.skillHint.string=`训练达到 ${i===2?2:10} 点解锁${skill.name}`;return;
                }
                const skills=this.draft.skills,idx=skills.indexOf(i);
                if(idx>=0)skills.splice(idx,1);else if(skills.length<2)skills.push(i);
                else {this.skillHint.string='已选两项，先点已选技能卸下';return;}
                this.paint();this.skillHint.string=`${skill.name} · ${skill.note}`;
            },'info',true));
        }
        this.equipment.forEach((part,i)=>{
            farmIcon(part.node,PART_ICONS[i],-56,0);
            this.frames.push(qualityFrame(part.node,-56,0));
            farmIcon(this.abilities[i].node,SKILL_ICONS[i],-64,0);
            placeRuntime(this.abilities[i].label.node,8,0);
        });
        this.checks=[...this.equipment,...this.abilities].map(b=>this.check(b.node));
        text(book,'技能' ,-232,-48,F.section,C.gold);
        this.skillHint=text(book,'',160,-48,F.note,C.sub);
        for(const d of [-1,1])button(book,d<0?'PrevBird':'NextBird',d<0?'上一只':'下一只',-400+(d+1)*96,-224,160,()=>{
            const birds=client.online.arena.inventory.birds,idx=birds.findIndex(b=>b.id===this.draft.bird);
            this.draft.bird=birds[(idx+d+birds.length)%birds.length].id;this.paint();
        },'info');
        text(book,'返回后发布生效',40,-224,F.note,ink);
        button(book,'Apply','完成选择',344,-224,240,()=>{editor.active=false;this.status.string='已选好备战阵容，发布后才会替换当前守擂阵容';},'primary',true);
        const m=this.movie=uiNode('ArenaFilm',n,1280,720);m.active=false;
        if(!m.getComponent(BlockInputEvents))m.addComponent(BlockInputEvents);
        const movieShade=m.getChildByName('Scrim')?.getComponent(Graphics);
        if(movieShade){movieShade.clear();movieShade.fillColor=rgba(C.base, panelStyle().scrimAlpha);movieShade.rect(-640,-360,1280,720);movieShade.fill();}
        const ring=board(m,art,'Duel','oak',0,0,1024,608);
        this.round=text(ring,'',0,248,F.title);this.ending=text(ring,'',0,-104,F.section);
        for(const i of [0,1]){
            const x=i?200:-200;
            this.side.push(text(ring,'',x,160,F.note));
            const bird=art.sprite(ring,'Contender'+i,144);bird.node.setScale(i?-1:1,1,1);this.actors.push(bird);
            this.crests.push(this.emblem(ring,x,88,.94));
            const life=uiNode('Life'+i,ring);const g=life.getComponent(Graphics)||life.addComponent(Graphics);placeRuntime(g.node,x,-56);this.bars.push(g);
        }
        text(ring,'VS',0,32,F.display,C.gold);
        button(ring,'Skip','查看结果',-144,-216,232,()=>this.elapsed=100,'info');
        button(ring,'Return','返回擂台',144,-216,232,()=>{m.active=false;this.report=undefined;});
    }
    private emblem(n:Node,x:number,y:number,k:number){
        const siblings=n.children.filter(child=>child.name==='GoldPlume');
        const cursors=(this as any)._emblemCursors||((this as any)._emblemCursors=new WeakMap<Node,number>());
        const index=cursors.get(n)||0;cursors.set(n,index+1);
        const node=siblings[index]||uiNode('GoldPlume',n);placeRuntime(node,x,y);
        const g=runtimeGraphics(node);g.clear();crown(g,0,0,k);return node;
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
        this.standing.string=me?`第 ${b.rows.indexOf(me)+1} 名 · ${me.tier} ${me.points}分 · ${me.next?'差'+(me.next-me.points)+'分晋级':'最高段位'}`:'我的参赛鸡 · 未发布';
        meter(this.rankBar,me?me.points/(me.next||me.points||1):0,328,C.gold);
        const inv=b?.inventory,def=b?.self?.entry;
        if(inv&&!this.draft)this.draft=preparePick(inv,b.self?.pick);
        const pick=this.draft,e=inv?.birds.find(v=>v.id===pick?.bird);
        this.portrait.node.active=!!e;this.badge.active=!!c.online&&!!c.mine.champion;
        this.gear.string=inv?'请选择参赛鸡':'连接村庄获取真人名册';
        if(e){
            this.art.show(this.portrait,'yard/hen_'+e.breed);
            const grades=inv.parts.map((p,i)=>pick.parts[i]===p.id?p.grade:0);
            this.outfit.wear(grades,e.breed,e.mutation);
            this.preview.wear(grades,e.breed,e.mutation);
            const personality=TRAITS[e.trait ?? -1] || '普通性格';
            const name=`${nameAt(e.callSign)} · ${personality} · ${BREEDS[e.breed].name}`,traits=TALENTS[e.talent][0]+(e.mutation?' · '+MUTANTS[e.mutation][0]:'');
            this.gear.string=`${name}\n训练 ${inv.training} · 装备 ${pick.parts.filter(Boolean).length}/4\n`+
                (pick.skills.map(i=>SKILLS[i].name).join(' · ')||'未带技能');
            if(this.editor.active){
                this.art.show(this.choice,'yard/hen_'+e.breed);
                this.trainee.string=`${name}   ${inv.birds.indexOf(e)+1}/${inv.birds.length}\n${traits} · 亲密 ${e.love}`;
                const next=[5,15,30].find(n=>n>inv.training);
                this.progress.string=`训练 ${inv.training}/40 · ${next ? '下只参赛鸡需 '+next+' 点' : '名册已集齐'}`;
                const slot=this.slot,grade=inv.parts[slot].grade;
                const bonus=(base:number)=>Math.round(base*[0,10,17,28][grade]/10);
                this.partInfo.string=['','普通','精良','传说'][grade]+' · '+[`力量 +${bonus(1)} · 斗志 +${bonus(3)}`,`力量 +${bonus(4)}`,`耐力 +${bonus(5)}`,`速度 +${bonus(3)}`][slot];
                this.partAction.updateText(pick.parts[slot]?'卸下':'穿上');
                this.partAction.updateBg(pick.parts[slot]?green:rust);
                this.skillHint.string=`已选 ${pick.skills.length}/2 · 点击切换技能`;
                this.equipment.forEach((v,i)=>{
                    v.updateText(['头冠','利爪','胸甲','战靴'][i]);
                    this.frames[i](inv.parts[i].grade);
                    v.updateBg(i===slot?green:blue);v.mark(i===slot);
                    const skill=this.abilities[i],owned=inv.skills.includes(i),on=pick.skills.includes(i);
                    skill.updateText(SKILLS[i].name+(owned?'':` ${i===2?2:10}点`));
                    this.checks[i].active=!!pick.parts[i];
                    this.checks[i+4].active=on;
                    skill.updateBg(!owned?blue:green);
                    skill.label.color=hexColor(on?C.gold:owned?C.text:C.sub);
                });
            }
        }
        this.deployed.string=def?`已出战：${nameAt(def.callSign)} · 守擂${TACTICS[def.tactic]} · 战力 ${me?.power}`:'发布后离线守擂，持续到赛季结束';
        this.post.updateText(def?(b.self.training<inv?.training?'发布训练成果':'更新参赛阵容'):'发布参赛阵容');this.post.updateBg(b&&e?rust:blue);
        this.tactics.forEach((t,i)=>{t.updateBg(i===this.attack?green:blue);t.mark(i===this.attack);});
        const claims=b?.self?.claims||[];
        this.tabs[1].updateText('复仇'+(claims.length?` · ${claims.length}`:''));
        this.tabs.forEach((v,i)=>{v.updateBg(this.tab===i?green:blue);v.mark(this.tab===i);});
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
                v.name.string=`${record.home?'守擂':record.return?'复仇':'挑战'} · ${shortText(y?.name||record.rival,7)}`;
                v.detail.string=`${record.won?'胜':'负'}  +${record.gain} 分`;v.action.updateText('看回放');v.action.updateBg(blue);
            }else{
                const own=y.id===c.mine.id,why=arenaBlock(b!,y.id,this.tab===1);
                v.name.string=`${b!.rows.indexOf(y)+1}  ${own?'我家':shortText(y.name,5)} · ${y.tier}`;
                v.detail.string=`${y.points} 分\n战力 ${y.power}`;
                v.action.updateText(own?'我的阵容':!def?'先发布':!b!.remaining?'次数用尽':why?'今日已战':this.tab?'复仇':'挑战');
                v.action.updateBg(own||why?blue:rust);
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
            this.side[i].string=(home?'我家':shortText(opponent?.name||report.rival,7))+' · '+nameAt(report.names[i])+' · '+TACTICS[report.tactics[i]];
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
        for(const i of [0,1])meter(this.bars[i],hp[i]/r.frames[0][i],280,i===Number(r.home)?C.success:C.danger);
        this.ending.string=done?`${r.won?'获胜':'落败'} · 本场 +${r.gain} 分`:`${hp[0]}     ·     ${hp[1]}`;
        if(done&&r.won)Sfx.playTriumph();else if(index)Sfx.playWeaselHit();
    }
}
