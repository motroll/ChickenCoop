import { Graphics, Label, Node, Sprite } from 'cc';
import { CoinRain, flightTime, POCKET, tossTime } from './CoinRain';
import { GuardArt } from './GuardArt';
import { ribbon } from './MarketArt';
import { uiLabel, uiNode } from './UIKit';
import { clamp, rgba, TAU } from './Utils';
import { Sfx } from './Sfx';

export class CoinView {
    private layer:Node;
    private shine:Graphics;
    private spray:Node;
    private captions:Node;
    private sprites:Sprite[]=[];
    private labels:Label[]=[];
    private banner:Node;
    private prize:Label;
    private medal:Node;
    private badge:Graphics;
    private hot=false;
    constructor(parent:Node,private art:GuardArt) {
        this.layer=uiNode('CoinFlight',parent);this.layer.setPosition(0,-312);
        this.shine=this.layer.addComponent(Graphics);
        this.spray=uiNode('CoinSprites',this.layer);
        this.captions=uiNode('CoinAmounts',this.layer);
        this.banner=uiNode('GoldJackpot',this.layer,182,37);
        this.badge=this.banner.addComponent(Graphics);
        ribbon(this.badge,182,37,'#175047',false);
        const coin=art.sprite(this.banner,'PocketSeal',35);
        art.show(coin,'yard/board_market_coin');this.medal=coin.node;
        this.prize=uiLabel(this.banner,'',17,'#fff193',true);
        this.prize.node.setPosition(9,1);
        this.banner.active=false;
    }
    update(bank:CoinRain,balance:number,dt:number) {
        const tier=bank.advance(dt,balance);
        if (tier) Sfx.playDeposit(tier);
        const g=this.shine;g.clear();let used=0;
        for(const b of bank.bursts) for(let i=0;i<b.count;i++) {
            const end=flightTime(i);if (b.age>=end) continue;
            if (!this.sprites[used]) {
                const pic=this.art.sprite(this.spray,'Mint',24);
                this.art.show(pic,'yard/board_market_coin');this.sprites.push(pic);
            }
            const node=this.sprites[used++].node;node.active=true;
            const a=b.seed*1.48+i*2.4,spread=(b.count===22?86:b.count===10?58:34)*(.69+.31*Math.cos(i*1.7));
            const toss=tossTime(i),u=Math.min(1,b.age/toss),flight=Math.max(0,(b.age-toss)/(end-toss));
            const w=flight*flight*(2-flight),dx=Math.cos(a)*spread;
            // The spray widens on the way up, then falls before the wallet pulls it in.
            const x=clamp(b.x+dx*u*(2-u),-625,359);
            const height=Math.min(37+spread*.46,Math.max(23,218-b.y));
            const y=b.y+(6+Math.sin(a)*spread*.61)*u+4*u*(1-u)*height;
            const px=x+(POCKET.x-x)*w;
            // Stay below the HUD until the last bend into the pouch.
            const bend=Math.min(73,Math.abs(x-POCKET.x)*.14,Math.max(0,200-y)*.55);
            const py=y+(245-y)*w+bend*4*w*(1-w)+67*w**8;
            const r=(b.count===22?1.06:b.count===10?.87:.68)*(.58+.42*Math.min(1,u*4))*(1-.34*w);
            node.setPosition(px,py);node.angle=18*Math.sin(a+b.age*9)+flight*115;
            node.setScale(r*(.24+.76*Math.abs(Math.cos(a+b.age*10))),r,1);
            if (flight>.1 && i%3===0) {
                g.strokeColor=rgba('#ffdf64',.52);g.lineWidth=2.5;
                g.moveTo(px,py);g.lineTo(px+(x-POCKET.x)*.025,py+(y-POCKET.y)*.025);g.stroke();
            }
        }
        for(let i=used;i<this.sprites.length;i++) this.sprites[i].node.active=false;
        if (bank.pulse>0) {
            const p=1-bank.pulse/.25;
            g.strokeColor=rgba('#fff299',1-p);g.lineWidth=3;
            g.circle(POCKET.x,POCKET.y,20+19*p);g.stroke();
            for(let i=0;i<7;i++) {
                const a=TAU*i/7,r=25+18*p;
                g.fillColor=rgba('#ffed81',1-p);g.circle(POCKET.x+Math.cos(a)*r,POCKET.y+Math.sin(a)*r,3*(1-p));g.fill();
            }
        }
        bank.labels.forEach((l,i)=>{
            if (!this.labels[i]) {
                const label=uiLabel(this.captions,'',16,'#ffdf66',true);label.enableOutline=true;this.labels.push(label);
            }
            const label=this.labels[i],big=l.amount>=100,alpha=clamp((.94-l.age)*3,0,1);
            const pop=Math.sin(Math.min(1,l.age/.22)*Math.PI),scale=1+.24*pop;
            label.node.active=true;label.node.setScale(scale,scale,1);
            label.node.setPosition(clamp(l.x,big?-574:-594,320),Math.min(233,l.y+76+29*l.age+8*pop));
            label.string=`+${l.amount}G`;label.fontSize=big?22:16;label.lineHeight=label.fontSize+5;
            label.color=rgba(big?'#fff9c8':'#ffdf56',alpha);label.outlineWidth=big?3:2;
            label.outlineColor=rgba(big?'#c07108':'#633312',alpha);
        });
        for(let i=bank.labels.length;i<this.labels.length;i++) this.labels[i].node.active=false;
        this.banner.active=bank.banner>0;
        if (this.banner.active) {
            const hot=bank.jackpot>=1000;
            if (hot!==this.hot) {
                this.hot=hot;this.badge.clear();
                ribbon(this.badge,182,37,hot?'#a13a18':'#175047',false);
            }
            this.prize.string=`${bank.caption}  +${bank.jackpot}G`;
            this.prize.fontSize=bank.jackpot>=100000?13:hot || bank.jackpot>=100?15:17;
            const pop=Math.sin(Math.PI*bank.pulse/.25);
            this.medal.setPosition(-78,2+3*pop);this.medal.angle=15*pop;
            // Reserve the two lines above for the shop receipt and combat combo.
            this.banner.setPosition(-530,183-10*Math.max(0,1-bank.banner*5));
            this.banner.setScale(1,Math.min(1,bank.banner*6),1);
        }
    }
}
