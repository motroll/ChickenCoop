import { isPrefabNode, PrefabUI } from './PrefabUI';
import { BREEDS, Breed } from './Growth';
/**
 * 鸡舍塔防游戏 - 纯代码高清晰矢量绘图与UI渲染器
 * 无需外部模糊位图，全部通过 cc.Graphics 与 cc.Label 高清绘制
 */

import { Color, Component, Graphics, Label, Layers, Node, Sprite, UITransform, tween, Tween, Vec3 } from 'cc';
import { clamp, hexColor, rgba, roundRect } from './Utils';

export const FONT = 'PingFang SC, Microsoft YaHei, Hiragino Sans GB, sans-serif';

// 1280 × 720 设计坐标。控件只使用这两种高度；旧面板可逐页迁移。
export type PanelVariant = 'deep' | 'bright';

/**
 * 统一 UI token。bright 是默认一级弹窗材质；deep 保留给购买确认、清档、换季返还等二级弹窗。
 * 面板底透明度保持在 0.86 / 0.90，避免手机小字发虚；高饱和锚点只保留金色与草绿。
 */
export const UI = {
    grid: 8,
    font: { display: 48, title: 36, section: 28, body: 24, note: 20 },
    height: { compact: 48, normal: 64 },
    radius: 12,
    color: {
        base: '#0f2a24', green: '#1f5a45', deep: '#14382c', wood: '#a55223', frame: '#c98b52', ink: '#4a2a12',
        rim: '#d9a441', text: '#fffdf5', sub: '#e8dcc0', muted: '#b9a888', gold: '#f0b429',
        danger: '#ef4444', blue: '#315477', success: '#4ca86a', utility: '#526466',
    },
    panel: {
        surface: '#1f5a45', inner: '#14382c', glow: '#3f8f6f', shadow: '#0f2a24',
        surfaceAlpha: 0.86, innerAlpha: 0.90, scrimAlpha: 0.55, frameAlpha: 0.92,
        glowAlpha: 0.18, shadowAlpha: 0.25, highlightAlpha: 0.35,
        deepSurfaceAlpha: 0.96, deepInnerAlpha: 0.98, deepScrimAlpha: 0.82,
    },
    button: {
        radius: 12, shadow: '#0f2a24', shadowAlpha: 0.25,
        primaryTop: '#f2c46a', primaryBottom: '#d99a2c',
        primaryHoverTop: '#ffd98a', primaryHoverBottom: '#e0a63a',
        light: '#ffffff', disabled: '#000000',
    },
} as const;

export let PANEL_VARIANT: PanelVariant = 'bright';
export function setPanelVariant(variant: PanelVariant): void { PANEL_VARIANT = variant; }
export function getPanelVariant(): PanelVariant { return PANEL_VARIANT; }
export function panelStyle(variant: PanelVariant = PANEL_VARIANT) {
    return variant === 'deep'
        ? { surface: UI.panel.surface, inner: UI.panel.inner, shadow: UI.panel.shadow, surfaceAlpha: UI.panel.deepSurfaceAlpha,
            innerAlpha: UI.panel.deepInnerAlpha, scrimAlpha: UI.panel.deepScrimAlpha, frameAlpha: 1,
            glowAlpha: 0, shadowAlpha: UI.panel.shadowAlpha }
        : { surface: UI.panel.surface, inner: UI.panel.inner, shadow: UI.panel.shadow, surfaceAlpha: UI.panel.surfaceAlpha,
            innerAlpha: UI.panel.innerAlpha, scrimAlpha: UI.panel.scrimAlpha, frameAlpha: UI.panel.frameAlpha,
            glowAlpha: UI.panel.glowAlpha, shadowAlpha: UI.panel.shadowAlpha };
}
// Buttons have only three visual roles across the game.  Do not use button
// color to encode the system, item type, or rarity; those meanings belong to
// the icon and text.  This keeps every screen readable as one product.
export const ACTION = { primary: '#a44b28', secondary: '#2f6653', info: UI.color.utility } as const;
export type TypeSize = typeof UI.font[keyof typeof UI.font];
export function styleLabel(label: Label, size: TypeSize, color: string = UI.color.text, outline = true) {
    label.fontSize = size;
    label.lineHeight = Math.round(size * 1.375);
    label.color = hexColor(color);
    label.enableOutline = outline;
    if (outline) {
        label.outlineWidth = 2;
        label.outlineColor = hexColor('#2b1c12');
    }
    return label;
}
export function gameLabel(parent: Node, value: string, size: TypeSize = UI.font.body,
    color: string = UI.color.text, bold = true, outline = color !== UI.color.ink) {
    const label = uiLabel(parent, value, size, color, bold);
    return isPrefabNode(label.node) ? label : styleLabel(label, size, color, outline);
}
// Navigation and ordinary actions have a consistent hit target independent of the caption.
export function gameButton(parent: Node, name: string, width: number, title: string,
    role: keyof typeof ACTION, click: () => void, paint: Parameters<typeof uiButton>[7], large = false) {
    const b = uiButton(parent, name, width, large ? UI.height.normal : UI.height.compact,
        title, ACTION[role], click, paint);
    if (!isPrefabNode(b.label.node)) styleLabel(b.label, UI.font.body);
    return b;
}
// Bound mixed Chinese/Latin names and hints without shrinking text below the reading size.
export function shortText(value: string, units: number) {
    let used = 0, prefix = '';
    for (const ch of value) {
        used += /[ -~]/.test(ch) ? .6 : 1;
        if (used > units) return Array.from(prefix).slice(0, -1).join('') + '…';
        prefix += ch;
    }
    return value;
}

/** 基础节点创建 */
export function uiNode(name: string, parent: Node | null, w = 0, h = 0): Node {
    const existing = parent?.getChildByName(name);
    if (existing) {
        // A node that came from a screen prefab is authored layout.  Runtime
        // helpers may use w/h as defaults for newly-created nodes, but must not
        // silently resize a node the designer already adjusted in Cocos.
        return existing;
    }
    const n = PrefabUI.mount(parent, 'Node', w, h);
    n.name = name;
    return n;
}

/** 文本组件 */
const labelCursors = new WeakMap<Node, number>();

export function uiLabel(
    parent: Node,
    text: string,
    fontSize = 16,
    color = '#ffffff',
    bold = false
): Label {
    // Prefer authored Label slots in call order. This keeps multiple static labels
    // on one prefab node editable instead of collapsing onto the first Label.
    const cursor = labelCursors.get(parent) || 0;
    // Every authored Label is a slot, regardless of whether its name is the
    // old generic `Label_1` or a functional name such as `EstateTitle`.  The
    // previous implementation only reused generic names, so a designer could
    // see a label in Cocos while the game silently created another one on top.
    // Keeping the call-order cursor still lets existing screens bind without
    // hard-coding a second path for each caption.
    const authoredLabels = parent.children.filter(child => !!child.getComponent(Label));
    const authored = authoredLabels[cursor];
    const name = cursor === 0 ? 'Label' : `Label_${cursor}`;
    labelCursors.set(parent, cursor + 1);
    const n = authored || uiNode(name, parent);
    const lbl = n.getComponent(Label) || n.addComponent(Label);
    lbl.string = text;
    // Existing labels belong to the prefab.  Keep their editor-authored
    // position, size, font and color; only the dynamic string is runtime data.
    // Defaults are applied only when a label has just been created.
    if (!authored) {
        lbl.fontSize = fontSize;
        lbl.lineHeight = fontSize + 4;
        lbl.color = hexColor(color);
        lbl.isBold = bold;
        lbl.fontFamily = FONT;
    }
    return lbl;
}

/** 交互按钮 - 纯矢量高清按钮，带立体轻质阴影与高光边框 */
export interface UIButton {
    node: Node;
    label: Label;
    bg: Graphics | null;
    updateText: (text: string) => void;
    updateBg: (color: string) => void;
    /**
     * 选中 / 悬停状态。预制体按钮的底色由编辑器里的 Sprite 决定，运行时不能改它的
     * 颜色，所以状态用一圈描边加淡金色底衬画出来，任何贴图都能叠加。
     */
    mark: (on: boolean) => void;
}

/** 彻底安全销毁节点及其子节点，注销所有事件监听，防止 PointerEventDispatcher 出现 cameraPriority of null 异常 */
export function destroySafe(node: Node | null): void {
    if (!node || !node.isValid) return;
    node.off(Node.EventType.TOUCH_START);
    node.off(Node.EventType.TOUCH_MOVE);
    node.off(Node.EventType.TOUCH_END);
    node.off(Node.EventType.TOUCH_CANCEL);
    for (let i = node.children.length - 1; i >= 0; i--) {
        destroySafe(node.children[i]);
    }
    node.destroy();
}

/** 交互按钮 - 纯矢量高清按钮，带立体轻质阴影与高光边框 */
// Only UI nodes created at unit scale opt in. Stop the previous motion on rapid re-entry.
const motions = new WeakMap<Node,Tween<Node>>();
export function reveal(n:Node, from=.96, delay=0) {
    motions.get(n)?.stop();
    n.setScale(from,from,1);
    const motion=tween(n).delay(delay).to(.19,{scale:new Vec3(1,1,1)},{easing:'backOut'});
    motions.set(n,motion);motion.start();
}
export function onReveal(n:Node, from=.96, delay=0) {
    n.on(Node.EventType.ACTIVE_IN_HIERARCHY_CHANGED,()=>{
        if (n.activeInHierarchy) reveal(n,from,delay);
        else {motions.get(n)?.stop(); n.setScale(1,1,1);}
    });
}

/**
 * 统一按钮颜色语义，避免不同界面各自挑一套近似颜色。
 * 颜色只承担三种职责：主行动、导航/安全、辅助/禁用；按钮大小和文字负责区分具体功能。
 */
const PRIMARY_BUTTON_COLORS = new Set([
        '#864a20', '#8a5a20', '#8f482c', '#905021', '#93501e', '#98511c', '#9a4224', '#9a5027',
        '#9c4227', '#a24528', '#a44346', '#a44b28', '#a55223', '#a65322', '#ad5426', '#b05220',
        '#77412a',
]);
const SECONDARY_BUTTON_COLORS = new Set([
        '#184539', '#20654c', '#214a39', '#236451', '#246553', '#266350', '#276751', '#276952',
        '#2f6653', '#31534a', '#326154', '#34627a', '#35645a', '#36614c', '#386352', '#3d5c52',
        '#425b63', '#4ca86a',
]);
const UTILITY_BUTTON_COLORS = new Set([
        '#38241c', '#3d3027', '#44352a', '#4a4730', '#526466', '#5b4a38', '#645342', '#754220', '#764626',
        '#7d4f35', '#8a5a20',
]);
export function buttonTone(color: string): string {
    const c = color.toLowerCase().trim();
    if (c === '#a44b28' || c === '#2f6653' || c === '#526466') return c;
    if (PRIMARY_BUTTON_COLORS.has(c)) return '#a44b28';
    if (SECONDARY_BUTTON_COLORS.has(c)) return '#2f6653';
    if (UTILITY_BUTTON_COLORS.has(c) || c === '#3b82f6') return '#526466';

    // Older screens passed dozens of near-duplicate hex colors directly to
    // uiButton().  Classify those legacy values by hue at the single button
    // boundary instead of maintaining another per-screen palette.  This only
    // affects button backgrounds; status bars, icons and reward art keep their
    // own colors.
    const m = /^#([0-9a-f]{6})$/i.exec(c);
    if (!m) return '#526466';
    const r = parseInt(m[1].slice(0, 2), 16) / 255;
    const g = parseInt(m[1].slice(2, 4), 16) / 255;
    const b = parseInt(m[1].slice(4, 6), 16) / 255;
    const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
    // Gray / blue-gray is always the auxiliary role.
    if (d < 0.12) return '#526466';
    let h = 0;
    if (d) {
        if (max === r) h = 60 * (((g - b) / d) % 6);
        else if (max === g) h = 60 * ((b - r) / d + 2);
        else h = 60 * ((r - g) / d + 4);
    }
    if (h < 0) h += 360;
    // Warm red/orange/brown = primary action.
    if (h < 55 || h >= 335) return '#a44b28';
    // Green/teal = navigation and safe action.
    if (h < 175) return '#2f6653';
    // Blue/purple = auxiliary, never a fourth button family.
    return '#526466';
}

/**
 * 选中 / 悬停状态。ButtonState.prefab 只包含一层金色描边，不再包含整块
 * 半透明填充。之前把 Sprite 和 Graphics 都挂在 ButtonState 根节点上，
 * Cocos 会拒绝第二个可渲染组件；同时旧的 state_fill 会把整颗按钮染黄。
 * 现在状态层固定放在按钮最底部，既不盖住图标/文字，也不会改变按钮原色。
 */
export function markRing(n: Node): (on: boolean) => void {
    let state: Node | null = null;
    const drawSelectionRing = (target: Node) => {
        const size = target.getComponent(UITransform)?.contentSize;
        const w = size?.width ?? 100, h = size?.height ?? 40;
        // Selection is a direct child of the button, not a mounted panel.
        // This removes the old full-size yellow ButtonState overlay entirely
        // and also avoids a second renderable component on the same node.
        const ring = target.getChildByName('__SelectionRing') || new Node('__SelectionRing');
        if (!ring.parent) { ring.layer = target.layer; target.addChild(ring); }
        ring.setPosition(0, 0, 0);
        const transform = ring.getComponent(UITransform) || ring.addComponent(UITransform);
        transform.setContentSize(w, h);
        const g = ring.getComponent(Graphics) || ring.addComponent(Graphics);
        g.clear(); g.strokeColor = hexColor('#e8bd6b'); g.lineWidth = 2;
        roundRect(g, -w / 2 + 2, -h / 2 + 2, w - 4, h - 4, Math.min(10, h / 4)); g.stroke();
        ring.setSiblingIndex(0);
        ring.active = true;
        state = ring;
    };
    let marked = false;
    return (on: boolean) => {
        if (marked === on) return;
        if (!n.isValid) return;
        if (on) {
            drawSelectionRing(n);
        } else if (state?.isValid) {
            state.active = false;
        }
        marked = on;
    };
}

export function uiButton(
    parent: Node,
    name: string,
    w: number,
    h: number,
    text: string,
    bgColor = '#3b82f6',
    onClick?: () => void,
    paint?: (bg: Graphics, width: number, height: number, color: string, pressed: boolean) => void
): UIButton {
    const existing = parent.getChildByName(name);
    const n = uiNode(name, parent, w, h);
    const prefabBacked = !!existing;
    const skin = n.getComponent(Sprite);
    // Any authored Sprite, including an intentionally disabled one, remains
    // the source of truth.  Do not replace it with a runtime Graphics layer:
    // that made the Cocos preview and the game show different button chrome
    // and also triggered duplicate-renderable warnings on disabled skins.
    const authoredSkin = skin;
    // Standard button skins are deliberately swappable at runtime.  Custom
    // authored art (skill cards, icons, etc.) remains untouched.
    const authoredFrame = authoredSkin?.spriteFrame as any;
    const authoredUuid = authoredFrame?.uuid || '';
    // Cocos may expose an imported sub-asset as spriteFrame instead of its
    // display name in a built preview, so compare the loaded asset UUID too.
    const standardSkin = !!authoredSkin && ['button', 'jade', 'ink', 'flat'].some(name => {
        const frame = PrefabUI.skin(name) as any;
        return authoredFrame?.name === name || (!!frame?.uuid && frame.uuid === authoredUuid);
    });
    const authoredColor = authoredSkin
        ? new Color(authoredSkin.color.r, authoredSkin.color.g, authoredSkin.color.b, authoredSkin.color.a)
        : null;
    const bg = n.getComponent(Graphics) || (authoredSkin ? null : n.addComponent(Graphics));
    let currentColor = buttonTone(bgColor), pressed=false;
    let wantColor = bgColor;

    const drawBtn = (isPressed = false) => {
        // Prefab-backed buttons keep their editable Sprite skin. Graphics is only
        // the legacy fallback for controls that have not been authored yet.
        if (authoredSkin) {
            // Keep the exact editor-authored Sprite color.  Press feedback is
            // already supplied by the local scale tween below; recoloring the
            // Sprite here was the reason prefab buttons looked different in
            // the running game.
            if (standardSkin) {
                const role = buttonTone(wantColor);
                const frameName = role === ACTION.primary ? 'button' : role === ACTION.secondary ? 'jade' : 'ink';
                const frame = PrefabUI.skin(frameName);
                if (frame) {
                    authoredSkin.spriteFrame = frame;
                    // Assigning a new SpriteFrame can make Cocos fall back to
                    // the frame's native 64×64 size.  Keep authored button
                    // bounds and nine-slice rendering after every state swap.
                    authoredSkin.type = Sprite.Type.SLICED;
                    authoredSkin.sizeMode = Sprite.SizeMode.CUSTOM;
                    n.getComponent(UITransform)?.setContentSize(w, h);
                }
                authoredSkin.color = new Color(255, 255, 255, isPressed ? 220 : 255);
            } else if (authoredSkin.enabled && authoredColor) authoredSkin.color = authoredColor;
            return;
        }
        if (!bg) return;
        bg.clear();
        if (paint) return paint(bg, w, h, currentColor, isPressed);

        // 底部微暗投影 (增强立体层次)
        bg.fillColor = rgba(UI.button.shadow, UI.button.shadowAlpha);
        roundRect(bg, -w / 2, -h / 2 - 2, w, h, UI.button.radius);
        bg.fill();

        // 按钮主底色
        bg.fillColor = isPressed ? rgba(currentColor, 0.75) : hexColor(currentColor);
        roundRect(bg, -w / 2, -h / 2, w, h, UI.button.radius);
        bg.fill();

        // 顶部高光边线
        bg.strokeColor = rgba(UI.button.light, isPressed ? 0.2 : UI.panel.highlightAlpha);
        bg.lineWidth = 1.2;
        roundRect(bg, -w / 2, -h / 2, w, h, UI.button.radius);
        bg.stroke();
    };

    drawBtn();

    const lbl = uiLabel(n, text, UI.font.body, UI.button.light, true);
    if (!prefabBacked) {
        lbl.node.getComponent(UITransform)?.setContentSize(Math.max(1, w - 12), Math.max(1, h - 6));
    }

    if (onClick) {
        // Press feedback stays local; no camera or layout movement.
        const press=(down:boolean)=>{
            pressed=down;
            drawBtn(down);
            motions.get(n)?.stop();
            const scale=down?.965:1;
            const motion=tween(n).to(down?.065:.12,{scale:new Vec3(scale,scale,1)},{easing:down?'quadOut':'backOut'});
            motions.set(n,motion);motion.start();
        };
        n.on(Node.EventType.TOUCH_START, () => press(true));
        n.on(Node.EventType.TOUCH_END, () => {
            press(false);
            onClick();
        });
        n.on(Node.EventType.TOUCH_CANCEL, () => press(false));
    }

    return {
        node: n,
        label: lbl,
        bg,
        updateText: (t: string) => {
            lbl.string = t;
        },
        updateBg: (c: string) => {
            if (wantColor===c) return;
            wantColor = c;
            currentColor = buttonTone(c);
            drawBtn(pressed);
        },
        mark: markRing(n),
    };
}
/* ========================================================================= */
/*                              角色与实体矢量绘制                           */
/* ========================================================================= */

/** Small personality marker shared by sprite-backed and vector-backed chicken renderers. */
export function drawChickenTrait(g: Graphics, x: number, y: number, scale: number, isAdult: boolean, facingLeft: boolean, trait = -1): void {
    if (trait < 0 || trait > 2) return;
    const dir = facingLeft ? -1 : 1;
    const mx = x - 4 * dir * scale, my = y + (isAdult ? 10 : 7) * scale;
    const color = ['#f0b429', '#4ca86a', '#315477'][trait];
    g.fillColor = hexColor(color);
    if (trait === 0) { g.ellipse(mx, my, 6 * scale, 2.4 * scale); g.fill(); }
    else if (trait === 1) { g.moveTo(mx, my - 5 * scale); g.lineTo(mx + 5 * scale, my - 1 * scale); g.lineTo(mx + 3 * scale, my + 5 * scale); g.lineTo(mx, my + 7 * scale); g.lineTo(mx - 3 * scale, my + 5 * scale); g.lineTo(mx - 5 * scale, my - 1 * scale); g.close(); g.fill(); }
    else { g.circle(mx, my, 3.5 * scale); g.fill(); g.fillColor = hexColor('#d9efff'); g.circle(mx + 1.5 * scale, my + 1 * scale, .9 * scale); g.fill(); }
    g.strokeColor = rgba('#fffdf5', .85); g.lineWidth = Math.max(.8, scale); g.circle(mx, my + (trait === 1 ? 1 : 0) * scale, 4 * scale); g.stroke();
}
/** 绘制母鸡 / 小鸡 */
export function drawChicken(
    g: Graphics,
    x: number,
    y: number,
    scale: number,
    isAdult: boolean,
    isPecking: boolean,
    facingLeft: boolean,
    breed: Breed = 'common',
    trait = -1
): void {
    const dir = facingLeft ? -1 : 1;

    if (isAdult) {
        // --- 成年母鸡 ---
        g.fillColor = rgba('#000000', 0.25);
        g.ellipse(x, y - 2, 14 * scale, 5 * scale);
        g.fill();

        // 鸡爪
        g.strokeColor = hexColor('#f59e0b');
        g.lineWidth = 2 * scale;
        g.moveTo(x - 4 * scale * dir, y + 2 * scale);
        g.lineTo(x - 4 * scale * dir, y - 4 * scale);
        g.moveTo(x + 4 * scale * dir, y + 2 * scale);
        g.lineTo(x + 4 * scale * dir, y - 4 * scale);
        g.stroke();

        // 白色羽毛身躯
        g.fillColor = hexColor(breed === 'common' ? '#d7c4a1' : BREEDS[breed].color);
        g.ellipse(x, y + 10 * scale, 15 * scale, 12 * scale);
        g.fill();

        // 翅膀
        g.fillColor = hexColor(breed === 'common' ? '#9f8060' : BREEDS[breed].wing);
        g.ellipse(x - 3 * dir * scale, y + 9 * scale, 9 * scale, 7 * scale);
        g.fill();

        if (breed === 'rainbow') {
            for (let i = 0; i < 3; i++) {
                g.fillColor = hexColor(['#39c5c3', '#ffdc58', '#fa7586'][i]);
                g.circle(x - (4+i*4)*dir*scale, y+(8+i*3)*scale, 3*scale); g.fill();
            }
        }
        // 尾羽
        g.fillColor = hexColor(breed === 'common' ? '#6f5946' : BREEDS[breed].wing);
        g.circle(x - 12 * dir * scale, y + 15 * scale, 6 * scale);
        g.fill();

        // 头部
        const headX = x + 10 * dir * scale;
        const headY = y + 18 * scale - (isPecking ? 6 * scale : 0);
        g.fillColor = hexColor(breed === 'common' ? '#cdb58f' : BREEDS[breed].color);
        g.circle(headX, headY, 8 * scale);
        g.fill();

        // 红色鸡冠
        g.fillColor = hexColor('#ef4444');
        g.circle(headX - 3 * dir * scale, headY + 8 * scale, 4 * scale);
        g.circle(headX + 2 * dir * scale, headY + 9 * scale, 4.5 * scale);
        g.circle(headX + 6 * dir * scale, headY + 7 * scale, 3.5 * scale);
        g.fill();

        // 红色肉垂
        g.fillColor = hexColor('#ef4444');
        g.ellipse(headX + 4 * dir * scale, headY - 6 * scale, 2.5 * scale, 4 * scale);
        g.fill();

        // 尖嘴
        g.fillColor = hexColor('#f59e0b');
        g.moveTo(headX + 7 * dir * scale, headY + 2 * scale);
        g.lineTo(headX + 14 * dir * scale, headY);
        g.lineTo(headX + 7 * dir * scale, headY - 3 * scale);
        g.close();
        g.fill();

        // 灵动黑眼
        g.fillColor = hexColor('#111827');
        g.circle(headX + 3 * dir * scale, headY + 2 * scale, 1.8 * scale);
        g.fill();
        drawChickenTrait(g,x,y,scale,true,facingLeft,trait);
    } else {
        // --- 黄色小鸡 ---
        g.fillColor = rgba('#000000', 0.22);
        g.ellipse(x, y - 1, 9 * scale, 3.5 * scale);
        g.fill();

        // 细爪
        g.strokeColor = hexColor('#d97706');
        g.lineWidth = 1.5 * scale;
        g.moveTo(x - 2 * dir * scale, y + 1);
        g.lineTo(x - 2 * dir * scale, y - 3 * scale);
        g.moveTo(x + 2 * dir * scale, y + 1);
        g.lineTo(x + 2 * dir * scale, y - 3 * scale);
        g.stroke();

        // 金黄身体
        g.fillColor = hexColor(breed === 'common' ? '#c9a85b' : BREEDS[breed].color);
        g.circle(x, y + 7 * scale, 9 * scale);
        g.fill();

        // 头
        const headX = x + 5 * dir * scale;
        const headY = y + 12 * scale - (isPecking ? 4 * scale : 0);
        g.fillColor = hexColor(breed === 'common' ? '#dcc37b' : BREEDS[breed].color);
        g.circle(headX, headY, 6.5 * scale);
        g.fill();

        // 萌嘴
        g.fillColor = hexColor('#f97316');
        g.moveTo(headX + 4 * dir * scale, headY + 1 * scale);
        g.lineTo(headX + 9 * dir * scale, headY);
        g.lineTo(headX + 4 * dir * scale, headY - 2 * scale);
        g.close();
        g.fill();

        // 大黑眼
        g.fillColor = hexColor('#1f2937');
        g.circle(headX + 2 * dir * scale, headY + 1.5 * scale, 1.5 * scale);
        g.fill();
        drawChickenTrait(g,x,y,scale,false,facingLeft,trait);
    }
}

/** 绘制鸡蛋 */
export function drawEgg(g: Graphics, x: number, y: number, scale = 1, breed: Breed = 'common'): void {
    g.fillColor = rgba('#000000', 0.25);
    g.ellipse(x, y - 1, 8 * scale, 3.5 * scale);
    g.fill();

    g.fillColor = hexColor(BREEDS[breed].color);
    g.ellipse(x, y + 6 * scale, 7 * scale, 9.5 * scale);
    g.fill();

    g.strokeColor = rgba('#d4a373', 0.7);
    g.lineWidth = 1 * scale;
    g.ellipse(x, y + 6 * scale, 7 * scale, 9.5 * scale);
    g.stroke();

    g.fillColor = rgba('#ffffff', 0.85);
    g.circle(x - 2 * scale, y + 9 * scale, 1.8 * scale);
    g.fill();
}

/** 绘制具体清晰的地面敌人：黄鼠狼 (带朝向、利爪、蓬松尾尖、长身躯、机警黑红眼与胡须) */
export function drawWeasel(
    g: Graphics,
    x: number,
    y: number,
    scale: number,
    angle: number,
    isBoss: boolean,
    stun: boolean
): void {
    // 依据行进角度判断左右朝向
    const facingRight = Math.cos(angle) >= 0;
    const dir = facingRight ? 1 : -1;

    // 地面软阴影
    g.fillColor = rgba('#000000', 0.28);
    g.ellipse(x, y - 2, 22 * scale, 7 * scale);
    g.fill();

    // 蓬松长尾巴（从臀部向上向后翘起，深色尾尖）
    const tailBaseX = x - 14 * dir * scale;
    const tailBaseY = y + 6 * scale;
    g.fillColor = isBoss ? hexColor('#33271e') : hexColor('#664735');
    g.moveTo(tailBaseX, tailBaseY);
    g.lineTo(tailBaseX - 12 * dir * scale, tailBaseY + 12 * scale);
    g.lineTo(tailBaseX - 18 * dir * scale, tailBaseY + 18 * scale);
    g.lineTo(tailBaseX - 14 * dir * scale, tailBaseY + 6 * scale);
    g.close();
    g.fill();

    // 尾巴尖端深黑棕色
    g.fillColor = hexColor('#1c1917');
    g.moveTo(tailBaseX - 12 * dir * scale, tailBaseY + 12 * scale);
    g.lineTo(tailBaseX - 18 * dir * scale, tailBaseY + 18 * scale);
    g.lineTo(tailBaseX - 14 * dir * scale, tailBaseY + 16 * scale);
    g.close();
    g.fill();

    // 后肢与爪子
    g.fillColor = isBoss ? hexColor('#443225') : hexColor('#624536');
    g.ellipse(x - 8 * dir * scale, y + 4 * scale, 5 * scale, 6 * scale);
    g.fill();
    g.strokeColor = hexColor('#292524');
    g.lineWidth = 1.5 * scale;
    g.moveTo(x - 10 * dir * scale, y);
    g.lineTo(x - 6 * dir * scale, y - 2 * scale);
    g.stroke();

    // 细长拱背流线身躯
    g.fillColor = isBoss ? hexColor('#443225') : hexColor('#765541');
    g.ellipse(x, y + 9 * scale, 17 * scale, 8 * scale);
    g.fill();

    // 背部毛发高光纹理
    g.fillColor = isBoss ? hexColor('#5a4230') : hexColor('#8d6b52');
    g.ellipse(x - 2 * dir * scale, y + 12 * scale, 12 * scale, 4 * scale);
    g.fill();

    // 浅乳白/鹅黄腹部与颈项
    g.fillColor = hexColor('#c9b99d');
    g.ellipse(x + 4 * dir * scale, y + 6 * scale, 10 * scale, 4 * scale);
    g.fill();

    // 前肢奔跑爪
    g.fillColor = isBoss ? hexColor('#443225') : hexColor('#624536');
    g.ellipse(x + 10 * dir * scale, y + 3 * scale, 4.5 * scale, 5.5 * scale);
    g.fill();
    g.strokeColor = hexColor('#292524');
    g.lineWidth = 1.5 * scale;
    g.moveTo(x + 8 * dir * scale, y - 1 * scale);
    g.lineTo(x + 13 * dir * scale, y - 2 * scale);
    g.stroke();

    // 头部 (黄鼠狼特有三角形狡黠头部)
    const headX = x + 15 * dir * scale;
    const headY = y + 12 * scale;
    g.fillColor = isBoss ? hexColor('#443225') : hexColor('#765541');
    g.circle(headX, headY, 7.5 * scale);
    g.fill();

    // 圆润小耳朵与粉色耳廓
    g.fillColor = hexColor('#7c2d12');
    g.circle(headX - 4 * dir * scale, headY + 6 * scale, 3 * scale);
    g.fill();
    g.fillColor = hexColor('#fecdd3');
    g.circle(headX - 4 * dir * scale, headY + 6 * scale, 1.5 * scale);
    g.fill();

    // 尖锐嘴鼻锥体 (乳白色口鼻部)
    g.fillColor = hexColor('#fef3c7');
    g.moveTo(headX + 2 * dir * scale, headY + 3 * scale);
    g.lineTo(headX + 11 * dir * scale, headY);
    g.lineTo(headX + 3 * dir * scale, headY - 3 * scale);
    g.close();
    g.fill();

    // 黑色光泽小鼻头
    g.fillColor = hexColor('#09090b');
    g.circle(headX + 11 * dir * scale, headY, 1.8 * scale);
    g.fill();

    // 白色胡须
    g.strokeColor = rgba('#ffffff', 0.85);
    g.lineWidth = 1;
    g.moveTo(headX + 6 * dir * scale, headY);
    g.lineTo(headX + 14 * dir * scale, headY + 3 * scale);
    g.moveTo(headX + 6 * dir * scale, headY - 1 * scale);
    g.lineTo(headX + 14 * dir * scale, headY - 4 * scale);
    g.stroke();

    // 凶狠狡诈红色眼睛 (黑眼圈+红眼珠+小白高光)
    g.fillColor = hexColor('#18181b');
    g.circle(headX + 2 * dir * scale, headY + 3 * scale, 2.8 * scale);
    g.fill();
    g.fillColor = hexColor(isBoss ? '#b77a32' : '#29231f');
    g.circle(headX + 2 * dir * scale, headY + 3 * scale, 1.8 * scale);
    g.fill();

    // Boss 专属金色皇冠
    if (isBoss) {
        g.fillColor = hexColor('#625b50');
        g.moveTo(headX - 5 * dir * scale, headY + 9 * scale);
        g.lineTo(headX - 3 * dir * scale, headY + 16 * scale);
        g.lineTo(headX, headY + 11 * scale);
        g.lineTo(headX + 3 * dir * scale, headY + 16 * scale);
        g.lineTo(headX + 5 * dir * scale, headY + 9 * scale);
        g.close();
        g.fill();
        g.strokeColor = hexColor('#282522');
        g.lineWidth = 1;
        g.stroke();
    }

    // 眩晕标志
    if (stun) {
        g.strokeColor = hexColor('#f59e0b');
        g.lineWidth = 2;
        g.arc(x, y + 26 * scale, 8 * scale, 0, Math.PI * 1.5, false);
        g.stroke();
    }
}

/** 绘制具体清晰的空中敌人：猛禽老鹰 (白头海雕特征，扇形翼羽，弯钩金喙，利爪，振翅动画) */
export function drawEagle(
    g: Graphics,
    x: number,
    y: number,
    scale: number,
    angle: number,
    wingPhase: number,
    isBoss: boolean
): void {
    // 地面俯冲投影（随着飞行动画微微伸展）
    const shadowR = (20 + Math.sin(wingPhase) * 4) * scale;
    g.fillColor = rgba('#000000', 0.22);
    g.ellipse(x, y - 42 * scale, shadowR, shadowR * 0.4);
    g.fill();

    // 振翅高度偏移
    const wingFlap = Math.sin(wingPhase) * 12 * scale;
    const wingSpan = 26 * scale;

    // 扇形白色尾羽
    g.fillColor = hexColor('#4b3b2d');
    g.moveTo(x - 7 * scale, y - 10 * scale);
    g.lineTo(x, y - 24 * scale);
    g.lineTo(x + 7 * scale, y - 10 * scale);
    g.close();
    g.fill();
    g.strokeColor = hexColor('#241f1b');
    g.lineWidth = 1;
    g.stroke();

    // 左大翼（深褐底色 + 层次初级飞羽齿）
    g.fillColor = isBoss ? hexColor('#171717') : hexColor('#451a03');
    g.moveTo(x - 5 * scale, y + 2 * scale);
    g.lineTo(x - wingSpan, y + 10 * scale + wingFlap);
    g.lineTo(x - wingSpan - 6 * scale, y + 2 * scale + wingFlap);
    g.lineTo(x - wingSpan + 2 * scale, y - 8 * scale + wingFlap * 0.5);
    g.lineTo(x - 8 * scale, y - 6 * scale);
    g.close();
    g.fill();

    // 右大翼
    g.moveTo(x + 5 * scale, y + 2 * scale);
    g.lineTo(x + wingSpan, y + 10 * scale + wingFlap);
    g.lineTo(x + wingSpan + 6 * scale, y + 2 * scale + wingFlap);
    g.lineTo(x + wingSpan - 2 * scale, y - 8 * scale + wingFlap * 0.5);
    g.lineTo(x + 8 * scale, y - 6 * scale);
    g.close();
    g.fill();

    // 翅膀内侧深金棕渐变毛羽
    g.fillColor = isBoss ? hexColor('#262626') : hexColor('#78350f');
    g.ellipse(x - 12 * scale, y + 1 * scale + wingFlap * 0.4, 9 * scale, 5 * scale);
    g.ellipse(x + 12 * scale, y + 1 * scale + wingFlap * 0.4, 9 * scale, 5 * scale);
    g.fill();

    // 老鹰强健深色躯干
    g.fillColor = isBoss ? hexColor('#18181b') : hexColor('#5c2b14');
    g.ellipse(x, y + 3 * scale, 10 * scale, 15 * scale);
    g.fill();

    // 俯冲伸出的黄金利爪与黑色弯钩趾刃
    g.strokeColor = hexColor('#eab308');
    g.lineWidth = 2.5 * scale;
    g.moveTo(x - 5 * scale, y - 4 * scale);
    g.lineTo(x - 8 * scale, y - 14 * scale);
    g.moveTo(x + 5 * scale, y - 4 * scale);
    g.lineTo(x + 8 * scale, y - 14 * scale);
    g.stroke();

    // 爪钩
    g.strokeColor = hexColor('#09090b');
    g.lineWidth = 1.8 * scale;
    g.moveTo(x - 8 * scale, y - 14 * scale);
    g.lineTo(x - 11 * scale, y - 18 * scale);
    g.moveTo(x + 8 * scale, y - 14 * scale);
    g.lineTo(x + 11 * scale, y - 18 * scale);
    g.stroke();

    // 白头海雕标志性雪白头颈
    const headY = y + 16 * scale;
    g.fillColor = hexColor('#9a7953');
    g.circle(x, headY, 8.5 * scale);
    g.fill();

    // 凶狠威严深色眉弓骨
    g.strokeColor = hexColor('#3f3f46');
    g.lineWidth = 2 * scale;
    g.moveTo(x - 6 * scale, headY + 3 * scale);
    g.lineTo(x - 1 * scale, headY + 1 * scale);
    g.moveTo(x + 6 * scale, headY + 3 * scale);
    g.lineTo(x + 1 * scale, headY + 1 * scale);
    g.stroke();

    // 锐利金黄猛禽鹰眼
    g.fillColor = hexColor('#b88a42');
    g.circle(x - 3.5 * scale, headY + 2 * scale, 2.2 * scale);
    g.circle(x + 3.5 * scale, headY + 2 * scale, 2.2 * scale);
    g.fill();
    g.fillColor = hexColor('#000000');
    g.circle(x - 3.5 * scale, headY + 2 * scale, 1.2 * scale);
    g.circle(x + 3.5 * scale, headY + 2 * scale, 1.2 * scale);
    g.fill();

    // 致命巨大黄金弯钩巨喙
    g.fillColor = hexColor('#b77a32');
    g.moveTo(x - 3 * scale, headY + 2 * scale);
    g.lineTo(x, headY + 13 * scale);
    g.lineTo(x + 3 * scale, headY + 2 * scale);
    g.close();
    g.fill();
    g.strokeColor = hexColor('#b45309');
    g.lineWidth = 1;
    g.stroke();

    // Boss 专属羽冠
    if (isBoss) {
        g.fillColor = hexColor('#ef4444');
        g.moveTo(x - 4 * scale, headY + 8 * scale);
        g.lineTo(x, headY + 18 * scale);
        g.lineTo(x + 4 * scale, headY + 8 * scale);
        g.close();
        g.fill();
    }
}

/** 绘制温馨红色大鸡舍大木屋 */
export function drawCoop(g: Graphics, x: number, y: number, hp: number, maxHp: number, tier = 0): void {
    // 地基麦草堆
    g.fillColor = hexColor('#e2be74');
    g.ellipse(x, y - 25, 75, 22);
    g.fill();

    // The annexes sit behind the live house. Keep the centre and roof line fixed for snow.
    if (tier >= 2) {
        for (const side of [-1, 1]) {
            const u = x + side * 64;
            g.fillColor = hexColor('#7c412b');
            roundRect(g, u - 19, y - 18, 38, 60, 5); g.fill();
            g.fillColor = hexColor(tier === 3 ? '#ffe4a1' : '#ffc56f');
            roundRect(g, u - 16, y - 14, 32, 53, 3); g.fill();
            g.fillColor = hexColor('#33686f');
            roundRect(g, u - 9, y, 18, 25, 7); g.fill();
            g.fillColor = hexColor('#ffdd67');
            roundRect(g, u - 6, y + 3, 12, 19, 5); g.fill();
            g.strokeColor = hexColor('#946038'); g.lineWidth = 2;
            g.moveTo(u, y + 3); g.lineTo(u, y + 22); g.moveTo(u - 7, y + 12); g.lineTo(u + 7, y + 12); g.stroke();
            g.fillColor = hexColor(tier === 3 ? '#275777' : '#b34333');
            g.moveTo(u - 24, y + 35); g.lineTo(u, y + 62); g.lineTo(u + 24, y + 35); g.close(); g.fill();
            g.fillColor = hexColor('#ffcf55'); g.circle(u, y + 62, 4); g.fill();
            if (tier === 3) {
                g.strokeColor = hexColor('#784731'); g.lineWidth = 2;
                g.moveTo(u, y + 65); g.lineTo(u, y + 86); g.stroke();
                g.fillColor = hexColor('#ed5552');
                g.moveTo(u, y + 86); g.lineTo(u + 18 * side, y + 80); g.lineTo(u, y + 74); g.close(); g.fill();
            }
        }
    }

    // 木屋主墙体
    g.fillColor = hexColor('#d97706');
    roundRect(g, x - 55, y - 20, 110, 65, 6);
    g.fill();

    // 木板木纹横线
    g.strokeColor = rgba('#92400e', 0.5);
    g.lineWidth = 2;
    for (let i = 0; i < 4; i++) {
        const lineY = y - 10 + i * 14;
        g.moveTo(x - 52, lineY);
        g.lineTo(x + 52, lineY);
        g.stroke();
    }

    // 拱形鸡舍木门
    g.fillColor = hexColor('#451a03');
    roundRect(g, x - 18, y - 20, 36, 42, 10);
    g.fill();

    // 门内温暖金光
    g.fillColor = rgba('#fef08a', 0.35);
    roundRect(g, x - 14, y - 18, 28, 36, 8);
    g.fill();

    // 暖色透光小窗户
    g.fillColor = hexColor('#fef08a');
    roundRect(g, x + 25, y + 15, 18, 18, 4);
    g.fill();
    g.strokeColor = hexColor('#78350f');
    g.lineWidth = 2;
    g.moveTo(x + 34, y + 15);
    g.lineTo(x + 34, y + 33);
    g.moveTo(x + 25, y + 24);
    g.lineTo(x + 43, y + 24);
    g.stroke();

    // 鲜红斜屋顶
    g.fillColor = hexColor(tier === 3 ? '#226082' : '#dc2626');
    g.moveTo(x - 70, y + 42);
    g.lineTo(x, y + 85);
    g.lineTo(x + 70, y + 42);
    g.close();
    g.fill();

    // 屋顶白边缘
    g.strokeColor = hexColor('#fca5a5');
    g.lineWidth = 3.5;
    g.moveTo(x - 70, y + 42);
    g.lineTo(x, y + 85);
    g.lineTo(x + 70, y + 42);
    g.stroke();

    if (tier >= 1) {
        // White trim, planted window boxes and a gold attic medallion.
        g.strokeColor = hexColor('#fff0be'); g.lineWidth = 4;
        for (const side of [-1, 1]) {
            const u = x + side * 37;
            g.moveTo(x + 52 * side, y - 17); g.lineTo(x + 52 * side, y + 38); g.stroke();
            g.fillColor = hexColor('#79422f'); roundRect(g, u-14, y-14, 28, 10, 3); g.fill();
            g.fillColor = hexColor('#53983d'); g.ellipse(u,y-3,14,6); g.fill();
            for (let i = -1; i <= 1; i++) {
                g.fillColor = hexColor(i ? '#ff8890' : '#ffe75c');
                g.circle(u + i * 9, y + (i ? 0 : 4), 4); g.fill();
            }
        }
        g.fillColor = hexColor('#fce297'); g.circle(x, y + 67, 8); g.fill();
        g.fillColor = hexColor('#34747c'); g.circle(x, y + 67, 5); g.fill();
        if (tier === 3) {
            g.fillColor = hexColor('#ffd048');
            g.moveTo(x - 10, y + 61); g.lineTo(x - 14, y + 75); g.lineTo(x - 5, y + 69);
            g.lineTo(x, y + 79); g.lineTo(x + 5, y + 69); g.lineTo(x + 14, y + 75);
            g.lineTo(x + 10, y + 61); g.close(); g.fill();
        }
    }

    drawCoopHealth(g, x, y, hp, maxHp);
}

export function drawCoopHealth(g: Graphics, x: number, y: number, hp: number, maxHp: number): void {
    const barW = 100;
    const barH = 10;
    const barX = x - barW / 2;
    const barY = y + 46; // 血条贴在屋檐处，避免遮住屋后的护卫。

    g.fillColor = rgba('#111827', 0.85);
    roundRect(g, barX - 2, barY - 2, barW + 4, barH + 4, 4);
    g.fill();

    const hpPct = clamp(hp / maxHp, 0, 1);
    const hpColor = hpPct > 0.5 ? '#22c55e' : hpPct > 0.25 ? '#eab308' : '#ef4444';
    g.fillColor = hexColor(hpColor);
    roundRect(g, barX, barY, barW * hpPct, barH, 3);
    g.fill();
}
