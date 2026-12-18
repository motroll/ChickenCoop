import { Graphics, Node, resources, Sprite, SpriteFrame, Texture2D, UIOpacity } from 'cc';
import { uiNode } from './UIKit';
import { hexColor, rgba, TAU } from './Utils';
import { WeatherKey } from './Weather';

/** Plates are local resources. The hand-drawn ground stays visible until the first load succeeds. */
export class WeatherView {
    private lower: Sprite;
    private upper: Sprite;
    private opacity: UIOpacity;
    private back: Graphics;
    private front: Graphics;
    private rain = 0;
    private snow = 0;
    public get snowCover() { return this.snow; }
    private drops = makeSeeds(320);
    private flakes = makeSeeds(196);
    private frames = new Map<string, SpriteFrame>();
    private loading = new Set<string>();
    private retryAt = new Map<string, number>();
    private shown: string | null = null;
    private elapsed = 0;
    private shownChapter=-1;
    private blend = 1;
    private disposed = false;

    constructor(parent: Node, private fallback: Node, frontParent: Node = parent) {
        const layer = (name: string) => {
            const sprite = uiNode(name, parent, 1280, 720).addComponent(Sprite);
            sprite.sizeMode = Sprite.SizeMode.CUSTOM;
            return sprite;
        };
        this.lower = layer('FarmPlate');
        this.upper = layer('IncomingFarmPlate');
        this.opacity = this.upper.node.addComponent(UIOpacity);
        this.back = uiNode('DistantWeather', parent, 1280, 720).addComponent(Graphics);
        this.front = uiNode('NearWeather', frontParent, 1280, 720).addComponent(Graphics);
    }

    public update(weather: WeatherKey, dt: number, chapter=0, season=1): void {
        const key = chapter ? 'chapter_'+chapter : weather==='snow' ? 'snow' : ['spring',weather,'autumn','snow'][season];
        const color = hexColor(key===weather ? '#ffffff' : {sunny:'#ffffff',cloudy:'#d6e4ec',rain:'#a0bbdb',snow:'#f2f8ff'}[weather]);
        this.elapsed += dt;
        const frame = this.frames.get(key);
        if (!frame && !this.loading.has(key) && this.elapsed >= (this.retryAt.get(key) || 0)) {
            this.loading.add(key);
            resources.load(`weather/${key}/texture`, Texture2D, (err, texture) => {
                this.loading.delete(key);
                if (this.disposed) return;
                if (err || !texture) { this.retryAt.set(key, this.elapsed + 10); return; }
                const f = new SpriteFrame(); f.texture = texture; this.frames.set(key, f);
            });
        }
        // A stale chapter has the wrong dirt tracks. Keep the active routes visible during a failed load.
        if (!frame && this.shownChapter!==chapter) {
            this.fallback.active=true;this.upper.node.active=false;this.lower.node.active=false;
            this.shown=null;this.blend=1;
        }
        if (frame && key !== this.shown) {
            this.upper.node.active=true;
            this.shownChapter=chapter;
            this.lower.color = this.upper.color;
            this.lower.spriteFrame = this.upper.spriteFrame || frame;
            for (const [id,f] of this.frames) if (f !== this.lower.spriteFrame && f !== frame) {
                f.destroy(); this.frames.delete(id);
            }
            this.upper.spriteFrame = frame;
            this.blend = this.shown === null ? 1 : 0;
            this.shown = key;
            this.fallback.active = false;
        }
        this.upper.color = color;
        this.blend = Math.min(1, this.blend + dt / .85);
        this.opacity.opacity = Math.round(255 * this.blend);
        this.lower.node.active = this.blend < 1;
        // Precipitation follows the simulation even if a JPG is still loading or fails.
        const step = dt / .85;
        if (!this.rain && !this.snow && weather !== 'rain' && weather !== 'snow') return;
        this.rain = Math.max(0, Math.min(1, this.rain + (weather === 'rain' ? step : -step)));
        this.snow = Math.max(0, Math.min(1, this.snow + (weather === 'snow' ? step : -step)));
        this.back.clear();
        this.front.clear();
        if (this.rain > 0) this.drawRain();
        if (this.snow > 0) this.drawSnow();
    }

    private drawRain(): void {
        const g = this.back;
        const t = this.elapsed;
        const gust = .22 + .045 * Math.sin(t * 1.6) + .025 * Math.sin(t * .64);
        this.streaks(g, 0, 182, 550, 15, 1.1, .4, gust);
        this.streaks(g, 182, 270, 740, 23, 1.55, .6, gust);
        this.streaks(this.front, 270, this.drops.length, 940, 32, 2, .77, gust);

        // Short drops finish at their actual impact point. Spread the hits over the yard.
        g.strokeColor = rgba('#d5f5ff', .69 * this.rain);
        g.lineWidth = 1.45;
        for (let i = 0; i < 72; i++) {
            const p = this.drops[i];
            const cycle = t * (.82 + .35 * p.depth) + p.phase;
            const hit = Math.floor(cycle);
            const a = cycle - hit;
            const x = -630 + (p.x + hit * 397) % 1260;
            const y = 174 - ((p.depth * 510 + hit * 137) % 510);
            if (a < .68) {
                const height = (.68 - a) * 690;
                g.moveTo(x - height * gust, y + height);
                g.lineTo(x - (height + 19) * gust, y + height + 19);
            } else {
                const u = (a - .68) / .32;
                const radius = 2 + u * (7 + p.phase * 7);
                g.ellipse(x, y, radius, radius * .31);
                if (u < .56) {
                    const h = 7 * Math.sin(u * Math.PI / .56);
                    g.moveTo(x - radius, y + h); g.lineTo(x - radius - 1.8, y + h + 2);
                    g.moveTo(x + radius, y + h); g.lineTo(x + radius + 1.8, y + h + 2);
                }
            }
        }
        g.stroke();

        // Puddle centres in the baked rain plate, converted from image pixels.
        g.lineWidth = 1.25;
        for (let ring = 0; ring < 2; ring++) {
            g.strokeColor = rgba('#daf6ff', (ring ? .36 : .78) * this.rain);
            for (let i = 0; i < PUDDLES.length; i++) {
                const [px, py] = PUDDLES[i];
                const age = (t * (1.3 + (i % 4) * .21) + i * .37) % 1;
                const r = (ring ? 5 : 1) + age * 9;
                g.ellipse(px - 640, 360 - py, r, r * .32);
            }
            g.stroke();
        }
    }

    private streaks(g: Graphics, start: number, end: number, speed: number,
        length: number, width: number, opacity: number, gust: number): void {
        g.strokeColor = rgba('#ddf6ff', opacity * this.rain);
        g.lineWidth = width;
        for (let i = start; i < end; i++) {
            const p = this.drops[i];
            const fall = p.phase * 810 + this.elapsed * speed * (.84 + .32 * p.depth);
            const y = 395 - fall % 810;
            const x = (p.x + Math.floor(fall / 810) * 317 + (fall % 810) * gust) % 1380 - 690;
            const size = length * (.7 + .6 * p.phase);
            g.moveTo(x, y);
            g.lineTo(x + gust * size, y - size);
        }
        g.stroke();
    }

    private drawSnow(): void {
        // A blue edge keeps white flakes legible over the snow-covered ground.
        const t = this.elapsed;
        const wind = 22 * Math.sin(t * .65) + 8 * Math.sin(t * 1.4);
        for (const p of this.flakes) {
            const fall = p.phase * 784 + t * (39 + 78 * p.depth);
            p.cy = 392 - fall % 784;
            p.cx = (p.x + Math.floor(fall / 784) * 457 + t * (10 + 14 * p.depth)) % 1440 - 720
                + wind + Math.sin(p.phase * TAU + t * (1.1 + p.depth)) * (9 + 14 * p.depth);
        }
        this.flurry(this.back, 0, 108, 1.65, .84);
        this.flurry(this.back, 108, 154, 2.6, .89);
        this.flurry(this.front, 154, 174, 3.6, .97);
        const g = this.front;
        for (let pass = 0; pass < 2; pass++) {
            g.strokeColor = pass ? rgba('#ffffff', this.snow) : rgba('#4783ba', .61 * this.snow);
            g.lineWidth = pass ? 1.9 : 3.6;
            for (let i = 174; i < this.flakes.length; i++) {
                const p = this.flakes[i];
                const size = 5 + 3 * p.depth;
                for (let arm = 0; arm < 3; arm++) {
                    const angle = arm * Math.PI / 3 + t * (p.phase - .5) * 1.7;
                    const dx = Math.cos(angle) * size, dy = Math.sin(angle) * size;
                    g.moveTo(p.cx - dx, p.cy - dy); g.lineTo(p.cx + dx, p.cy + dy);
                }
            }
            g.stroke();
        }
    }

    private flurry(g: Graphics, start: number, end: number, size: number, opacity: number): void {
        for (let pass = 0; pass < 2; pass++) {
            g.fillColor = pass ? rgba('#ffffff', opacity * this.snow) : rgba('#427aad', .57 * this.snow);
            for (let i = start; i < end; i++) {
                const p = this.flakes[i];
                const r = size * (.85 + .5 * p.depth);
                g.circle(p.cx, p.cy - (pass ? 0 : .6), r + (pass ? 0 : 1));
            }
            g.fill();
        }
    }

    public dispose(): void {
        this.disposed = true;
        this.lower.spriteFrame = null; this.upper.spriteFrame = null;
        for (const frame of this.frames.values()) frame.destroy();
        this.frames.clear();
    }
}

/** Fixed pools; no per-particle nodes, timers or allocations in the frame loop. */
function makeSeeds(count: number) {
    let seed = 7351 + count;
    const rand = () => {
        seed = (seed * 1664525 + 1013904223) >>> 0;
        return seed / 4294967296;
    };
    return Array.from({ length: count }, () => ({
        x: rand() * 1440, depth: rand(), phase: rand(), cx: 0, cy: 0,
    }));
}

const PUDDLES = [
    [81, 383], [219, 322], [308, 355], [394, 408], [640, 388], [698, 412],
    [867, 324], [978, 382], [193, 455], [815, 480], [347, 235], [655, 258], [474, 485],
];
