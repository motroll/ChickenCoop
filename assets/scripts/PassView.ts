import { Graphics, Label, Node, Sprite } from 'cc';
import { isPrefabNode, placeRuntime, PrefabUI, sizeRuntime, uiPart } from './PrefabUI';
import { FarmSave } from './FarmSave';
import { GuardArt } from './GuardArt';
import { insert, meter, ticket } from './MarketArt';
import { GEAR } from './Workshop';
import { paintSign } from './FarmBoard';
import { Sim } from './Sim';
import { Sfx } from './Sfx';
import { onReveal, reveal, uiButton, uiLabel, UIButton } from './UIKit';
import { hexColor } from './Utils';
import { collectPass, DAILY_POINTS, dayInPass, GOALS, hatchEdition, hatchProblem, passDate, period, prizes,
    rankOf, RANKS, refreshPass, TASKS, themeOf, THEMES, WEEK_POINTS } from './HarvestPass';

export class PassView {
    private chosen=-1;
    private season=-1;
    private rewards=false;
    private prompt=false;
    private plate:Sprite;
    private title:Label;
    private detail:Label;
    private rank:Label;
    private bar:Graphics;
    private track:Node;
    private jobs:Node;
    private week:Label;
    private reset:Label;
    private rows:{icon:Sprite;gift:Label;state:Label;pin:Graphics}[]=[];
    private counters:{label:Label;bar:Graphics}[]=[];
    private tabs:UIButton[]=[];
    private breed:UIButton;
    private dress:UIButton;
    private claim:UIButton;
    constructor(n:Node,private s:Sim,private save:FarmSave,private art:GuardArt,private info:Label,private note:Label,openAccount:()=>void) {
        n=PrefabUI.mount(n,'Pass',936,640).getChildByName('PassBoard')!;
        const text=(x:number,y:number,size=15,color='#fff0c8')=>{
            const l=uiLabel(n,'',size,color,true);
            if (!isPrefabNode(l.node)) l.lineHeight=size+6;
            placeRuntime(l.node,x,y);
            return l;
        };
        const button=(id:string,v:string,x:number,y:number,w:number,fn:()=>void)=>{
            const b=uiButton(n,id,w,39,v,'#266350',fn,paintSign);placeRuntime(b.node,x,y);return b;
        };
        this.title=text(-236,127,18,'#ffe093');
        this.plate=art.sprite(n,'PassArt',350);placeRuntime(this.plate.node,-236,25);
        sizeRuntime(this.plate.node,350,153);
        onReveal(this.plate.node,.95);
        for(const dir of [-1,1])button(dir<0?'PrevTheme':'NextTheme',dir<0?'‹':'›',-236+dir*152,127,40,()=>{
            this.chosen=(this.chosen+THEMES.length+dir)%THEMES.length;this.paint();reveal(this.plate.node,.96);
        }).label.fontSize=22;
        this.detail=text(-236,-70,15);
        this.breed=button('PassHatch','',-326,-111,169,()=>this.incubate());
        this.dress=button('PassDress','',-146,-111,169,()=>this.changeHouse());
        this.rank=text(191,139,16,'#ffe093');
        this.bar=uiPart(n,'RankProgress',Graphics);placeRuntime(this.bar.node,191,117);
        button('OnlineSeason','线上账本',339,87,138,openAccount);
        ['本地任务','段位奖励'].forEach((v,i)=>this.tabs.push(button('PassMode_'+i,v,44+147*i,87,140,()=>{
            this.rewards=!!i;this.paint();
        })));
        const ink=(parent:Node,str:string,x:number,y:number,size=15,color='#62381f')=>{
            const l=uiLabel(parent,str,size,color,true);placeRuntime(l.node,x,y);return l;
        };
        this.track=insert(n,art,'track',191,-38,442,194);
        const road=uiPart(this.track,'Road',Graphics);
        road.strokeColor=hexColor('#b98944');road.lineWidth=3;
        road.moveTo(-194,76);road.lineTo(-194,-76);road.stroke();
        GOALS.forEach((goal,j)=>{
            const row= this.track.getChildByName('Tier_'+j)!;placeRuntime(row,0,75-j*37.5);
            const pin=uiPart(row,'Pin',Graphics);placeRuntime(pin.node,-194,0);
            ink(row,RANKS[j+1],-156,0,15);ink(row,goal+' 分',-104,0,13,'#82512a');
            const icon=art.sprite(row,'Gift',33);placeRuntime(icon.node,-55,0);onReveal(icon.node,.75,j*.03);
            this.rows.push({icon,pin,gift:ink(row,'',47,0,14),state:ink(row,'',172,0,14)});
        });
        this.jobs= n.getChildByName('PassJobs')!;placeRuntime(this.jobs,191,-38);
        ink(this.jobs,'每日任务',-110,77,16,'#ffdf8c');
        this.week=ink(this.jobs,'',110,77,16,'#ffdf8c');
        for(const weekly of [false,true])TASKS.forEach((task,q)=>{
            const x=weekly?110:-110,y=46-q*47;
            const bar=uiPart(this.jobs,`TaskMeter_${this.counters.length}`,Graphics);placeRuntime(bar.node,x,y-17);
            this.counters.push({label:ink(this.jobs,'',x,y,14,'#fff2cd'),bar});
        });
        this.reset=ink(this.jobs,'',0,-84,14,'#eed599');
        this.claim=uiButton(n,'PassCollect',286,44,'','#b05220',()=>this.collect(),ticket);
        placeRuntime(this.claim.node,125,-230);if (!isPrefabNode(this.claim.label.node)) this.claim.label.fontSize = 16;
    }
    private commit(msg:string) {
        const ok=this.save.flush();
        this.paint();this.note.string=ok?msg:'本机未能保存，退出前请重试';
        if(ok)Sfx.playSell();
    }
    private collect() {
        const gifts=collectPass(this.s,this.season);
        if(!gifts.length){this.rewards=true;this.paint();return;}
        this.rewards=true;
        this.commit(gifts.length>2?`已领取 ${gifts.length} 档奖励 · 限定收藏可在左侧切换查看`:'已领取 · '+gifts.join('、'));
    }
    private changeHouse() {
        const p=this.s.pass, i=this.chosen;
        if(!(p.houses & (1<<i))){this.paint();this.note.string=`${THEMES[i].name} 达到翡翠段位并领取后，可永久布置${THEMES[i].house}`;return;}
        p.skin=p.skin===i+1?0:i+1;
        this.commit(p.skin?'已布置'+THEMES[i].house+'，同步农场榜后好友可见':'已恢复随农场等级成长的鸡舍');
    }
    private incubate() {
        const i=this.chosen,t=THEMES[i];
        const why=hatchProblem(this.s,i);
        if(why){this.paint();this.note.string=this.s.pass.birds & (1<<i)?why:`${t.name} 达到白银段位并领取后，可永久培育${t.bird}`;return;}
        if(!this.prompt){
            this.prompt=true;this.breed.updateText('确认入孵 · 1 枚蛋');
            this.note.string=`消耗 1 枚普通蛋，预留 1 个窝位。${t.bird}成年后${t.effect}。再点一次确认。`;return;
        }
        if(hatchEdition(this.s,i))this.commit(t.bird+'已入孵 · 出壳自动锁定，记得开始饲养');
    }
    public paint() {
        if(refreshPass(this.s))this.save.flush();
        const p=this.s.pass, n=period(p.day), current=themeOf(p.day), d=dayInPass(p.day);
        if(this.season!==n){this.season=n;this.chosen=current;this.rewards=rankOf(p.points)>p.claimed;}
        this.prompt=false;
        const i=this.chosen,t=THEMES[i], r=rankOf(p.points), due=r-p.claimed;
        this.info.string=`本地 S${n+1} ${THEMES[current].name}   ·   第 ${d+1}/28 天   ·   ${passDate(p.day+27-d)} 截止`;
        this.title.string=t.name+(i===current?' · 当季':' · 图册');
        this.art.show(this.plate,'yard/board_pass_'+i);
        this.detail.string=t.bird+'  ·  '+t.effect;
        const hatched=this.s.chickens.some(c=>c.edition===i), waiting=this.s.eggs.some(e=>e.edition===i);
        const canBreed=!!(p.birds & (1<<i)), canDress=!!(p.houses & (1<<i));
        this.breed.updateText(!canBreed?(i===current?'白银 · ':'未藏 · ')+t.bird:hatched?'已在鸡群':waiting?'孵化中':'培育 · 1 枚普通蛋');
        this.breed.updateBg(canBreed && !hatched && !waiting?'#287155':'#445c59');
        this.dress.updateText(!canDress?(i===current?'翡翠 · ':'未藏 · ')+t.house:p.skin===i+1?'恢复成长外观':'布置'+t.house);
        this.dress.updateBg(canDress?'#277058':'#445c59');
        this.rank.string=`${RANKS[r]}  ·  ${p.points} 分    ${r===GOALS.length?'本季已登顶':`距${RANKS[r+1]}还差 ${GOALS[r]-p.points} 分`}`;
        const base=GOALS[r-1]||0;
        meter(this.bar,r===GOALS.length?1:(p.points-base)/(GOALS[r]-base),422,'#f2bf54');
        this.tabs.forEach((b,j)=>{b.updateBg(+this.rewards===j?'#a55223':'#31675a');b.mark(+this.rewards===j);});
        this.tabs[1].updateText(due?`奖励 · ${due} 档`:'段位奖励');
        this.track.active=this.rewards;this.jobs.active=!this.rewards;
        const gifts=prizes(current,p),season=THEMES[current];
        const gear='gear_'+GEAR[season.gear-1].icon;
        const seals=['board_icon_orders',p.claimed<2 && p.birds & (1<<current)?'card_golden':'rare_festival_'+current,
            gear,p.claimed<4 && p.houses & (1<<current)?gear:'lodge_'+current,'board_route_season'];
        this.rows.forEach(({icon,pin,state,gift},j)=>{
            const paid=j<p.claimed,ready=j<r;
            this.art.show(icon,'yard/'+seals[j]);
            gift.string=gifts[j];
            state.string=paid?'已领取':ready?'可领取':'未达成';
            state.color=hexColor(paid?'#26613d':ready?'#a43213':'#755c4c');
            pin.clear();pin.fillColor=hexColor('#734020');pin.circle(0,0,9);pin.fill();
            pin.fillColor=hexColor(paid?'#67c581':ready?'#ffac26':'#e1c59b');pin.circle(0,0,6);pin.fill();
        });
        this.week.string=`第 ${1+Math.floor(d/7)} 周 · 周任务`;
        this.counters.forEach(({label,bar},idx)=>{
            const weekly=idx>=TASKS.length,q=idx%TASKS.length,task=TASKS[q];
            const count=weekly?p.weekly[q]:p.daily[q], goal=weekly?task.weekly:task.daily;
            label.string=`${weekly && !q?'击退首领':task.name}  ${count}/${goal}   +${weekly?WEEK_POINTS:DAILY_POINTS[q]} 分`;
            meter(bar,count/goal,180,count===goal?'#83d794':'#ffc961');
        });
        this.reset.string=`每日零点刷新    ·    本周剩余 ${7-d%7} 天`;
        this.claim.updateText(due?`领取 ${due} 档奖励`:r===GOALS.length?'王冠奖励已领取':`下一档 · ${gifts[r]}`);
        this.claim.label.fontSize=this.claim.label.string.length>16?14:16;
        this.claim.updateBg(due?'#b05220':'#425d59');
        this.note.string=i!==current?`图册预览 · ${t.name}    |    右侧仍为本季「${THEMES[current].name}」的任务和奖励`:this.rewards?`上季 ${p.previous} 分   ·   最高 ${p.best} 分   ·   王冠 ${p.champions} 次   ·   赛季结束时自动补发未领奖励`
            :'完成任务自动积分 · 限定鸡和鸡舍永久解锁 · 点左右箭头翻看其他赛季收藏';
    }
}



