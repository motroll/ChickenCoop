import { Label, Node } from 'cc';
import { isPrefabNode, PrefabUI, placeRuntime } from './PrefabUI';
import { board, paintSign } from './FarmBoard';
import { GuardArt } from './GuardArt';
import { BREEDS, Farm, LEGACY_COST, PATHS } from './Growth';
import { uiButton, UIButton, uiLabel } from './UIKit';
import type { FarmSave } from './FarmSave';
import type { Sim } from './Sim';

function effect(f:Farm,path:number,generation:number) {
    const n=f.boost(path,generation);
    return ['',`产蛋速度 +${n}%`,`孵化与成长速度 +${n}% · 每只成年鸡护卫伤害 +${Math.max(2,Math.floor(n/4))}%（最多 +12%）`,`每波修复 ${n} 点耐久`][path];
}

export class LegacyView {
    readonly node:Node;
    private title:Label;
    private summary:Label;
    private breeder:Label;
    private note:Label;
    private options:UIButton[]=[];
    private back:UIButton;
    private confirm:UIButton;
    private choice=0;
    private generation=0;
    constructor(parent:Node,private s:Sim,private save:FarmSave,art:GuardArt,back:()=>void,done:()=>void) {
        const root=PrefabUI.mount(parent,'Legacy',1280,720); const panel=board(root,art,'LegacyBoard','oak',0,0,936,640); this.node=root;
        const text=(value:string,y:number,size:number,color='#fff1cc')=>{
            const l=uiLabel(panel,value,size,color,true);
            if (!isPrefabNode(l.node)) l.lineHeight=size+7;
            placeRuntime(l.node,0,y);
            return l;
        };
        this.title=text('',255,23,'#ffdf92');
        this.summary=text('',194,16);
        for (let i=1;i<=3;i++) {
            const x=(i-2)*269;
            const icon=art.sprite(panel,'PathArt_'+i,72);placeRuntime(icon.node,x,122);
            art.show(icon,['','yard/hen_gold','yard/chick_gold','yard/house_1'][i]);
            const b=uiButton(panel,'Path_'+i,248,74,'','#326154',()=>{
                this.choice=i;this.generation=s.farm.generation;this.paint();
            },paintSign);
            if (!isPrefabNode(b.label.node)) b.label.fontSize = 16;if (!isPrefabNode(b.label.node)) b.label.lineHeight = 23;placeRuntime(b.node,x,41);this.options.push(b);
        }
        text('每代可改选一项，替换上一代效果。加成在第 3 次传承达到上限。',-26,15,'#a9e9d4');
        text('保留  ·  农场等级、永久建筑、图鉴、装备、转职、卡册和指定种鸡',-66,16);
        this.breeder=text('',-99,15,'#ffd29b');
        this.note=text('',-184,16,'#69331d');
        this.back=uiButton(panel,'LegacyBack',206,46,'返回成长','#325e68',()=>{
            if (this.choice) {this.choice=0;this.paint();} else back();
        },paintSign);
        this.confirm=uiButton(panel,'LegacyConfirm',254,46,'','#a24528',()=>{
            if (!this.choice || s.legacyBlock) return;
            if (!save.inherit(this.choice,this.generation)) {
                this.choice=0; this.paint();this.note.string='传承未完成，请检查存档空间和当前进度';return;
            }
            this.node.active=false;done();
        },paintSign);
        placeRuntime(this.confirm.node,136,-235);
    }
    open() {this.node.active=true;this.choice=0;this.paint();}
    private paint() {
        const f=this.s.farm,k=this.choice;
        this.title.string=`农场传承  ·  第 ${f.generation+1} 代     声望 ${f.reputation} / ${LEGACY_COST}`;
        this.summary.string=(f.path?`当前 · ${PATHS[f.path]}  ${effect(f,f.path,f.generation)}`:'满级后，每获得 1 点经验可积累 1 点声望')+'    ｜    选择下一代的经营方向';
        this.options.forEach((b,i)=>{
            b.updateBg(k===i+1?'#a55020':'#24604f');b.mark(k===i+1);
            b.updateText(`${k===i+1?'已选 · ':''}${PATHS[i+1]}\n${effect(f,i+1,f.generation+1)}`);
        });
        const hen=this.s.chickens.find(c=>c.breeder && c.type==='adult');
        this.breeder.string=`${hen?'带走 1 只'+BREEDS[hen.breed].name:'未指定种鸡'}  ·  其余鸡群、蛋、金币、阵容、加固和本局强化重置`;
        this.note.string=this.s.legacyBlock || (k?`消耗 ${LEGACY_COST} 声望传承「${PATHS[k]}」，从第 1 波重新开始。此操作无法撤销。`:'选择经营方向后，再确认是否从第 1 波重建');
        this.confirm.node.active=!!k && !this.s.legacyBlock;
        this.confirm.updateText(`确认传承 · ${PATHS[k]}`);
        this.back.updateText(k?'取消选择':'返回成长');
        placeRuntime(this.back.node,this.confirm.node.active?-136:0,-235);
    }
}
