import { isPrefabNode, PrefabUI, uiChild, uiPart, placeRuntime } from './PrefabUI';
import { BlockInputEvents, EventTouch, Graphics, Label, Node, UITransform, Vec3 } from 'cc';
import { board, paintSign } from './FarmBoard';
import type { FarmSave } from './FarmSave';
import { THEMES } from './HarvestPass';
import { access, applyLayout, arrange, cost, design, LAYERS, Layout, part, PARTS, PLOTS, quote, STYLES, style } from './Manor';
import { SneakView } from './SneakView';
import { watchPlan, watchLabel } from './Manor';
import { paintPart } from './ManorArt';
import { ribbon } from './MarketArt';
import type { Sim } from './Sim';
import { Sfx } from './Sfx';
import { UIButton, uiButton, uiLabel, uiNode } from './UIKit';
import { hexColor, rgba } from './Utils';
import type { WorldView } from './WorldView';

type Point={x:number;y:number};
const cards=[[456,61],[563,61],[456,-75],[563,-75]];
const cream='#ffe9ba',jade='#246754',brown='#703a21';

export class ManorView {
    private drill?:SneakView;
    private defense:Label;
    private root:Node;
    private draft:Layout;
    private undo:Layout[]=[];
    private theme=0;
    private tab=1;
    private version=0;
    private selected=-1;
    private brush=0;
    private confirm=false;
    private drag?:{index:number;id:number;start:Point;pointer:number};
    private marks:Graphics;
    private ghost:Graphics;
    private themeTitle:Label;
    private hint:Label;
    private bill:Label;
    private balance:Label;
    private house:UIButton;
    private daylight:UIButton;
    private saveButton:UIButton;
    private tabs:UIButton[]=[];
    private samples:{g:Graphics;name:Label;price:Label}[]=[];
    get open() {return this.root.active;}
    constructor(parent:Node,private s:Sim,private world:WorldView,private save:FarmSave) {
        const root=this.root=PrefabUI.mount(parent,'Estate',1280,720); root.name='ManorEditor';root.active=false;
        root.addComponent(BlockInputEvents);
        const frame=uiPart(root, '', Graphics);
        frame.clear();
        for(const [x,y,w,h] of [[-640,266,1280,94],[-640,-360,1280,166],[380,-194,260,460]]) {
            frame.fillColor=hexColor('#173e36');frame.rect(x,y,w,h);frame.fill();
        }
        for(const [y,h] of [[274,78],[-351,147]]) {
            frame.strokeColor=hexColor('#8d713b');frame.lineWidth=1.5;
            frame.roundRect(-630,y,1000,h,13);frame.stroke();
            for(const x of [-619,359]) for(const v of [y+11,y+h-11]) {
                frame.fillColor=hexColor('#6b4127');frame.circle(x,v,5);frame.fill();
                frame.fillColor=hexColor('#f6be62');frame.circle(x,v+1,3);frame.fill();
            }
        }
        for(const y of [264,-196]) {
            frame.fillColor=hexColor('#48291e');frame.rect(-640,y-2,1024,7);frame.fill();
            frame.fillColor=hexColor('#d99b49');frame.rect(-640,y,1024,3);frame.fill();
        }
        const label=(value:string,x:number,y:number,size=16,c=cream)=>{
            const l=uiLabel(root,value,size,c,true);placeRuntime(l.node,x,y);return l;
        };
        const btn=(name:string,value:string,x:number,y:number,w:number,fn:()=>void,c=jade,h=46)=>{
            const b=uiButton(root,'Manor_'+name,w,h,value,c,()=>{if(!this.drag)fn();},paintSign);
              placeRuntime(b.node,x,y);
              if (!isPrefabNode(b.label.node)) { if (!isPrefabNode(b.label.node)) b.label.fontSize = 16;if (!isPrefabNode(b.label.node)) b.label.lineHeight = 21; }
              return b;
        };
        board(root,world.art,'ManorShop','stall',510,-42,252,612);
        this.marks=uiPart(uiChild(root, 'PlotRings'), '', Graphics);
        // One hit surface includes the shelf and the whole yard: a drag can cross their boundary.
        const field=uiNode('ManorField',root,1280,720);
        field.on(Node.EventType.TOUCH_START,(e:EventTouch)=>this.begin(e));
        field.on(Node.EventType.TOUCH_MOVE,(e:EventTouch)=>this.move(e));
        field.on(Node.EventType.TOUCH_END,(e:EventTouch)=>this.end(e));
        field.on(Node.EventType.TOUCH_CANCEL,()=>this.stop());
        const crest=world.art.sprite(root,'ManorCrest',68);placeRuntime(crest.node,-587,312);world.art.show(crest,'yard/board_icon_barn');
        label('我的庄园',-474,313,28,'#ffda7e');
        this.house=btn('House','',-252,312,221,()=>this.nextHouse(),'#78472a',53);
        this.daylight=btn('Light','预览夜景',-68,312,126,()=>{
            world.previewNight=!world.previewNight;
            this.daylight.updateText(world.previewNight?'预览白天':'预览夜景');
        },'#36516e');
        this.defense=label('',-130,-253,15,'#b9e4c4');
        btn('Drill','试防',61,312,106,()=>this.tryLayout(),'#90422a');
        this.balance=label('',224,312,19,'#ffdb78');
        label('布置图册',510,312,24,'#ffda7e');
        this.themeTitle=label('',510,204,20);
        btn('Prev','‹',421,204,39,()=>this.changeTheme(-1),brown,38);
        btn('Next','›',598,204,39,()=>this.changeTheme(1),brown,38);
        LAYERS.forEach((title,i)=>{
            const tab=uiButton(root,'Manor_Layer'+i,69,39,title,jade,()=>{if(this.drag)return;this.tab=i;this.brush=0;this.refresh();},ribbon);
            placeRuntime(tab.node,438+i*72,151);if (!isPrefabNode(tab.label.node)) tab.label.fontSize = 16;this.tabs.push(tab);
        });
        cards.forEach(([x,y],i)=>{
            const g=uiPart(uiChild(root, 'Sample'+i), '', Graphics);
            this.samples.push({g,name:label('',x,y-27,15),price:label('',x,y-48,13,'#ffe487')});
        });
        this.bill=label('',510,-233,15,brown);this.bill.lineHeight=21;
        this.saveButton=btn('Save','保存布置',510,-290,188,()=>this.commit(),jade,48);
        this.hint=label('',-130,-226,17,'#ffdfa0');
        btn('Suggest','一键搭配',-521,-291,171,()=>{
            this.push();this.draft=arrange(this.s,this.theme,this.version++,this.draft.skin);
            this.selected=-1;this.brush=0;this.refresh('试摆整套 · 再点可换布局，保存后生效');
        },'#a3531e',53);
        btn('Undo','撤销',-336,-291,134,()=>{
            const old=this.undo.pop();if(old) this.draft=old;
            this.brush=0;this.refresh(old?'已撤销上一步':'没有可撤销的操作');
        });
        btn('Remove','收起本层',-163,-291,153,()=>{
            if(this.selected<0 || !this.draft.decor[this.selected*3+this.tab])return this.refresh('先点一个已摆放的部件');
            this.push();this.draft.decor[this.selected*3+this.tab]=0;this.brush=0;this.refresh();
        },brown);
        btn('Clear','清空试摆',14,-291,142,()=>{
            this.push();this.draft.decor.fill(0);this.brush=0;this.refresh('已清空试摆，解锁的部件会保留');
        },brown);
        btn('Cancel','取消并返回',236,-291,176,()=>this.close(),'#803d2b');
        this.ghost=uiPart(uiChild(root, 'DragSample'), '', Graphics);
    }
    update(){if(this.drill?.open)this.drill.update();}
    private tryLayout(){
        if(this.drill?.open)return;
        if(!this.drill)this.drill=new SneakView(this.root,null,this.world.art,()=>this.refresh('试防结束 · 保存布置后到村庄地图同步全村'));
        const watch=watchPlan(this.draft.decor);
        this.drill.show({x:0,y:0,level:this.s.farm.level,
            yard:{id:'home',name:'自家试防',revision:0,trap:this.s.album.mine.trap,hens:3,losses:0,watch},
            preview:{...this.draft,chapter:this.s.region.index,birds:this.s.chickens.length,guards:[]}},
            won=>won?'成功穿过自家防线 · 换个灯位或移动稻草人再试试':'防线守住了 · 返回继续试摆');
    }
    show() {
        if(this.open || access(this.s))return;
        this.world.previewNight=false;this.daylight.updateText('预览夜景');
        this.draft={decor:this.s.manor.decor.slice(),skin:this.s.pass.skin};
        const first=this.draft.decor.find(Boolean);
        this.theme=first?style(first):0;this.tab=1;this.version=0;
        this.selected=-1;this.brush=0;this.undo=[];this.root.active=true;this.refresh();
    }
    private close(){this.stop();this.world.preview=null;this.root.active=false;}
    private push(){
        if(this.undo.length>=30)this.undo.shift();
        this.undo.push({decor:this.draft.decor.slice(),skin:this.draft.skin});
    }
    private nextHouse() {
        const ids=[0,...THEMES.map((_,i)=>i+1).filter(n=>this.s.pass.houses & (1<<(n-1)))];
        if(ids.length===1)return this.refresh('赛季手册达到翡翠段位可领取鸡舍外观和同主题布置');
        this.push();this.draft.skin=ids[(ids.indexOf(this.draft.skin)+1)%ids.length];this.refresh();
    }
    private changeTheme(dir:number) {
        this.theme=(this.theme+dir+STYLES.length)%STYLES.length;
        this.version=this.brush=0;this.refresh();
    }
    private point(e:EventTouch) {
        const p=e.getUILocation();return this.root.getComponent(UITransform)!.convertToNodeSpaceAR(new Vec3(p.x,p.y,0));
    }
    private plot(p:Point){return PLOTS.findIndex(([x,y])=>Math.abs(x-p.x)<=54 && Math.abs(y-p.y)<=49);}
    private begin(e:EventTouch) {
        if(this.drag)return;
        const p=this.point(e),i=cards.findIndex(([x,y])=>Math.abs(x-p.x)<52 && Math.abs(y-p.y)<64);
        const index=this.plot(p);
        if(i<0 && index<0)return;
        const id=i>=0?part(this.theme,this.tab,i):this.draft.decor[index*3+this.tab];
        this.drag={index,id,start:p,pointer:e.getID()};
    }
    private move(e:EventTouch) {
        const d=this.drag;if(!d || d.pointer!==e.getID() || !d.id)return;
        const p=this.point(e);this.ghost.clear();paintPart(this.ghost,d.id,p.x,p.y+22,.86);
        this.rings(this.plot(p));
    }
    private stop(){this.drag=undefined;this.ghost.clear();if(this.open)this.rings();}
    private end(e:EventTouch) {
        const d=this.drag;if(!d || d.pointer!==e.getID())return;
        this.stop();const p=this.point(e),to=this.plot(p);
        const moved=Math.hypot(p.x-d.start.x,p.y-d.start.y)>10;
        if(d.index<0 && !moved) {
            this.brush=this.brush===d.id?0:d.id;
            return this.refresh(this.brush?`已选${PARTS[design(d.id)]} · 点选一处布置位放下`:'');
        }
        if(to<0)return this.refresh('已取消拖动 · 请放到亮圈内');
        this.selected=to;
        const target=to*3+this.tab,from=d.index*3+this.tab;
        const id=moved?d.id:this.brush;
        if(id && (d.index<0 || !moved || to!==d.index) && this.draft.decor[target]!==id) {
            this.push();
            if(moved && d.index>=0)this.draft.decor[from]=this.draft.decor[target];
            this.draft.decor[target]=id;
        }
        this.brush=0;this.refresh();
    }
    private rings(hover=-1) {
        const g=this.marks;g.clear();
        PLOTS.forEach(([x,y],i)=>{
            const active=i===hover || (hover<0 && i===this.selected),empty=!this.draft.decor.slice(i*3,i*3+3).some(Boolean);
            g.lineWidth=active?3:1.8;g.strokeColor=rgba(active?'#ffe568':'#fff5c5',active?1:.79);
            g.ellipse(x,y-20,48,15);g.stroke();
            if(empty){
                g.fillColor=rgba(active?'#a5521d':'#154738',.88);g.circle(x,y-17,12);g.fill();
                g.fillColor=hexColor('#fff2bc');g.rect(x-6,y-18,12,2);g.rect(x-1,y-23,2,12);g.fill();
            }
        });
    }
    private refresh(message='') {
        this.confirm=false;this.world.preview=this.draft;this.rings();
        const look=this.draft.skin;
        this.defense.string=watchLabel(watchPlan(this.draft.decor))+'   |   双盏灯上下换向，稻草人左右调岗 · 同类只取首件，上排优先、从左到右';
        this.balance.string=`可用金币   ${this.s.gold} G`;
        this.house.updateText(`鸡舍 · ${look?THEMES[look-1].house:'原始外观'}  ›`);
        this.themeTitle.string=STYLES[this.theme];
        this.tabs.forEach((b,i)=>b.updateBg(i===this.tab?'#a3451b':jade));
        this.samples.forEach(({g,name,price},i)=>{
            const [x,y]=cards[i],id=part(this.theme,this.tab,i),fee=cost(this.s,id);
            g.clear();g.fillColor=rgba(this.brush===id?'#995524':'#143e38',.95);g.roundRect(x-50,y-61,100,122,14);g.fill();
            g.strokeColor=hexColor(this.brush===id?'#ffd865':'#9b7747');g.lineWidth=this.brush===id?3:1.4;
            g.roundRect(x-50,y-61,100,122,14);g.stroke();
            g.fillColor=rgba('#ffe4a3',.15);g.ellipse(x,y+18,41,33);g.fill();
            paintPart(g,id,x,y+16,this.tab===0?.78:.81);
            name.string=PARTS[design(id)];price.string=!fee?'已拥有':this.draft.decor.includes(id)?'试摆中':`${fee} G`;
        });
        const {buys,total}=quote(this.s,this.draft);
        this.bill.string=total?`新解锁 ${buys.length} 款 · ${total} G\n同款只扣一次`:'已拥有的部件\n可重复摆放';
        this.saveButton.updateText(total?`解锁并保存  ${total}G`:'保存布置');
        this.saveButton.updateBg(total>this.s.gold?'#785344':jade);
        const id=this.selected>=0?this.draft.decor[this.selected*3+this.tab]:0;
        this.hint.string=message || (id?`已选 ${STYLES[style(id)]} · ${PARTS[design(id)]}　拖动换位，或收起本层`:'拖动右侧部件到亮圈内，或先选部件再点位置 · 每处可叠放三层');
    }
    private commit() {
        const {total}=quote(this.s,this.draft);
        if (total>this.s.gold)return this.refresh(`还差 ${total-this.s.gold}G · 可撤销或改用已拥有的部件`);
        if(total && !this.confirm) {
            this.confirm=true;this.saveButton.updateText(`确认支付 ${total}G`);
            this.hint.string=`确认后剩余 ${this.s.gold-total}G · 解锁永久保留，重建后仍可使用`;return;
        }
        const error=applyLayout(this.s,this.draft,()=>this.save.flush());
        if(error)return this.refresh(error);
        this.close();Sfx.playTreasure();this.s.addFloatText('庄园布置已保存',-100,122,'#fff09e',19);
    }
}
