import { isPrefabNode, placeRuntime } from './PrefabUI';
import { Graphics, Label, Node, Sprite } from 'cc';
import { board, paintSign } from './FarmBoard';
import { GuardArt, guardFrame } from './GuardArt';
import { uiButton, UIButton, uiLabel, uiNode } from './UIKit';
import { rgba } from './Utils';
import { CONFIG } from './Config';
import { MUTANTS } from './Adventure';
import { armor, breedRare, GUARDS, Job, JOBS, MASTERY, power, Project, PROJECTS, recipeBlock, RECIPES, SPECIALTY, train, upgrade } from './Estate';
import type { FarmSave } from './FarmSave';
import type { Sim } from './Sim';
import { Sfx } from './Sfx';

const jade='#16755a', amber='#a55120', gray='#4d6059', blue='#315777';
export class EstateView {
    readonly node:Node;
    private title:Label;
    private note:Label;
    private guard=0;
    private recipe=0;
    private names:Label[]=[];
    private details:Label[]=[];
    private portraits:Sprite[]=[];
    private works: UIButton[]=[];
    private quotes: number[]=[];
    private jobs: UIButton[]=[];
    private hatch:UIButton;
    constructor(parent:Node, private s:Sim, private save:FarmSave, private art:GuardArt, back:()=>void) {
        const panel=this.node=board(parent,art,'EstateBoard','oak',0,0,936,640);
        const text=(x:number,y:number,size:number,color:string,bold=false)=>{
            const l=uiLabel(panel,'',size,color,bold);
            if (!isPrefabNode(l.node)) l.lineHeight=size+6;
            placeRuntime(l.node,x,y);
            return l;
        };
        const button=(id:string,x:number,y:number,w:number,h:number,title:string,fn:()=>void)=>{
            const b=uiButton(panel,id,w,h,title,jade,fn,paintSign);placeRuntime(b.node,x,y);
            if (!isPrefabNode(b.label.node)) if (!isPrefabNode(b.label.node)) b.label.fontSize = 15;
            return b;
        };
        this.title=text(0,258,23,'#ffe3a1',true);
        const divNode = uiNode('Dividers', panel);
        const g = divNode.getComponent(Graphics) || divNode.addComponent(Graphics);
        g.clear();
        const rows=[176,88,-4,-99];
        rows.forEach((y,i)=>{
            if(i) {g.fillColor=rgba('#edcf92',.32);g.rect(-392,y+46,784,1);g.fill();}
            const pic=art.sprite(panel,'EstateIcon_'+i,68);placeRuntime(pic.node,-322,y);this.portraits.push(pic);
            this.names.push(text(-161,y,17,'#ffde8a',true));
            this.details.push(text(68,y,15,'#dcf5dd'));
            if (i<2) return;
            for (const d of [-1,1]) {
                const b=button(`Cycle_${i}_${d}`,-322+62*d,y,42,45,d<0?'‹':'›',()=>{
                    if(i===2)this.guard=(this.guard+GUARDS.length+d)%GUARDS.length;
                    else this.recipe=(this.recipe+RECIPES.length+d)%RECIPES.length;
                    this.paint();
                });
                if (!isPrefabNode(b.label.node)) b.label.fontSize = 24;b.updateBg(blue);
            }
        });
        art.show(this.portraits[0],'yard/chick_gold');art.show(this.portraits[1],'yard/house_1');
        (['nursery','pasture'] as Project[]).forEach((key,i)=>{
            this.works.push(button('Build_'+key,311,rows[i],199,54,'',()=>{
                const spec=PROJECTS[key], rank=this.quotes[i];
                if (upgrade(s,key,rank)) this.commit(`${spec.name}已升至 ${rank+1} 级 · 重建后保留`);
                else this.paint(!s.arranging?'请在备战时建设':rank>=spec.levels.length?'已完成全部建设':s.farm.level<spec.levels[rank]?`农场 Lv.${spec.levels[rank]} 可建设`:`升级需要 ${spec.prices[rank]}G`);
            }));
        });
        (['vanguard','warden'] as Job[]).forEach((job,i)=>{
            this.jobs.push(button('Train_'+job,260+i*103,rows[2],98,50,'',()=>{
                const type=GUARDS[this.guard], p=s.book.training, active=p?.type===type && p.job===job;
                if(train(s,active?null:{type,job})) this.commit(active?'已取消转职':`${CONFIG.TOWERS[type].name}全队转为${JOBS[job]} · 备战时可免费更换`);
                else this.paint(s.farm.level<SPECIALTY?`农场 Lv.${SPECIALTY} 开放转职`:'请在备战时转职');
            }));
        });
        this.hatch=button('HatchRare',311,rows[3],199,54,'',()=>{
            if (breedRare(s,this.recipe)) this.commit(`${MUTANTS[RECIPES[this.recipe].key][0]}已入孵 · 出壳自动锁定，请记得饲养`);
            else this.paint(recipeBlock(s,this.recipe));
        });
        this.note=text(0,-189,15,'#61301e',true);
        button('EstateBack',0,-236,208,44,'返回成长',back);
    }
    open() {
        this.node.active=true;
        if (this.s.book.training) this.guard=GUARDS.indexOf(this.s.book.training.type);
        this.paint();
    }
    private commit(message:string) {
        Sfx.playBuild();this.paint(this.save.flush()?message:'本机存档失败，请检查剩余空间');
    }
    private paint(message='') {
        const s=this.s, f=s.farm, ready=s.arranging;
        this.title.string=`庄园建设     Lv.${f.level}     ·     ${s.gold}G     ·     普通蛋 ${s.commonEggs.length} 枚`;
        (['nursery','pasture'] as Project[]).forEach((key,i)=>{
            const rank=this.quotes[i]=f[key], spec=PROJECTS[key], level=spec.levels[rank], cost=spec.prices[rank];
            this.names[i].string=`${spec.name}  ${rank} / 3`;
            this.details[i].string=i===0 ? `孵化与成长速度 +${rank*10}%\n每级再加 10%` : `鸡位 +${rank*4} · 总容量 ${s.nestCapacity} 只\n每级增 4 位，扩大活动范围`;
            this.works[i].updateText(!level?'已建成':level>f.level?`Lv.${level} · ${cost}G`:`${rank?'升级':'建造'} · ${cost}G`);
            this.works[i].updateBg(ready && f.level>=level && s.gold>=cost ? jade : gray);
        });
        const type=GUARDS[this.guard], job=s.book.training;
        this.art.show(this.portraits[2],guardFrame(type,5));
        this.names[2].string=`${CONFIG.TOWERS[type].name} · 转职\n${job?'在任：'+CONFIG.TOWERS[job.type].name+JOBS[job.job]:'尚未任命'}`;
        this.details[2].string=`先锋：伤害 +${power(f.level)}%，战损 +20%\n守备：战损 −${armor(f.level)}%，伤害 −5%`;
        this.jobs.forEach((b,i)=>{
            const key=i?'warden':'vanguard', active=job?.type===type && job.job===key;
            b.updateText(f.level<SPECIALTY?`${JOBS[key]} Lv.${SPECIALTY}`:active?'取消'+JOBS[key]:JOBS[key]);
            b.updateBg(!ready || f.level<SPECIALTY ? gray : active ? amber : blue);b.mark(active);
        });
        const r=RECIPES[this.recipe], [name,desc]=MUTANTS[r.key], block=recipeBlock(s,this.recipe);
        this.art.show(this.portraits[3],'yard/rare_'+r.key);
        this.names[3].string=`${name} · 定向培育\n${r.eggs} 枚蛋 + ${r.cost}G`;
        this.details[3].string=`${desc}\n指定出壳 · 不消耗自然保底`;
        this.hatch.updateText(block || '入孵 · '+name);this.hatch.updateBg(block?gray:amber);
        this.note.string=message || (!ready?'战斗中可预览，备战时可操作':`建筑永久保留 · 同时转职一种护卫${f.level<MASTERY?'，Lv.'+MASTERY+' 精通':'，已精通'} · 重建会清空孵化中的蛋`);
    }
}
