import { isPrefabNode, PrefabUI, placeRuntime, runtimeGraphics } from './PrefabUI';
import { Graphics, Label, Node, Sprite } from 'cc';
import { board, paintSign } from './FarmBoard';
import { GuardArt, guardFrame } from './GuardArt';
import { uiButton, UIButton, uiLabel, uiNode } from './UIKit';
import { CONFIG } from './Config';
import { hexColor, rgba, roundRect } from './Utils';
import { BREEDS } from './Growth';
import { LINES, TRAITS, plumage } from './Orchard';
import { MUTANTS } from './Adventure';
import { THEMES } from './HarvestPass';
import { Sfx } from './Sfx';
import { flockLeader } from './Teamwork';
import { starHen, responseText, nameAt, FRIENDS, VILLAGE, CAPTAINS, CARE, WISHES, companion, promiseText, nickname, nextName, affection, care, captain, service, appoint, ORDERS, RANKS, rankOf, LANDMARKS, district, prosperity } from './FarmLife';
import { paintLandmark } from './Landscapes';
import type { FarmSave } from './FarmSave';
import type { Sim } from './Sim';

const amber='#a25121',green='#20664c',blue='#315e78',gray='#545e56';
const levels=[FRIENDS,VILLAGE,CAPTAINS];
export class LifeView {
    readonly node:Node;
    private pages:Node[]=[];
    private tabs:UIButton[]=[];
    private portraits:Sprite[]=[];
    private names:Label[]=[];
    private lines:Label[]=[];
    private meters:Graphics[]=[];
    private steps:UIButton[][]=[[],[],[]];
    private careBtns:UIButton[]=[];
    private keeper:UIButton;
    private leader:UIButton;
    private story:Label;
    private diary:UIButton;
    private memories:Label;
    private reading=false;
    private promise:Label;
    private places:Label[]=[];
    private note:Label;
    private hearts:Graphics;
    private response=0;
    private liked=false;
    private page=0;
    private ids=[0,0,0];
    private exit:()=>void;
    constructor(parent:Node,private s:Sim,private save:FarmSave,private art:GuardArt) {
        const root=PrefabUI.mount(parent,'Life',1280,720);root.active=false;const n=this.node=root;const book=board(root,art,'LifeBook','oak',0,0,936,640);
        const text=(p:Node,x:number,y:number,v:string,size=16,color='#ffedc6')=>{
            const l=uiLabel(p,v,size,color,true);
            if (!isPrefabNode(l.node)) l.lineHeight=size+9;
            placeRuntime(l.node,x,y);
            return l;
        };
        const button=(p:Node,k:string,x:number,y:number,w:number,v:string,go:()=>void,color=green,h=44)=>{
            const b=uiButton(p,k,w,h,v,color,go,paintSign);placeRuntime(b.node,x,y);
            if (!isPrefabNode(b.label.node)) if (!isPrefabNode(b.label.node)) b.label.fontSize = 16;
            return b;
        };
        for (const [i,title] of ['鸡群伙伴','农场繁荣','护卫队长'].entries()) {
            this.tabs.push(button(book,'LifeTab_'+i,-318+i*161,253,152,title,()=>this.show(i)));
            const p=uiNode('LifePage_'+i,book);this.pages.push(p);
            if (i!==1) {
                const sprite=art.sprite(p,'LifePortrait_'+i,135);placeRuntime(sprite.node,-248,99);this.portraits[i]=sprite;
                for(const d of [-1,1])this.steps[i].push(button(p,`LifeStep_${i}_${d}`,-248+d*109,99,51,d<0?'‹':'›',()=>this.step(d),blue,55));
                for(const d of [-5,5])this.steps[i].push(button(p,`LifeJump_${i}_${d}`,-248+(d<0?-1:1)*62,0,115,d<0?'前 5 位':'后 5 位',()=>this.step(d),blue,37));
            }
            const cx=i===1?0:115;
            this.names[i]=text(p,cx,174,'',20,'#ffda84');
            this.lines[i]=text(p,cx,i===1?95:79,'',16,'#dcf5de');
            const meter=uiNode('Progress_'+i,p,416,12);placeRuntime(meter,cx,140);
            this.meters[i]=runtimeGraphics(meter);
        }
        const [birds,town,guards]=this.pages;
        const heartsNode = uiNode('HenHearts', birds, 300, 210);
        this.hearts = runtimeGraphics(heartsNode);
        this.promise=text(birds,119,-2,'',15,'#ffe099');
        this.story=text(birds,0,-51,'',16,'#ffe49b');
        CARE.forEach((label,k)=>this.careBtns.push(button(birds,'Care_'+k,(k-1)*215,-104,200,label,()=>{
            const c=this.hen(),gain=care(s,c,k);
            if (!gain) return;
            this.liked=c.trait===k;
            this.commit(`${nickname(c)}${this.liked?'开心地蹭了蹭你':'扑了扑翅膀'} · 亲密 +${gain}，已锁定防误卖`);
            this.response=1;
        })));
        this.memories=text(birds,0,-80,'',16,'#ffe6b0');
        this.diary=button(birds,'HenDiary',0,-230,192,'成长手记',()=>{
            this.reading=!this.reading;this.show(0);
        },amber);
        button(birds,'RenameHen',-216,-230,192,'换个小名',()=>{
            const c=this.hen();if(!c)return;
            c.callSign=nextName(c,s.chickens);this.commit(`现在叫它「${nickname(c)}」`);
        },blue);
        this.keeper=button(birds,'LifeBreeder',216,-230,192,'',()=>{
            const c=this.hen();if(!c || c.type!=='adult')return;
            s.selectBreeder(c);this.commit(c.breeder?'留种成功，重建和传承都能带走它':'已取消留种，仍保留出售锁');
        });
        LANDMARKS.forEach((l,i)=>{
            const x=(i-2)*162;
            const mark=uiNode('Landmark_'+i,town,144,100);placeRuntime(mark,x,3);
            if (!mark.getComponent(Sprite)) paintLandmark(runtimeGraphics(mark),i,0,0,1,0,0,false);
            this.places.push(text(town,x,-93,'',15));
        });
        text(town,0,-231,'农场升级 +2   ·   鸡窝或孵化器 +2   ·   育雏房或牧场 +4   ·   亲密和战功各最多 +10',15,'#68351d');
        text(guards,0,-69,'守住普通波 +1 战功，首领波 +3。种鸡亲密满 50，首领波再 +1。\n战功按护卫种类永久保留，队长失守或重建后需要重新任命。',16,'#ffe1a2');
        this.leader=button(guards,'AppointCaptain',0,-231,250,'',()=>{
            const t=this.guard();if(!t)return;
            const remove=t===captain(s);
            if (appoint(s,remove?null:t)) this.commit(remove?'已卸任，战功保留':`已任命${ORDERS[t.type][0]}，战斗中按「鼓舞」发动技能`);
        });
        this.note=text(n,0,-181,'',16,'#65321c');
        button(n,'LifeBack',327,253,152,'返回',()=>{n.active=false;this.exit();},blue);
    }
    open(page:number,id:number,exit:()=>void) {
        this.reading=false;this.exit=exit;this.node.active=true;
        this.ids=[companion(this.s)?.id || 0,0,this.s.book.leader];
        if (id) this.ids[page]=id;
        this.show(page);
    }
    private hen() {return this.s.chickens.find(c=>c.id===this.ids[0]) || this.s.chickens[0];}
    private guard() {return this.s.towers.find(t=>t.id===this.ids[2]) || this.s.towers[0];}
    update(dt:number) {
        if (!this.node.active || this.page!==0 || !this.response) return;
        this.response=Math.max(0,this.response-dt);
        const t=1-this.response,g=this.hearts,bird=this.portraits[0].node;
        const hop=Math.abs(Math.sin(t*Math.PI*(this.liked?3:1)))*this.response;
        bird.setPosition(-248,99+hop*(this.liked?17:7));bird.angle=hop*(this.liked?8:-6);
        g.clear();
        for(let k=0;k<(this.liked?3:1);k++) {
            const x=-248+(k-1)*24+Math.sin(t*6+k)*5,y=148+t*52-k*8;
            g.fillColor=rgba('#ff826b',Math.min(1,this.response*3));
            g.circle(x-4,y,5);g.circle(x+4,y,5);g.fill();
            g.moveTo(x-9,y);g.lineTo(x+9,y);g.lineTo(x,y-10);g.close();g.fill();
        }
    }
    private step(d:number) {
        const k=this.page,rows=k===0?this.s.chickens:this.s.towers;
        if (!rows.length)return;
        const index=Math.max(0,rows.findIndex(row=>row.id===this.ids[k]));
        this.ids[k]=rows[(index+d+rows.length)%rows.length].id;this.show(k);
    }
    private commit(note:string) {
        this.show(this.page);Sfx.playButton();this.note.string=this.save.flush()?note:'本机存档失败，请检查空间';
    }
    private show(i:number) {
        const s=this.s,f=s.farm;
        if (levels[i]>f.level) return;
        this.response=0;this.hearts.clear();this.portraits[0].node.angle=0;
        placeRuntime(this.portraits[0].node,-248,99);
        this.page=i;
        this.tabs.forEach((t,j)=>{t.node.active=f.level>=levels[j];t.updateBg(j===i?amber:green);t.mark(j===i);this.pages[j].active=i===j;});
        let ratio=0;
        const count=i===0?s.chickens.length:s.towers.length;
        this.steps[i].forEach((btn,j)=>btn.node.active=count>(j<2?1:5));
        if (i===0) {
            const c=this.hen();
            this.promise.string=promiseText(s);
            this.diary.node.active=!!c;
            this.diary.updateText(this.reading?'返回陪伴':'成长手记');
            this.story.node.active=this.promise.node.active=!this.reading;
            this.memories.node.active=!!c && this.reading;
            this.careBtns.forEach(b=>b.node.active=!!c && !this.reading);
            this.portraits[i].node.active=!!c;
            if (!c) {
                this.names[i].string='鸡窝里还没有伙伴';this.lines[i].string='孵一枚新鲜鸡蛋，等小鸡出壳';
                this.story.string=this.note.string='';this.keeper.node.active=false;this.meters[i].clear();return;
            }
            const breed=THEMES[c.edition]?.bird || LINES[c.line]?.name || (c.mutation?MUTANTS[c.mutation][0]:BREEDS[c.breed].name);
            this.art.show(this.portraits[i],'yard/'+plumage(c));
            const adult=c.type==='adult';ratio=c.love/100;
            this.names[i].string=`${nickname(c)}   ·   ${breed}   ${s.chickens.indexOf(c)+1}/${count}`;
            this.lines[i].string=`${TRAITS[c.trait]}  ·  ${adult?'成年':c.raising?'成长中':'待饲养'}${starHen(c)?'  ·  明星种鸡':c.breeder?'  ·  种鸡':''}     亲密 ${c.love}/100\n${WISHES[c.trait]}\n${adult?'产蛋':'成长'}速度 +${affection(c)}%    ·    亲密 20 / 50 / 100 提升`;
            this.story.string=c.love===100?'它已经把你当作家人了':!s.arranging?'备战时可以陪伴':s.book.cared?'这波已经陪伴过了，守到天亮再来':'每波陪伴一只 · 选它喜欢的方式 +10，其他 +4 · 陪伴后自动锁定';
            this.careBtns.forEach((b,j)=>b.updateBg(!s.arranging || s.book.cared || c.love===100?gray:j===c.trait?amber:green));
            this.keeper.node.active=adult;
            this.keeper.updateText(c.breeder?'取消留种':s.chickens.some(k=>k.breeder)?'替换现有种鸡':'留作种鸡');
            const h=c.history;
            const friend=companion(s);
            this.note.string=`归巢时${nickname(friend)}亲密 +10（上限 100）  ·  留种可带到下一局，亲密 50 帮队长积累战功`;
            if (this.reading) {
                const days=Math.max(1,s.journal.day-h.since+1);
                const origin=h.parent===undefined?'':`  ·  出壳时，妈妈叫${nameAt(h.parent)}`;
                const title=h.waves>=100?'百战老将':h.counters?'反击队长':h.saves?'护院能手':h.bosses?'守夜小将':h.chicks?'新手妈妈':'农场新星';
                this.lines[i].string=`${title}  ·  相伴第 ${days} 天${origin}\n一起守住 ${h.waves} 波  ·  首领战 ${h.bosses} 次  ·  最高第 ${h.best} 波\n产蛋 ${h.eggs} 枚  ·  出壳 ${h.chicks} 只  ·  援护 ${h.saves} 次`;
                const ready=starHen(c);
                const tale=h.counters ? `它带着伙伴冲出鸡窝，已经打退了 ${h.counters} 次围攻。` : h.saves ? ['它还是怕黑，却总是第一个跑来报信。','听见屋顶响，它就张开翅膀护住了窝。','它从草垛里翻出了攒了好久的私房钱。'][c.trait]
                    : h.chicks?'第一只小鸡钻出蛋壳，它轻轻敲了敲旁边的空壳。':h.bosses?'打退首领的那个清晨，它追着你走到了院门口。':h.parent!==undefined?'刚出壳那天，它把你的鞋尖当成了妈妈。':'它歪着脑袋，等你一起守过下一个夜晚。';
                const lead=flockLeader(s);
                const rescue=s.book.countered?'本局已反击，重建后恢复':lead?`${nickname(lead)}领队 · 鸡舍受击后耐久 ≤ 25% 时反击，每局一次`:'成年鸡亲密达到 20，最亲近的伙伴会带队反击';
                this.memories.string=`绝地反击  ·  ${rescue}\n${tale}\n${responseText(c)}  ·  鸡舍遇袭时每波一次`;
                this.note.string=ready?`明星种鸡 · ${s.book.answered?'本波已援护':'援护待命'} · 风暴中保护一座喂满 3 枚蛋的护卫免受打击`
                    :`援护条件  ·  ${c.breeder?'已留种':'成年后留种'}    亲密 ${Math.min(50,c.love)}/50    一起守住 ${Math.min(5,h.waves)}/5 波`;
            }
        } else if (i===1) {
            const p=prosperity(f),stage=district(f),next=LANDMARKS[stage];ratio=p/100;
            this.names[i].string=`家园繁荣  ${p} / 100    ·    已建成 ${stage} / 5`;
            this.lines[i].string=`最高亲密 ${f.bestLove}   ·   最高战功 ${Math.max(...f.service)}   ·   每 10 亲密或 5 战功增加 1 点繁荣`;
            this.places.forEach((l,j)=>{l.string=LANDMARKS[j].name+'  ·  '+(j<stage?'已建成':LANDMARKS[j].score+' 点')+'\n'+LANDMARKS[j].gift;l.color=hexColor(j<stage?'#ffe198':'#b0cbbf');});
            this.note.string=next?`再获 ${next.score-p} 点繁荣，即可自动建成${next.name}  ·  建筑随重建永久保留`:'五处景观已经落成，入夜后记得看一看灯火';
        } else {
            const t=this.guard(),current=captain(s);
            this.portraits[i].node.active=this.leader.node.active=!!t;
            if (!t) {this.names[i].string='暂无护卫';this.lines[i].string='先在农场布置一位护卫';this.note.string='备战时可任命一位队长';}
            else {
                const [name,skill,desc]=ORDERS[t.type],xp=service(f,t.type),rank=rankOf(f,t.type),next=RANKS[rank];
                ratio=next?(xp-RANKS[rank-1])/(next-RANKS[rank-1]):1;
                this.art.show(this.portraits[i],guardFrame(t.type,t.level,t.alternate));
                this.names[i].string=`${name} · ${CONFIG.TOWERS[t.type].name}    ${rank} 阶    ${s.towers.indexOf(t)+1}/${count}`;
                this.lines[i].string=`${t.x<-100?'左侧':t.x>-100?'右侧':'中路'}  Lv.${t.level}   ·   ${next?`战功 ${xp}/${next}`:'战功已满'}   ·   ${t===current?'现任队长':'候选护卫'}\n鼓舞联动 · ${skill}\n${desc(rank)}`;
                this.leader.updateBg(!s.arranging?gray:current===t?blue:green);
                this.leader.updateText(!s.arranging?'备战时任命':current===t?'卸任队长':`任命${name}为队长`);
                this.note.string=`${current?'队长 · '+ORDERS[current.type][0]:'尚未任命'}   ｜   每波首次鼓舞联动一次，眩晕时无法响应`;
            }
        }
        const g=this.meters[i];g.clear();g.fillColor=hexColor('#0c2c26');roundRect(g,-208,-6,416,12,5);g.fill();
        if (ratio>0) {g.fillColor=hexColor('#ffd269');roundRect(g,-206,-4,412*ratio,8,Math.min(4,206*ratio));g.fill();}
    }
}
