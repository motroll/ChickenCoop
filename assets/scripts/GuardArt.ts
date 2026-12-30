import { Graphics, Label, Node, Rect, resources, Size, Sprite, SpriteFrame, Texture2D, UITransform } from 'cc';
import { CONFIG } from './Config';
import { TowerType } from './Types';
import { uiLabel } from './UIKit';

export function guardFrame(type: string, level: number, alternate=false): string {
    return 'guards/' + type + (alternate && level>=3 ? '_b' : '') + (level >= 5 ? '_5' : level >= 3 ? '_3' : '');
}

/** 同名的动态精灵必须各自一个节点；按名字复用会让同类型护卫互相抢 sprite。 */
function spawnSlot(parent: Node, name: string, size: number): Node {
    const n = new Node(name);
    n.layer = parent.layer;
    const tf = n.addComponent(UITransform);
    tf.setContentSize(size, size);
    tf.setAnchorPoint(.5, .5);
    parent.addChild(n);
    return n;
}

/** One shared frame per resource. While a pose loads, keep displaying the previous one. */
export class GuardArt {
    private frames = new Map<string, SpriteFrame>();
    private waiting = new Map<string, Set<Sprite>>();
    private requested = new WeakMap<Sprite, string>();
    // One horizontal strip per visible species/rank, shared even in a crowded formation.
    private strips = new Map<string, SpriteFrame[]>();
    private spriteCursors = new WeakMap<Node, Map<string, number>>();
    private retried = new Map<string, number>();
    private disposed = false;

    showGuard(sprite: Sprite, key: string, pose: number): void {
        if (this.disposed) return;
        let strip = this.strips.get(key);
        if (!strip) {
            strip = [];
            this.strips.set(key, strip);
            resources.load(`${key}_poses/texture`, Texture2D, (err, texture) => {
                // Never write a sprite from this callback: it may have ranked up or gone away.
                if (this.disposed || err || !texture || !(texture.height > 0) || texture.width !== texture.height * 6) return;
                const w = texture.height;
                for (let i = 0; i < 6; i++) {
                    const frame = new SpriteFrame();
                    frame.reset({texture, rect: new Rect(i*w, 0, w, w), originalSize: new Size(w,w)});
                    frame.packable = false;
                    strip.push(frame);
                }
            });
        }
        const frame = pose && strip[pose < 0 ? pose + 3 : pose + 2];
        if (!frame) {
            // Neutral, missing or still loading: use the original art for this rank.
            this.show(sprite, key);
            return;
        }
        const previous = this.requested.get(sprite);
        if (previous) {
            this.waiting.get(previous)?.delete(sprite);
            this.requested.delete(sprite);
        }
        if (sprite.spriteFrame !== frame) sprite.spriteFrame = frame;
    }

    create(parent: Node, type: TowerType, size: number, level = 1): Node {
        const sprite = this.sprite(parent, `Guard_${type}`, size);
        this.show(sprite, guardFrame(type,level), CONFIG.TOWERS[type].name);
        return sprite.node;
    }

    sprite(parent: Node, name: string, size: number): Sprite {
        // Reuse authored prefab sprites. A few market shelves intentionally
        // share the same name, so consume matching siblings in call order.
        const siblings = parent.children.filter(child => child.name === name);
        const cursors = this.spriteCursors.get(parent) || new Map<string, number>();
        this.spriteCursors.set(parent, cursors);
        const cursor = cursors.get(name) || 0;
        cursors.set(name, cursor + 1);
        const authored = siblings[cursor];
        // 没有预制体骨架时必须新建节点，不能走 uiNode：它按名字复用已有子节点，
        // 会让同类型的第二座护卫直接拿到第一座的 sprite —— 于是同一类护卫只有一座
        // 有模型，其余的只剩底座（底座是 Graphics 每帧画的，所以看起来"模型丢了"）。
        let node = authored || spawnSlot(parent, name, size);
        // A malformed/old prefab may have left a Graphics or Label on the
        // authored slot.  Never add a second renderable to that same node:
        // use an explicit child slot so the art still appears and Cocos does
        // not emit "Can't add renderable component ... already have one".
        if (!node.getComponent(Sprite) && (node.getComponent(Graphics) || node.getComponent(Label))) {
            const child = node.getChildByName('__RuntimeSprite') || spawnSlot(node, '__RuntimeSprite', size);
            node = child;
        }
        const sprite = node.getComponent(Sprite) || node.addComponent(Sprite);
        sprite.sizeMode = Sprite.SizeMode.CUSTOM;
        return sprite;
    }

    show(sprite: Sprite, key: string, fallback?: string): boolean {
        const prev = this.requested.get(sprite);
        if (prev === key) return !!sprite.spriteFrame;
        if (prev) this.waiting.get(prev)?.delete(sprite);
        this.requested.set(sprite, key);
        const frame = this.frames.get(key);
        if (frame) { sprite.spriteFrame = frame; return true; }
        const queue = this.waiting.get(key);
        if (queue) { queue.add(sprite); return !!sprite.spriteFrame; }
        this.waiting.set(key, new Set([sprite]));
        resources.load(`${key}/texture`, Texture2D, (err, texture) => {
            if (this.disposed) return;
            const targets = this.waiting.get(key)!;
            this.waiting.delete(key);
            if (err || !texture) {
                // 这里的失败以前是彻底静默的：底座还画着，模型就永远空白。
                // 编辑器重导入贴图或脚本热重载时偶发一次失败很常见，必须留下痕迹。
                console.warn(`[GuardArt] 贴图加载失败：${key}`);
                for (const target of targets) {
                    if (fallback && target.isValid) uiLabel(target.node, fallback, 13, '#593729', true);
                }
                return;
            }
            const loaded = new SpriteFrame();
            loaded.texture = texture;
            this.frames.set(key, loaded);
            for (const target of targets) if (target.isValid) target.spriteFrame = loaded;
        });
        return !!sprite.spriteFrame;
    }

    /**
     * 一旦某张贴图请求失败，requested 里已经记下这个 key，后面同 key 的调用会直接返回，
     * 于是这个护卫模型永生空白——只有底座还在。渲染循环每帧调这里做兜底：
     * 没有 spriteFrame 就隔两秒重新请求一次，让偶发失败自己恢复。
     */
    rescue(sprite: Sprite, key: string): void {
        if (this.disposed || sprite.spriteFrame) return;
        const now = Date.now();
        if ((this.retried.get(key) ?? 0) > now) return;
        this.retried.set(key, now + 2000);
        this.requested.delete(sprite);
        this.show(sprite, key);
    }

    dispose(): void {
        this.disposed = true;
        this.waiting.clear();
        for (const frame of this.frames.values()) frame.destroy();
        this.frames.clear();
        for (const strip of this.strips.values()) for (const frame of strip) frame.destroy();
        this.strips.clear();
    }
}
