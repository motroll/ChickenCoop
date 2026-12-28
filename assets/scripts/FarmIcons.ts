import { Graphics, Node } from 'cc';
import { UI, uiNode } from './UIKit';
import { METALS } from './HenOutfit';
import { hexColor } from './Utils';

export const PART_ICONS = ['crown','claw','armor','boots'] as const;
export const SKILL_ICONS = ['peck','shield','taunt','blood','shout','rally'] as const;
export const MATERIAL_ICONS = ['feather','bone','plume'] as const;
type Icon = typeof PART_ICONS[number] | typeof SKILL_ICONS[number] | typeof MATERIAL_ICONS[number] | 'coin' | 'egg' | 'coop';

/** One 32px design box. No font glyphs or texture loads; redraw only on quality changes. */
export function farmIcon(parent:Node,key:Icon,x:number,y:number){
    const node=uiNode('Icon_'+key,parent,32,32);node.setPosition(x,y);
    const g=node.getComponent(Graphics) || node.addComponent(Graphics),c=UI.color;g.clear();
    const line=(color:string,w:number,...points:number[])=>{
        g.strokeColor=hexColor(color);g.lineWidth=w;
        g.moveTo(points[0],points[1]);
        for(let i=2;i<points.length;i+=2)g.lineTo(points[i],points[i+1]);
        g.stroke();
    };
    const shape=(fill:string,...p:number[])=>{
        g.fillColor=hexColor(fill);g.moveTo(p[0],p[1]);
        for(let i=2;i<p.length;i+=2)g.lineTo(p[i],p[i+1]);
        g.close();g.fill();line(c.ink,1.8,...p,p[0],p[1]);
    };
    const disk=(color:string,x:number,y:number,r:number)=>{
        g.fillColor=hexColor(color);g.circle(x,y,r);g.fill();
    };
    const {text:ivory,gold,ink,blue,danger:red}=c;
    switch(key){
        case 'crown':
            shape(gold,-10,-7,-13,8,-5,3,0,12,5,3,13,8,10,-7);
            shape(c.rim,-10,-5,10,-5,10,-10,-10,-10);
            disk(red,0,0,3);break;
        case 'claw':
            for(const x of [-7,0,7])shape(ivory,x-5,10,x+2,8,x+4,0,x-1,-11,x-1,-1);
            break;
        case 'armor':
            shape('#9cd6ed',-13,7,-6,12,0,6,6,12,13,7,10,0,8,-9,0,-12,-8,-9,-10,0);
            line(blue,3,-9,5,0,0,9,5);shape(gold,-4,-3,0,1,4,-3,0,-8);break;
        case 'boots':
            shape(c.wood,-9,10,3,10,2,0,11,-4,13,-10,-10,-10);
            shape(gold,-11,12,5,12,4,6,-10,6);line(ivory,2,-8,-6,10,-6);break;
        case 'peck':
            shape(ivory,-13,8,-3,12,5,7,5,-2,-6,-10,-12,-5);
            shape(gold,2,5,14,-1,2,-4);disk(ink,-2,5,2.5);line(red,2,5,-9,11,-6);break;
        case 'shield':
            shape('#89cbf0',-12,9,0,13,12,9,10,-4,0,-13,-10,-4);
            shape(blue,-8,6,0,9,8,6,7,-2,0,-9,-7,-2);line(ivory,2,0,7,0,-6);break;
        case 'taunt':
            shape(gold,-13,8,-5,12,7,11,13,5,12,-4,5,-8,6,-13,-3,-8,-12,-5);
            line(ink,3,-6,5,-2,3);line(ink,3,2,3,6,5);line(ink,2,-4,-3,4,-2);break;
        case 'blood':
            shape(red,0,14,10,0,10,-6,5,-12,-5,-12,-10,-6,-10,0);line(ivory,3,-5,0,-5,-5,-2,-7);break;
        case 'shout':
            shape(gold,-13,2,-6,3,6,11,6,-9,-6,-3,-13,-3);line(ivory,2,10,4,14,7);line(ivory,2,10,0,15,0);line(ivory,2,10,-4,14,-7);break;
        case 'rally':
            shape(red,-12,4,12,4,11,-9,0,-12,-11,-9);shape(ivory,-12,4,-7,9,7,9,12,4,7,0,-7,0);
            line(gold,2,-10,-1,-5,-9,0,-1,5,-9,10,-1);line(ink,3,-11,14,2,5);break;
        case 'coin':
            disk(ink,0,0,14);disk(gold,0,0,12);disk(c.wood,0,0,8);disk(gold,0,0,6);
            shape(ink,0,4,4,0,0,-4,-4,0);line(ivory,2,-9,4,-5,9);break;
        case 'egg':
            g.fillColor=hexColor(ink);g.ellipse(0,-2,11,13);g.fill();
            g.fillColor=hexColor(c.sub);g.ellipse(0,-2,9,11);g.fill();disk(ivory,-2,4,6);disk('#cd9762',4,-6,2);break;
        case 'coop':
            // Compact chicken-coop badge for HUD durability; readable at phone scale.
            shape(c.wood,-13,0,-13,11,13,11,13,0,0,-11);
            shape(c.rim,-11,2,0,10,11,2,0,-6);
            g.fillColor=hexColor(c.deep);g.roundRect(-4,-1,8,12,2);g.fill();
            disk(gold,7,5,2);line(ivory,1.8,-8,-1,8,-1);break;
        case 'bone':
            for(const color of [ink,ivory]){
                line(color,color===ink?9:5,-8,-8,8,8);
                for(const d of [-1,1])for(const [x,y] of [[6,10],[10,6]])disk(color,d*x,d*y,color===ink?5:3);
            }break;
        case 'plume': case 'feather':
            shape(key==='plume'?gold:ivory,-10,-8,-9,2,-4,10,12,13,10,2,1,1,7,-2,0,-7);
            line(ink,2,-13,-13,7,8);break;
    }
    return node;
}

// Keep shape, colour and equipped state separate. Dots remain readable without colour vision.
export function qualityFrame(parent:Node,x:number,y:number){
    const n=uiNode('Quality',parent,40,40);n.setPosition(x,y);
    const g=n.getComponent(Graphics) || n.addComponent(Graphics);let previous=-1;
    return (grade:number)=>{
        if(grade===previous)return;
        previous=grade;g.clear();const metal=METALS[grade-1];
        g.strokeColor=hexColor(metal?.face||UI.color.muted);g.lineWidth=3;
        g.roundRect(-19,-19,38,38,8);g.stroke();
        if(!metal)return;
        for(let i=0;i<grade;i++){
            const u=(i-(grade-1)/2)*9;
            g.fillColor=hexColor(UI.color.ink);g.circle(u,-17,4.5);g.fill();
            g.fillColor=hexColor(metal.edge);g.circle(u,-17,3);g.fill();
        }
    };
}
