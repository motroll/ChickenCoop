import { ACTION_TIME } from './Config';
import type { CrystalShot } from './Sim';
import type { Graphics, Node } from 'cc';
import type { Enemy, Tower, TowerType } from './Types';
import { clamp, rgba, TAU } from './Utils';

// Local motion in pixels and degrees. Preserve the origin at the feet when the body stretches.
//                         rhythm, idle tilt, lunge, lift, pitch, stretch, accent
const gestures:Record<TowerType,[number,number,number,number,number,number,string]>={
    trap:      [2.7, 1.1,  6,  7,  -9, -.10, '#c6ed69'],
    popcorn:   [3.3, 2.2, -3,  3,   7,  .09, '#ffcf47'],
    slingshot: [2.1, 1.4, -3,  6,  11,  .05, '#bdefff'],
    tesla:     [2.3, 1.2,  0,  6,   4,  .11, '#cfb6ff'],
    laser:     [3.1, 1.6, -2,  2,   5, -.04, '#ffc2d6'],
    frost:     [2.8, 2.2,  5,  2,  -9,  .07, '#91f7ff'],
    bull:      [1.8,  .8,  7,  0, -12, -.12, '#ffb557'],
    fox:       [2.4, 1.7,  6,  5,  -7,  .06, '#ff8854'],
};

function glint(g:Graphics,x:number,y:number,r:number,color:string,alpha:number) {
    g.fillColor=rgba(color,alpha);g.moveTo(x,y+r);g.lineTo(x+r*.3,y+r*.24);
    g.lineTo(x+r*.85,y);g.lineTo(x+r*.3,y-r*.24);g.lineTo(x,y-r);
    g.lineTo(x-r*.3,y-r*.24);g.lineTo(x-r*.85,y);g.lineTo(x-r*.3,y+r*.24);g.close();g.fill();
}

// Signed thirds of the part's travel: -3 is fully drawn back, 0 is the original
// illustration, +3 is the release. The six nonzero poses are baked by guard_poses.py.
export function guardPose(t:Tower, time:number): number {
    if (t.dazed) return 0;
    if (t.recoilTimer > 0) {
        const p = 1 - t.recoilTimer / ACTION_TIME.guard;
        // Quick release, longer recovery. Fast repeaters use a smaller stroke.
        const peak = t.type === 'laser' || t.type === 'popcorn' ? 2 : 3;
        return p < .10 ? 1 : p < .21 ? 2 : p < .54 ? peak : p < .74 ? 2 : p < .92 ? 1 : 0;
    }
    if (t.targetEnemyId != null) {
        const lead = Math.min(.24, t.fireRate * .32);
        if (lead < .1 || t.cooldownTimer >= lead || t.cooldownTimer <= 0) return 0;
        return -Math.ceil(3 * (1 - t.cooldownTimer / lead));
    }
    // Idle accents are sparse and staggered, even for a row of identical guards.
    const cycle = 3.4 + (t.id % 5)*.31;
    const phase = (time + t.id*1.618) % cycle;
    if (phase >= 1.05) return 0;
    const turn = Math.sin(phase * TAU / 1.05);
    switch (t.type) {
        case 'fox': return Math.round(turn*2);
        case 'slingshot': case 'frost': return Math.round(Math.max(0,turn)*2);
        case 'tesla': case 'bull': return -Math.round(Math.max(0,turn)*2);
        case 'trap': return -Math.round(Math.max(0,turn));
        default: return Math.round(turn);
    }
}

export function moveGuard(node:Node,g:Graphics,t:Tower,cy:number,size:number,time:number) {
    const [rate,sway,reach,lift,pitch,stretch,color]=gestures[t.type];
    const phase=time*rate+t.id*2.39996;
    const dir=Math.cos(t.angle)<0?-1:1;
    const dazed=!!t.dazed, idle=!t.targetEnemyId && !dazed && !t.recoilTimer;
    const breathe=idle?Math.sin(phase)*.016:0;
    // A quick impulse and a slower recovery, with a quiet tail between rapid attacks.
    const p=clamp(1-t.recoilTimer/ACTION_TIME.guard,0,1);
    const kick=dazed?0:Math.max(0,1-p*1.18)**2*(.55+5*p);
    const small=size<75?.50:.78;
    const step=idle?Math.max(0,Math.sin(phase*.48)-.89)/.11:0;
    const hop=t.type==='trap'||t.type==='laser'?step*3:0;
    const scan=t.type==='slingshot'?step*4:t.type==='frost'?-step*3:0;
    const squash=breathe+stretch*kick*.60-(dazed?.07:0);
    // A charge breaks the stance, not the purchased spot. Ease back to the pedestal.
    const offset=t.shove?32*Math.sin(Math.PI*Math.pow(1-t.shove.left/.58,.5)):0;
    const x=t.x+dir*reach*kick*small+offset*Math.cos(t.shove?.angle||0);
    const y=cy+size*.39*squash+(lift*kick+hop)*small+offset*Math.sin(t.shove?.angle||0);
    const scale=size/80;
    node.setPosition(x,y);
    node.setScale(dir*scale*(1-squash*.58),scale*(1+squash),1);
    node.angle=dir*(dazed?-8:idle?sway*.7*Math.sin(phase*.71)+scan:pitch*kick*.55);
    if (dazed || p>=.68 || !t.targetEnemyId) return;
    const a=1-p/.68, u=x+dir*size*.32, v=y+size*.19;
    if (t.type==='bull') {
        // The iron bull needs a readable wind-up and a heavy release, not only a
        // sprite swap. Dust kicks outward on the first half of the strike and
        // the front arc makes the impact direction legible at small scale.
        g.fillColor=rgba(color,a*.75);
        for (const side of [-1,1]) {g.ellipse(t.x+side*(21+p*16),t.y-4+p*8,5,3);g.fill();}
        g.strokeColor=rgba('#ffe29a',a*.8);g.lineWidth=2.5;
        const front=t.x+dir*(18+p*24), spread=10+p*9;
        g.moveTo(front-dir*spread,t.y+5+p*7);
        g.lineTo(front,t.y-5-p*4);
        g.lineTo(front+dir*spread,t.y+5+p*7);
        g.stroke();
    } else if (t.type==='tesla') {
        g.strokeColor=rgba(color,a);g.lineWidth=2.5;
        for (const d of [-1,1]) {
            g.moveTo(x+d*17,y+17);g.lineTo(x+d*28,y+30);g.lineTo(x+d*21,y+30);g.lineTo(x+d*33,y+41);g.stroke();
        }
    } else if (t.type==='trap'||t.type==='frost') {
        g.strokeColor=rgba(color,a);g.lineWidth=2;
        for(let j=-1;j<=1;j++) {
            g.moveTo(u,v+j*3);g.lineTo(u+dir*(7+12*p),v+j*(8+5*p));g.stroke();
        }
    } else if (t.type==='laser') {
        // Give the crystal rabbit a distinct charge beat before the projectile
        // leaves. The existing crystal shot handles the flight and impact; this
        // cue fills the missing anticipation frame.
        const charge=Math.max(0,1-p/.68), pulse=1+Math.sin(p*TAU*1.5)*.16;
        g.fillColor=rgba('#ff6596',a*.28);g.circle(u+dir*p*8,v+p*5,(8+charge*8)*pulse);g.fill();
        g.strokeColor=rgba('#fff2c8',a*.9);g.lineWidth=2;
        glint(g,u+dir*p*8,v+p*5,7+charge*5,'#ff9dc1',a*.8);
    } else glint(g,u+dir*p*12,v+p*9,9*a+1,color,a);
}

// The ruby sits just forward of the chest in all three rabbit costumes.
export function drawCrystal(g:Graphics,shot:CrystalShot,burst:number) {
    const {x,y,side,tx,ty,flight,age,target,size}=shot;
    const sx=x+side*size*.216, sy=y+size*.245-10;
    const end=ty+(target.isAir?14:5);
    const dx=tx-sx,dy=end-sy,d=Math.hypot(dx,dy);
    const p=Math.min(1,age/flight),lift=Math.max(8,Math.min(18,d*.09));
    const pink=shot.source.level>=5?'#ffbd4d':'#ff6596';
    if (p<.65) {
        const a=1-p/.65;
        g.fillColor=rgba('#ff5488',a*.46);g.circle(sx,sy,12*a+4);g.fill();
        glint(g,sx,sy,13*a+3,'#fff9c8',a);
    }
    if (p<1) {
        // A short tapered comet, never a line stretching back to the guard.
        const at=(t:number)=>sy+dy*t+4*lift*t*(1-t);
        const u=sx+dx*p,v=at(p),angle=Math.atan2(dy+4*lift*(1-2*p),dx);
        const a=Math.cos(angle),b=Math.sin(angle);
        for(let k=3;k>0;k--) {
            const t=p-k*Math.min(.12,9/Math.max(1,d));if(t<=0)continue;
            g.fillColor=rgba(pink,.92-.2*k);g.circle(sx+dx*t,at(t),6-k);g.fill();
        }
        const gem=(r:number,color:string)=>{
            g.fillColor=rgba(color,1);g.moveTo(u+a*r,v+b*r);
            g.lineTo(u-b*r*.59,v+a*r*.59);g.lineTo(u-a*r,v-b*r);
            g.lineTo(u+b*r*.59,v-a*r*.59);g.close();g.fill();
        };
        gem(13,'#692341');gem(10,pink);gem(6,'#fffbd9');
        return;
    }
    const k=(age-flight)/burst,alpha=1-k;
    glint(g,tx,end,14*alpha+2,'#fff4be',alpha);
    for(let i=0;i<5;i++) {
        const a=i*TAU/5+.5, r=6+k*16;
        glint(g,tx+Math.cos(a)*r,end+Math.sin(a)*r,5*alpha+1,i%2?pink:'#ffe897',alpha);
    }
}

export function moveIntruder(node:Node,g:Graphics,e:Enemy,size:number,y:number,sinceBite:number,boss:boolean) {
    const dir=Math.cos(e.angle)<0?-1:1;
    const hit=clamp(e.hitFlashTimer/ACTION_TIME.hit,0,1);
    const recoil=hit*hit*(boss?.48:1);
    const bite=sinceBite<.24 ? Math.sin(Math.PI*sinceBite/.24) : 0;
    const pull=e.atkTimer>0 && !e.stunTimer && !e.frozen?clamp(1-(e.atkCooldown-e.atkTimer)/.18,0,1):0;
    const shove=8*bite-4*pull-5*recoil;
    const scale=size/56, flatten=.13*recoil+.07*pull;
    node.angle=dir*(10*recoil+5*pull-(e.isAir?15:9)*bite);
    node.setPosition(e.x+Math.cos(e.angle)*shove,y+Math.sin(e.angle)*shove+(e.isAir?-4:2)*bite);
    node.setScale(dir*scale*(1+flatten*.55),scale*(1-flatten),1);
    if (hit>.3) {
        const x=e.x+dir*size*.24, v=y+size*.15;
        for (let i=0;i<3;i++) {
            const angle=i*TAU/3+.5, d=8+(1-hit)*14;
            glint(g,x+d*Math.cos(angle),v+d*Math.sin(angle),hit*(i?4:7),'#fff0a2',hit);
        }
    }
}
