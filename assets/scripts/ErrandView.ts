import { BlockInputEvents, Graphics, Label, Node, Sprite } from 'cc';
import { CONFIG } from './Config';
import { board, paintSign } from './FarmBoard';
import { FarmSave } from './FarmSave';
import { GuardArt } from './GuardArt';
import { Sim } from './Sim';
import { NAV } from './Nav';
import { UIButton, uiButton, uiLabel, uiNode } from './UIKit';
import { rgba } from './Utils';

const goods = [
    ['board_icon_eggs', '鲜鸡蛋'], ['board_icon_feed', '麦穗'],
    ['board_icon_nest', '草窝'], ['chick_common', '小鸡'],
];

/** 最后一只鸡的集市委托。只有完成四对的结算改变存档。 */
export class ErrandView {
    private entry: UIButton;
    private overlay: Node;
    private tiles: { button: UIButton; image: Sprite }[] = [];
    private deck: number[] = [];
    private matched = new Set<number>();
    private first = -1;
    private second = -1;
    private delay = 0;
    private progress: Label;
    private note: Label;
    private back: UIButton;
    private revived = false;
    private last = '';
    public get open() { return this.overlay.active; }

    constructor(parent: Node, dialogs: Node, private sim: Sim, private save: FarmSave,
        private art: GuardArt, private blocked: () => boolean) {
        this.entry = uiButton(parent, 'ErrandEntry', 224, 56, '', '#a65322', () => {
            if (this.blocked() || this.open) return;
            if (sim.regrouping) {
                sim.regrouping = false;
                this.save.flush();
                this.update(0);
            } else if (sim.canRunErrand) this.begin();
        }, paintSign);
        this.entry.node.setPosition(NAV.drawer ? -106 : -244, -310);
        this.entry.label.node.setPosition(16, 0);
        const icon = art.sprite(this.entry.node, 'ErrandIcon', 34);
        icon.node.setPosition(-84, 0); art.show(icon, 'yard/board_icon_eggs');
        this.overlay = uiNode('ErrandOverlay', dialogs, 1280, 720);
        this.overlay.addComponent(BlockInputEvents);
        const shade = this.overlay.addComponent(Graphics);
        shade.fillColor = rgba('#091e23', .68); shade.rect(-640, -360, 1280, 720); shade.fill();
        const panel = board(this.overlay, art, 'ErrandBoard', 'oak', 0, 0, 936, 640);
        uiLabel(panel, '集市配货', 25, '#ffdf8c', true).node.setPosition(-177, 255);
        this.progress = uiLabel(panel, '', 18, '#ffecb2', true); this.progress.node.setPosition(0, 187);
        for (let i = 0; i < goods.length * 2; i++) {
            const button = uiButton(panel, 'Parcel_' + i, 178, 124, '', '#326656', () => this.flip(i), paintSign);
            button.node.setPosition((i % 4 - 1.5) * 198, i < 4 ? 85 : -54);
            button.label.node.setPosition(0, -43);
            const image = art.sprite(button.node, 'ParcelGoods', 74);
            image.node.setPosition(0, 10);
            this.tiles.push({ button, image });
        }
        this.note = uiLabel(panel, '', 16, '#602f1a', true); this.note.node.setPosition(0, -177);
        this.back = uiButton(panel, 'ErrandBack', 206, 42, '', '#276952', () => {
            this.overlay.active = false;
            this.update(0);
        }, paintSign);
        this.back.node.setPosition(0, -223);
        this.overlay.active = false;
        this.update(0);
    }
    /** Drawer entrance: cancels a regroup, otherwise leaves on an errand. */
    public launch() {
        if (this.blocked() || this.open) return;
        if (this.sim.regrouping) {
            this.sim.regrouping = false;
            this.save.flush();
            this.update(0);
        } else if (this.sim.canRunErrand) this.begin();
    }
    private begin() {
        this.revived = this.sim.waveState === 'over';
        this.deck = this.tiles.map((_, i) => i % goods.length);
        for (let i = this.deck.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [this.deck[i], this.deck[j]] = [this.deck[j], this.deck[i]];
        }
        this.first = this.second = -1; this.delay = 0; this.matched.clear();
        this.overlay.active = true;
        this.note.string = `主战场已暂停 · 配齐四对赚 ${CONFIG.ERRAND_GOLD}G` + (this.revived ? '，修复 40% 耐久并接着守本波' : ' · 每波限完成一次');
        this.back.updateText('先回农场');
        this.paint();
    }
    private flip(i: number) {
        if (!this.open || this.delay > 0 || this.matched.has(i) || i === this.first || !this.sim.canRunErrand) return;
        if (this.first < 0) this.first = i;
        else if (this.deck[this.first] !== this.deck[i]) {
            this.second = i;
            this.delay = .72;
        } else {
            this.matched.add(this.first); this.matched.add(i); this.first = -1;
            if (this.matched.size === this.tiles.length && this.sim.finishErrand()) {
                const saved = this.save.flush();
                this.note.string = `交货成功！+${CONFIG.ERRAND_GOLD}G` + (this.revived ? ' · 鸡舍已抢修' : '')
                    + (saved ? ' · 补好防线后点「继续守卫」' : ' · 本机存档失败');
                this.back.updateText('回农场整备');
            }
        }
        this.paint();
    }
    private paint() {
        this.progress.string = '翻开两件相同的货物    ·    已配好 ' + this.matched.size / 2 + ' / ' + goods.length + ' 对';
        this.tiles.forEach(({ button, image }, i) => {
            const done = this.matched.has(i), face = done || this.first === i || this.second === i;
            const [key, name] = goods[this.deck[i]];
            this.art.show(image, 'yard/' + (face ? key : 'market_crate'));
            button.updateText(face ? name + (done ? ' · 已装车' : '') : `货箱 ${i + 1}`);
            button.updateBg(done ? '#32744f' : face ? '#b76529' : '#365473');
        });
    }
    public update(dt: number) {
        if (this.open && this.delay > 0 && (this.delay -= dt) <= 0) {
            this.first = this.second = -1; this.paint();
        }
        const s = this.sim;
        // A first-wave loss can precede the farm tab. Keep the rescue action reachable.
        this.entry.node.active = !this.open && !this.blocked() && (NAV.drawer
            ? s.waveState === 'over' && s.canRunErrand : s.regrouping || s.canRunErrand);
        const value = s.regrouping ? '整备完毕 · 继续守卫' : `支线 · 集市配货 +${CONFIG.ERRAND_GOLD}G`;
        if (this.last !== value) {
            this.entry.updateText(value); this.entry.updateBg(s.regrouping ? '#207452' : '#a65322'); this.last = value;
        }
    }
}
