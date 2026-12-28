import type { GuardArt } from './GuardArt';
import { Graphics, Node, Sprite, UITransform } from 'cc';
import { uiLabel, uiNode } from './UIKit';
import { hexColor, rgba, roundRect } from './Utils';

// A single page shared by several clickable rows; a row has no box of its own.
export function ledger(parent:Node,y:number,h:number,rows:number,two=false) {
    const n=uiNode('MarketLedger',parent,224,h);n.setPosition(0,y);
    const g=n.getComponent(Graphics) || (n.getComponent(Sprite) ? null : n.addComponent(Graphics));
    if (g) {
        g.clear();
        for (const [i,c] of ['#412719','#b87639','#ffe8b7'].entries()) {
            g.fillColor=hexColor(c);roundRect(g,-112+i*2,-h/2+i*2,224-i*4,h-i*4,9-i*2);g.fill();
        }
        g.strokeColor=rgba('#965325',.38);g.lineWidth=1;
        for(let i=1;i<rows;i++) {
            const v=h/2-4-(h-8)*i/rows;g.moveTo(-102,v);g.lineTo(102,v);
        }
        if(two){g.moveTo(0,h/2-8);g.lineTo(0,rows===2?0:-h/2+8);}
        g.stroke();
    }
    return n;
}
export function ink(g:Graphics,w:number,h:number,color:string,pressed:boolean) {
    if (pressed || color==='#ffcf77') {
        g.fillColor=rgba('#e89924',pressed?.57:.28);
        roundRect(g,-w/2+3,-h/2+1,w-6,h-2,8);g.fill();
    }
}
export function ribbon(g:Graphics,w:number,h:number,color:string,pressed:boolean) {
    const x=w/2,y=h/2,off=pressed?-2:0;
    for(const [i,c] of ['#412519','#d8a551',color].entries()) {
        const a=x-i*1.6,b=y-i*1.5;
        g.fillColor=hexColor(c);g.moveTo(-a,b+off);g.lineTo(a,b+off);g.lineTo(a,-b+off);
        g.lineTo(0,-b+4+off);g.lineTo(-a,-b+off);g.close();g.fill();
    }
    g.strokeColor=rgba('#fff7cd',.55);g.lineWidth=1;g.moveTo(-x+5,y-5+off);g.lineTo(x-5,y-5+off);g.stroke();
}
export function medallion(parent:Node,x:number,y:number,r:number,c:string) {
    const seal=uiNode('Seal',parent);
    const g=seal.getComponent(Graphics) || (seal.getComponent(Sprite) ? null : seal.addComponent(Graphics));
    if (g) {
        g.clear();
        for (const [i,color] of ['#4d2a1b','#ffd372','#834a25',c].entries()) {
            g.fillColor=hexColor(color);g.circle(x,y-(i?0:2),r-[0,2,4,5][i]);g.fill();
        }
    }
    return g;
}
export function meter(g:Graphics,ratio:number,w:number,color:string) {
    g.clear();g.fillColor=hexColor('#102b24');roundRect(g,-w/2,-5,w,10,5);g.fill();
    if (ratio<=0) return;
    const span=Math.max(6,Math.min(1,ratio)*(w-4));
    g.fillColor=hexColor(color);roundRect(g,2-w/2,-3,span,6,3);g.fill();
    g.fillColor=rgba('#fff9be',.48);roundRect(g,4-w/2,0,span-4,2,1);g.fill();
}

/** Textured stationery and picture strips share a solid backing during async loading. */
export function insert(parent:Node,art:GuardArt,key:string,x:number,y:number,w:number,h:number,base='#ffedbf') {
    const n=uiNode(key,parent,w,h);n.setPosition(x,y);
    const g=n.getComponent(Graphics) || n.addComponent(Graphics);g.fillColor=hexColor(base);
    roundRect(g,-w/2+4,-h/2+4,w-8,h-8,10);g.fill();
    const pic=art.sprite(n,'Picture',w);pic.node.getComponent(UITransform)!.setContentSize(w,h);
    art.show(pic,'yard/board_'+key);
    return n;
}
export function ticket(g:Graphics,w:number,h:number,color:string,pressed:boolean) {
    const y=pressed?-1:1;
    for (const [i,c] of ['#402518','#f7c870',color].entries()) {
        const a=w/2-2*i,b=h/2-2*i;
        g.fillColor=hexColor(c);
        g.moveTo(-a+10,b+y);g.lineTo(a-13,b+y);g.lineTo(a,y);g.lineTo(a-13,-b+y);
        g.lineTo(-a+10,-b+y);g.lineTo(-a,-b+y+10);g.lineTo(-a,b+y-10);g.close();g.fill();
    }
}

/** A shared set of planks and tied price tags, scaled from 2x artwork. */
export function marketImage(parent:Node,art:GuardArt,key:string,x:number,y:number,w:number,h:number) {
    const icon=art.sprite(parent,'Market_'+key,w);
    icon.node.getComponent(UITransform)!.setContentSize(w,h);
    icon.node.setPosition(x,y);
    art.show(icon,'yard/board_market_'+key);
    return icon;
}
export function priceTag(parent:Node,art:GuardArt,style:'price'|'sell'|'free',x:number,y:number,wide:boolean) {
    const tag=marketImage(parent,art,style,x,y,wide?71:65,wide?36:30);
    const label=uiLabel(tag.node,'',wide?15:13,style==='sell'?'#275126':style==='free'?'#165749':'#6c350f',true);
    label.node.setPosition(4,-1);
    return label;
}
