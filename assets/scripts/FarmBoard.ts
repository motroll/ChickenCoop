import { PrefabUI, uiChild, uiPart, placeRuntime, sizeRuntime } from './PrefabUI';
import { Graphics, Node, Sprite, UITransform, UIOpacity } from 'cc';
import { GuardArt } from './GuardArt';
import { onReveal, uiButton, PANEL_VARIANT, PanelVariant, panelStyle, UI } from './UIKit';
import { hexColor, rgba, roundRect } from './Utils';

// Secondary frames live in their own Prefab so each panel can be edited independently.
const splitBoards: Record<string, string> = {
    BattleSkills: 'AdventureBattleSkills',
    FarmBook: 'AlbumFarmBook',
    FarmAccount: 'AlbumFarmAccount',
    RaidVista: 'AlbumRaidVista',
    RosterBook: 'ArenaRosterBook',
    Duel: 'ArenaDuel',
    PerkDraft: 'GrowthPerkDraft',
    Homecoming: 'GrowthHomecoming',
    EstateBoard: 'EstateBoardPanel',
    Quote: 'PanelsQuote',
    EncounterBoard: 'PanelsEncounterBoard',
};

// Keep a solid underlay while the timber and linen textures load.
export function board(n: Node, art: GuardArt, id: string, key: string, x: number, y: number, w: number, h: number,
    variant: PanelVariant = PANEL_VARIANT) {
    const authored = n.getChildByName(id)
        || n.getChildByPath(`ModalLayer/${id}`)
        || n.getChildByPath(`AdventureHUDLayer/${id}`);
    const split = splitBoards[id];
    const p = authored || PrefabUI.mount(n, split || 'Board', w, h);
    const authoredLayout = !!authored || !!split;
    p.name = id;
    // A board that already exists in a screen prefab (or comes from a split
    // prefab) owns its position and size.  The old unconditional writes here
    // made editor changes to shortcuts and modal frames disappear at runtime.
    if (!authoredLayout) {
        p.setPosition(x, y);
        uiPart(p, '', UITransform).setContentSize(w, h);
    }
    const style = panelStyle(variant);
    const picture = uiPart(p, 'Illustration', Sprite);
    const authoredArt = !!(authored || split) && !!picture.spriteFrame && (!!picture.spriteFrame.texture || !!split);
    const g = authoredArt ? null : uiPart(p, '', Graphics);
    if (!authoredArt) {
        // Legacy fallback for dynamic board variants whose art is selected at runtime.
        g.clear();
        g.enabled = true;
        g.fillColor = rgba(style.shadow, style.shadowAlpha);
        roundRect(g, -w / 2 + 4, -h / 2 - 5, w, h, UI.radius); g.fill();
        g.fillColor = rgba(style.surface, style.surfaceAlpha);
        roundRect(g, -w / 2, -h / 2, w, h, UI.radius); g.fill();
        g.fillColor = rgba(style.inner, style.innerAlpha);
        roundRect(g, -w / 2 + 2, -h / 2 + 2, w - 4, h - 4, UI.radius - 2); g.fill();
        g.fillColor = hexColor(key === 'ledger' || key.startsWith('yard_') ? '#ffeab6' : '#184539');
        if (key.startsWith('battle_')) g.roundRect(-w / 2 + 22, -h / 2 + 13, w - 44, h - 31, 10);
        else g.rect(-w / 2 + 6, -h / 2 + 6, w - 12, h - 12);
        g.fill();
        if (key === 'welcome') {
            g.fillColor = hexColor('#ffeab6'); g.rect(-199, 80, 397, 127); g.fill();
        } else if (key === 'encounter') {
            g.fillColor = hexColor('#ffeabb'); g.rect(-384, -131, 768, 264); g.fill();
        } else if (key === 'oak') {
            g.fillColor = hexColor('#ffeab6'); g.rect(-416, -260, 832, 112); g.fill();
        } else if (key === 'progress') {
            g.fillColor = hexColor('#ffeab6');
            g.rect(-340, -270, 680, 109); g.rect(-340, -53, 680, 261); g.fill();
        } else if (key === 'counter' || key === 'stall') {
            g.fillColor = hexColor('#ffeab6');
            if (key === 'counter') g.rect(-484, -28, 372, 56); else g.rect(-110, -286, 220, 116);
            g.fill();
        } else if (key.startsWith('yard_')) {
            g.fillColor = hexColor('#633125'); g.rect(-78, 2, 156, 34); g.fill();
        }
    }
    sizeRuntime(picture.node,w,h);
    uiPart(picture.node, '', UIOpacity).opacity = Math.round(style.frameAlpha * 255);
    if (!authoredArt && key !== 'oak') {
        picture.spriteFrame = null;
        const skin = key === 'draft' || key === 'quote' ? 'inlay' : key;
        art.show(picture, 'yard/board_' + skin);
    }
    const glow = uiChild(p, 'PanelTopGlow');
    glow.active = !authoredArt && style.glowAlpha > 0;
    if (!authoredArt && style.glowAlpha > 0) {
        sizeRuntime(glow,w - 8, Math.min(92, h * .18));
        placeRuntime(glow,0, h / 2 - Math.min(92, h * .18) / 2 - 4);
        const gg = uiPart(glow, '', Graphics);
        gg.fillColor = rgba(UI.panel.glow, style.glowAlpha);
        roundRect(gg, -(w - 8) / 2, -Math.min(92, h * .18) / 2, w - 8, Math.min(92, h * .18), UI.radius - 2);
        gg.fill();
    }
    if (['oak', 'draft', 'quote', 'progress', 'encounter'].includes(key)) onReveal(p, .973);
    return p;
}
export function paintSign(g: Graphics, w: number, h: number, color: string, pressed: boolean) {
    const x=w/2, y=h/2, drop=pressed?2:0;
    const bevel=Math.min(11,y*.43,x*.28);
    // Faceted enamel set in a wooden lip. Small controls are round brass studs.
    const face=(inset:number,dy:number,c:string)=>{
        const a=x-inset,b=y-inset,k=Math.max(2,bevel-inset*.55);
        g.fillColor=hexColor(c);
        if (w<=h*1.18 && w<=84) g.ellipse(0,dy,a,b);
        else {
            g.moveTo(-a+k,b+dy);g.lineTo(a-k,b+dy);g.lineTo(a,b-k+dy);
            g.lineTo(a,-b+k+dy);g.lineTo(a-k,-b+dy);g.lineTo(-a+k,-b+dy);
            g.lineTo(-a,-b+k+dy);g.lineTo(-a,b-k+dy);g.close();
        }
        g.fill();
    };
    face(0,-1,'#351f17');face(1.6,-.6,'#94522a');face(2.5,1-drop,'#efbd67');face(4,1-drop,color);
    if (pressed) {
        g.fillColor=rgba('#211311',.23);roundRect(g,-x+5,-y+4,w-10,h-10,Math.min(y-6,8));g.fill();return;
    }
    if (w<=h*1.18 && w<=84) return;
    g.lineWidth=1.6;g.strokeColor=rgba('#fff2b8',.54);
    g.moveTo(-x+bevel+1,y-5);g.lineTo(x-bevel-1,y-5);g.stroke();
    g.lineWidth=2;g.strokeColor=rgba('#321824',.34);
    g.moveTo(-x+bevel,-y+7);g.lineTo(x-bevel,-y+7);g.stroke();
    if (w>=148 && h>=38 && h<70) for (const side of [-1,1]) {
        const u=side*(x-11);
        g.fillColor=hexColor('#f4c574');g.moveTo(u-2.5,1);g.lineTo(u,5);g.lineTo(u+2.5,1);g.lineTo(u,-3);g.close();g.fill();
    }
}

/** The wood and enamel are baked into the plaque; only paint its pressed state. */
export function shortcut(parent: Node, art: GuardArt, key: string, id: string, x: number, y: number, w: number, h: number, click: () => void) {
    const plank = board(parent, art, id + 'Sign', key, x, y, w, h);
    const authoredButton = !!plank.getChildByName(id);
    const btn = uiButton(plank, id, w, h, '', '#184539', click, (g, width, height, _, pressed) => {
        if (!pressed) return;
        g.fillColor = rgba('#381e14', .35);
        g.rect(-width / 2 + 6, -height / 2 + 6, width - 12, height - 12); g.fill();
    });
    // The label color of an authored shortcut is part of the prefab too.
    // Runtime defaults are only for a button created on demand.
    if (!authoredButton) btn.label.color = hexColor('#ffefbc');
    return btn;
}
