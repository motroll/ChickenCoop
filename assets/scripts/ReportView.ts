import { BlockInputEvents, Graphics, Label, Node, Sprite, UITransform } from 'cc';
import { advice, moment, ranking, WatchStats } from './BattleReport';
import { board, paintSign } from './FarmBoard';
import { GuardArt, guardFrame } from './GuardArt';
import { UIButton, uiButton, uiLabel, uiNode } from './UIKit';
import { hexColor, rgba, roundRect } from './Utils';

// Reuse the same sheet for the chest receipt and voluntarily revisiting a watch.
export class ReportView {
    readonly node:Node;
    private title:Label;
    private totals:Label;
    private story:Label;
    private hint:Label;
    private loot:Label;
    private action:UIButton;
    private toggle:UIButton;
    private shareBtn:UIButton;
    private bars:Graphics;
    private rows:{icon:Sprite;name:Label;amount:Label;loss:Label}[]=[];

    // Share card: a portrait sheet sized for a phone screenshot. Pure display layer --
    // it never writes back into the save or the village service.
    private card:Node;
    private cardWave:Label;
    private cardCaption:Label;
    private cardStory:Label;
    private cardStats:Label;
    private cardLoss:Label;
    private cardFoot:Label;
    private cardFeedback:Label;
    private cardIcons:Sprite[]=[];
    private cardNames:Label[]=[];
    private cardAmounts:Label[]=[];
    private cardBars:Graphics;
    private cardData:{v:WatchStats;end:number;level:number;caption:string}|null=null;

    constructor(parent:Node,private art:GuardArt,close:()=>void,toggle:()=>void) {
        const n=this.node=board(parent,art,'BossChest','oak',0,0,936,640);
        const text=(x:number,y:number,size:number,color:string,str='')=>{
            const l=uiLabel(n,str,size,color,true);l.node.setPosition(x,y);return l;
        };
        this.title=text(0,255,25,'#ffe495');
        const frame=uiNode('ReportInk',n).addComponent(Graphics);
        frame.fillColor=rgba('#102f27',.47);
        for (const x of [-402,14]) {roundRect(frame,x,-72,388,216,14);frame.fill();}
        this.bars=uiNode('DamageBars',n).addComponent(Graphics);
        this.totals=text(0,178,18,'#fff0c3');
        text(-208,115,17,'#ffd67e','护卫输出前三  ·  同类合计');
        text(208,115,17,'#ffd67e','鸡舍损失耐久  ·  按来袭方向');
        for (let i=0;i<3;i++) {
            const y=65-i*51, icon=art.sprite(n,'ReportGuard'+i,45);icon.node.setPosition(-363,y);
            text(70,y,16,'#d4eadc',['左路','右路','空中'][i]);
            this.rows.push({icon,name:text(-296,y,15,'#fff4cd'),amount:text(-76,y,16,'#abf3d2'),loss:text(344,y,16,'#ffd7a1')});
        }
        this.story=text(0,-93,17,'#ffdc98');this.hint=text(0,-123,16,'#daf5dc');
        this.loot=text(0,-178,16,'#67341a');
        this.action=uiButton(n,'ClaimChest',228,46,'开启全部宝箱','#187656',close,paintSign);
        this.toggle=uiButton(n,'SwitchReport',204,46,'上一段战报','#315477',toggle,paintSign);
        this.shareBtn=uiButton(n,'ShareReport',168,46,'分享战报 ›','#8a5a2b',()=>{
            if (!this.cardData) return;
            this.card.active=true;
        },paintSign);

        // Portrait sheet. Blocking input keeps taps from reaching the report behind it.
        const card=this.card=uiNode('ShareCard',n,420,600);
        card.addComponent(BlockInputEvents);
        const paper=card.addComponent(Graphics);
        paper.fillColor=rgba('#08150f',.52);roundRect(paper,-208,-298,416,600,18);paper.fill();
        paper.fillColor=hexColor('#7a4a2a');roundRect(paper,-204,-294,408,592,16);paper.fill();
        paper.fillColor=hexColor('#fff4d7');roundRect(paper,-196,-286,392,576,12);paper.fill();
        paper.fillColor=hexColor('#184539');roundRect(paper,-196,172,392,118,12);paper.fill();
        paper.fillColor=hexColor('#e9c56d');paper.rect(-196,169,392,4);paper.fill();
        paper.fillColor=hexColor('#d9b877');paper.rect(-196,-2,392,3);paper.fill();
        paper.fillColor=hexColor('#d9b877');paper.rect(-196,-140,392,3);paper.fill();
        const ct=(x:number,y:number,size:number,color:string,str='')=>{
            const l=uiLabel(card,str,size,color,true);l.node.setPosition(x,y);return l;
        };
        ct(0,266,17,'#ffe495','我的鸡窝  ·  守夜战报');
        this.cardWave=ct(0,216,48,'#fff4cd','');
        this.cardCaption=ct(0,186,14,'#c7e6d5','');
        ct(-138,146,14,'#8a5a34','护卫输出前三  ·  同类合计');
        this.cardBars=uiNode('CardBars',card).addComponent(Graphics);
        for (let i=0;i<3;i++) {
            const y=112-i*41;
            const icon=art.sprite(card,'CardGuard'+i,32);icon.node.setPosition(-168,y);
            this.cardIcons.push(icon);
            this.cardNames.push(ct(-126,y,14,'#5b3b25',''));
            this.cardAmounts.push(ct(166,y,15,'#1c7250',''));
        }
        this.cardStory=uiLabel(card,'',16,'#7a4a2a',true);
        this.cardStory.node.setPosition(0,-40);
        this.cardStory.overflow=Label.Overflow.RESIZE_HEIGHT;
        this.cardStory.node.getComponent(UITransform)!.setContentSize(344,56);
        this.cardStats=ct(0,-88,15,'#5b3b25','');
        this.cardLoss=ct(0,-114,14,'#8a5a34','');
        this.cardFoot=ct(0,-170,14,'#8a5a34','');
        uiButton(card,'CardCopy',154,40,'复制战绩','#1c7250',()=>this.copyText(),paintSign)
            .node.setPosition(-84,-225);
        uiButton(card,'CardBack',154,40,'返回战报','#7a4a2a',()=>{this.card.active=false;},paintSign)
            .node.setPosition(84,-225);
        this.cardFeedback=ct(0,-268,12,'#8a5a34','截图保存，分享给朋友');
        card.active=false;
    }
    display(v:WatchStats,end:number,caption:string,receipt:string,canToggle:boolean,previous:boolean,level:number,missing:boolean) {
        const list=ranking(v),loss=v.loss.reduce((a,b)=>a+b,0);
        this.title.string=`${caption}  ·  第 ${v.from===end?end:v.from+'–'+end} 波${v.partial?'（接续存档）':''}`;
        this.totals.string=`击退 ${v.kills} 只    ·    打断蓄力 ${v.interrupts} 次    ·    失守护卫 ${v.fallen} 位    ·    鸡舍受损 ${loss}`;
        if (v.decoys) this.totals.string+=`    ·    误击鹰影 ${v.decoys} 次`;
        if (missing) {
            this.title.string=`首领宝箱  ·  第 ${end} 波`;
            this.totals.string='旧存档没有记录这一段战况';
        }
        const g=this.bars;g.clear();
        const bar=(x:number,y:number,w:number,f:number,color:string)=>{
            g.fillColor=hexColor('#102e27');roundRect(g,x,y-5,w,10,5);g.fill();
            if (f>0) {g.fillColor=hexColor(color);roundRect(g,x,y-5,Math.max(10,w*f),10,5);g.fill();}
        };
        this.rows.forEach(({icon,name,amount,loss},i)=>{
            const row=list[i],y=65-i*51;icon.node.active=!!row;
            if (row) this.art.show(icon,guardFrame(row.type,1));
            name.string=row?.name || '—';amount.string=row?String(row.damage):'';
            loss.string=missing?'—':String(v.loss[i]);
            bar(-248,y,110,row?row.damage/list[0].damage:0,'#76ddb6');
            bar(112,y,174,v.loss[i]/Math.max(1,...v.loss),'#ffa269');
        });
        this.story.string=missing?'从下一波开始记录战况':moment(v);
        this.hint.string=missing?'可以正常领取本次奖励':advice(v,level);
        this.loot.string=receipt || '只统计实际扣除的耐久与生命值，治疗和修理不会抵消受损记录';
        this.action.updateText(receipt?'开启全部宝箱':'返回');this.action.node.setPosition(0,-229);
        this.toggle.node.active=canToggle;this.toggle.node.setPosition(-235,-229);
        this.shareBtn.node.setPosition(235,-229);
        this.cardData=missing?null:{v,end,level,caption};
        this.shareBtn.node.active=!missing;
        this.card.active=false;
        this.cardFeedback.string='截图保存，分享给朋友';
        if (!missing) this.refreshCard();
    }
    private refreshCard() {
        const d=this.cardData;if (!d) return;
        const {v,end,level,caption}=d, list=ranking(v);
        this.cardWave.string=`第 ${v.from===end?end:`${v.from}–${end}`} 波`;
        this.cardCaption.string=caption;
        this.cardFoot.string=`农场 Lv.${level}   ·   来试试你能守几波`;
        const loss=v.loss.reduce((a,b)=>a+b,0);
        // Keep the share line celebratory; the original moment() can report a loss.
        this.cardStory.string=v.rescuer>=0 || v.helper>=0 || v.interrupts>0 ? moment(v)
            : loss===0 ? '鸡舍零伤 · 全线守住' : `击退 ${v.kills} 只，守住了这一夜`;
        this.cardStats.string=`击退 ${v.kills} 只    ·    打断蓄力 ${v.interrupts} 次`;
        this.cardLoss.string=`失守护卫 ${v.fallen} 位    ·    鸡舍受损 ${loss}`;
        const bg=this.cardBars;bg.clear();
        for (let i=0;i<3;i++) {
            const row=list[i],y=112-i*41;
            this.cardIcons[i].node.active=!!row;
            if (!row) {this.cardNames[i].string='—';this.cardAmounts[i].string='';continue;}
            this.art.show(this.cardIcons[i],guardFrame(row.type,1));
            this.cardNames[i].string=row.name;
            this.cardAmounts[i].string=String(row.damage);
            bg.fillColor=hexColor('#e3d3ae');roundRect(bg,-74,y-5,148,10,5);bg.fill();
            bg.fillColor=hexColor('#3fae82');
            roundRect(bg,-74,y-5,Math.max(10,148*row.damage/Math.max(1,list[0].damage)),10,5);bg.fill();
        }
    }
    private copyText() {
        const d=this.cardData;if (!d) return;
        const {v,end,level}=d;
        const top=ranking(v).slice(0,3).map((r,i)=>`${i+1}. ${r.name} ${r.damage}`).join('\n');
        const loss=v.loss.reduce((a,b)=>a+b,0);
        const text=`【我的鸡窝】守住第 ${end} 波\n${top}\n${this.cardStory.string}\n击退 ${v.kills} 只 · 打断 ${v.interrupts} 次 · 鸡舍受损 ${loss}\n农场 Lv.${level}`;
        const w:any=typeof window==='undefined'?null:window as any;
        let done=false;
        try {
            if (w?.navigator?.clipboard?.writeText) {w.navigator.clipboard.writeText(text);done=true;}
            else if (w?.document?.createElement) {
                const ta=w.document.createElement('textarea');
                ta.value=text;ta.style.position='fixed';ta.style.opacity='0';
                w.document.body.appendChild(ta);ta.select();
                done=!!w.document.execCommand?.('copy');
                ta.remove();
            }
        } catch {done=false;}
        this.cardFeedback.string=done?'已复制，粘贴即可分享':'复制失败，请截图分享';
    }
}
