import { PrefabUI } from './PrefabUI';
import { Graphics, Label, Node, Sprite, UITransform } from 'cc';
import { advice, moment, ranking, runInsight, WatchStats } from './BattleReport';
import { board, paintSign } from './FarmBoard';
import { GuardArt, guardFrame } from './GuardArt';
import { UIButton, gameButton, gameLabel, uiNode, UI, TypeSize, shortText, panelStyle } from './UIKit';
import { uiChild, uiPart } from './PrefabUI';
import { hexColor, rgba, roundRect } from './Utils';

// Reuse the same sheet for the chest receipt and voluntarily revisiting a watch.
const {font:F,color:C}=UI;
export function reportLayout(caption:string,receipt:string) {
    const lines=receipt ? receipt.split('\n').length : 0;
    return {
        titleSize: caption.length>18 ? F.section : F.title,
        lootSize: lines>1 || receipt.length>42 ? F.note-2 : F.note,
        lootLineHeight: lines>1 ? 27 : Math.round(F.note*1.35),
        lootHeight: lines>1 ? 54 : 28,
    };
}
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
        const root=PrefabUI.mount(parent,'Report',1280,720); const n=board(root,art,'BossChest','oak',0,0,1120,672); this.node=root;
        const text=(x:number,y:number,size:TypeSize,color:string,str='')=>{
            const l=gameLabel(n,str,size,color,true);l.node.setPosition(x,y);return l;
        };
        this.title=text(0,272,F.title,C.text);
        const frame=uiPart(n,'ReportInk',Graphics);
        frame.fillColor=rgba(C.deep,.85);
        for (const x of [-480,8]) {roundRect(frame,x,-72,472,232,16);frame.fill();}
        this.bars=uiPart(n,'DamageBars',Graphics);
        this.totals=text(0,192,F.body,C.text);
        text(-248,128,F.section,C.gold,'护卫输出前三');
        text(248,128,F.section,C.gold,'鸡舍受损来源');
        for (let i=0;i<3;i++) {
            const y=72-i*56, icon=art.sprite(n,'ReportGuard'+i,48);icon.node.setPosition(-448,y);
            text(72,y,F.body,C.sub,['左路','右路','空中'][i]);
            this.rows.push({icon,name:text(-360,y,F.note,C.text),amount:text(-80,y,F.note,C.text),loss:text(400,y,F.body,C.text)});
        }
        this.story=text(0,-96,F.body,C.text);this.hint=text(0,-136,F.note,C.sub);
        this.loot=text(0,-192,F.note,C.ink);
        this.action=gameButton(n,'ClaimChest',224,'开启全部宝箱','primary',close,paintSign);
        this.toggle=gameButton(n,'SwitchReport',200,'上一段战报','info',toggle,paintSign);
        this.shareBtn=gameButton(n,'ShareReport',184,'分享战报','secondary',()=>{
            if (!this.cardData) return;
            this.card.active=true;
        },paintSign);

        // Portrait sheet. Blocking input keeps taps from reaching the report behind it.
        const card=this.card=uiChild(n,'ShareCard');
        const paper=uiPart(card,'',Graphics);
        paper.fillColor=rgba(C.base, panelStyle('deep').scrimAlpha);roundRect(paper,-208,-298,416,600,18);paper.fill();
        paper.fillColor=hexColor(C.ink);roundRect(paper,-204,-294,408,592,16);paper.fill();
        paper.fillColor=hexColor(C.sub);roundRect(paper,-196,-286,392,576,12);paper.fill();
        paper.fillColor=hexColor(C.green);roundRect(paper,-196,172,392,118,12);paper.fill();
        paper.fillColor=hexColor(C.rim);paper.rect(-196,169,392,4);paper.fill();
        paper.fillColor=hexColor(C.rim);paper.rect(-196,-2,392,3);paper.fill();
        paper.fillColor=hexColor(C.rim);paper.rect(-196,-140,392,3);paper.fill();
        const ct=(x:number,y:number,size:TypeSize,color:string,str='')=>{
            const l=gameLabel(card,str,size,color,true);l.node.setPosition(x,y);return l;
        };
        ct(0,266,F.note,C.text,'我的鸡窝  ·  守夜战报');
        this.cardWave=ct(0,224,F.display,C.text,'');
        this.cardCaption=ct(0,184,F.note,C.text,'');
        ct(0,146,F.note,C.ink,'护卫输出前三  ·  同类合计');
        this.cardBars=uiPart(card,'CardBars',Graphics);
        for (let i=0;i<3;i++) {
            const y=112-i*41;
            const icon=art.sprite(card,'CardGuard'+i,32);icon.node.setPosition(-168,y);
            this.cardIcons.push(icon);
            this.cardNames.push(ct(-112,y,F.note,C.ink,''));
            this.cardAmounts.push(ct(144,y,F.note,C.ink,''));
        }
        this.cardStory=gameLabel(card,'',F.note,C.ink,true);
        this.cardStory.node.setPosition(0,-40);
        this.cardStory.overflow=Label.Overflow.RESIZE_HEIGHT;
        this.cardStory.node.getComponent(UITransform)!.setContentSize(344,56);
        this.cardStats=ct(0,-88,F.note,C.ink,'');
        this.cardLoss=ct(0,-114,F.note,C.ink,'');
        this.cardFoot=ct(0,-170,F.note,C.ink,'');
        gameButton(card,'CardCopy',160,'复制战绩','primary',()=>this.copyText(),paintSign)
            .node.setPosition(-84,-225);
        gameButton(card,'CardBack',160,'返回战报','secondary',()=>{this.card.active=false;},paintSign)
            .node.setPosition(84,-225);
        this.cardFeedback=ct(0,-268,F.note,C.ink,'截图保存，分享给朋友');
        card.active=false;
    }
    display(v:WatchStats,end:number,caption:string,receipt:string,canToggle:boolean,previous:boolean,level:number,missing:boolean) {
        const list=ranking(v),loss=v.loss.reduce((a,b)=>a+b,0);
        const layout=reportLayout(caption,receipt);
        this.title.fontSize=layout.titleSize;this.title.lineHeight=Math.round(layout.titleSize*1.375);
        this.loot.fontSize=layout.lootSize;this.loot.lineHeight=layout.lootLineHeight;
        this.loot.node.getComponent(UITransform)?.setContentSize(760,layout.lootHeight);
        this.title.string=`${caption}  ·  第 ${v.from===end?end:v.from+'–'+end} 波${v.partial?'（接续存档）':''}`;
        this.totals.string=`击退 ${v.kills}   ·   打断 ${v.interrupts}   ·   失守 ${v.fallen}   ·   受损 ${loss}`;
        if (v.decoys) this.totals.string+=`   ·   误击 ${v.decoys}`;
        if (missing) {
            this.title.string=`首领宝箱  ·  第 ${end} 波`;
            this.totals.string='旧存档没有记录这一段战况';
        }
        const g=this.bars;g.clear();
        const bar=(x:number,y:number,w:number,f:number,color:string)=>{
            g.fillColor=hexColor(C.base);roundRect(g,x,y-5,w,10,5);g.fill();
            if (f>0) {g.fillColor=hexColor(color);roundRect(g,x,y-5,Math.max(10,w*f),10,5);g.fill();}
        };
        this.rows.forEach(({icon,name,amount,loss},i)=>{
            const row=list[i],y=72-i*56;icon.node.active=!!row;
            if (row) this.art.show(icon,guardFrame(row.type,1));
            name.string=row?.name || '—';amount.string=row?row.damage>=1000000?Math.floor(row.damage/10000)+'万':String(row.damage):'';
            loss.string=missing?'—':String(v.loss[i]);
            bar(-296,y,144,row?row.damage/list[0].damage:0,C.success);
            bar(128,y,208,v.loss[i]/Math.max(1,...v.loss),C.gold);
        });
        this.story.string=missing?'从下一波开始记录战况':runInsight(v);
        this.hint.string=missing?'可以正常领取本次奖励':shortText(advice(v,level),46);
        this.loot.string=receipt || '只统计实际扣除的耐久与生命值，治疗和修理不会抵消受损记录';
        this.action.updateText(receipt?'开启全部宝箱':'返回');this.action.node.setPosition(0,-240);
        this.toggle.node.active=canToggle;this.toggle.node.setPosition(-256,-240);
        this.shareBtn.node.setPosition(256,-240);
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
            this.cardAmounts[i].string=row.damage>=1000000?Math.floor(row.damage/10000)+'万':String(row.damage);
            bg.fillColor=hexColor(C.muted);roundRect(bg,-56,y-5,128,10,5);bg.fill();
            bg.fillColor=hexColor(C.success);
            roundRect(bg,-56,y-5,Math.max(10,128*row.damage/Math.max(1,list[0].damage)),10,5);bg.fill();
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


