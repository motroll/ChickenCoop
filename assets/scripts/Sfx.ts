import { AudioClip, AudioSource, Node, resources } from 'cc';

/**
 * 音效引擎。
 * 打击类声音不再用单个振荡器，而是「噪声瞬态 + 低频实体」两层叠加：
 * 瞬态给出材质（木质带通、金属高 Q、皮肉低通），实体给出重量。
 * 每次播放都带 5-8% 的音高与滤波随机，连打不会像机器枪。
 */
class SoundManager {
    private ctx: AudioContext | null = null;
    public enabled = true;
    public bgmEnabled = true;
    private source?: AudioSource;
    private sampleSource?: AudioSource;
    private samples = new Map<string, AudioClip>();
    private request = 0;
    private hidden = false;
    private last = new Map<string, number>();
    private master?: GainNode;
    private sfxGain?: GainNode;
    private ambGain?: GainNode;
    private noise?: AudioBuffer;
    private bgmBase = 0;
    private duckTimer?: ReturnType<typeof setTimeout>;
    private rain?: { src: AudioBufferSourceNode; lfo: OscillatorNode; gain: GainNode };
    private wind?: { src: AudioBufferSourceNode; lfo: OscillatorNode; gain: GainNode };
    private cicada?: { src: AudioBufferSourceNode; lfo: OscillatorNode; swell: OscillatorNode; gain: GainNode };
    private dripTimer = 0;
    private frogTimer = 0;
    private birdTimer = 0;
    private cricketTimer = 0;
    private ambLevel = 1;
    private ambHold?: ReturnType<typeof setTimeout>;
    private resumeAt = 0;
    /** 三档音量分层：危险 > 武器 > 装饰，压住叠音的杂乱感。 */
    private lastDanger = 0;
    private weaponBudget = 4;
    private weaponAt = 0;
    /** 背景旋律的速度档，跟着天气与时节换。 */
    private bgmKey = '';
    private bgmAt = 0;
    private env = { weather: 'sunny', season: 0, night: 0 };

    private ready(name: string, ms: number) {
        if (!this.enabled || this.hidden || typeof window === 'undefined') return false;
        const now = Date.now();
        if (now - (this.last.get(name) ?? -Infinity) < ms) return false;
        this.last.set(name, now);
        return true;
    }

    private getContext(): AudioContext | null {
        if (!this.enabled || this.hidden) return null;
        if (!this.ctx && typeof window !== 'undefined') {
            const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
            if (AudioCtx) {
                this.ctx = new AudioCtx();
            }
        }
        if (this.ctx && this.ctx.state === 'suspended' && Date.now() - this.resumeAt > 500) {
            this.resumeAt = Date.now();
            this.ctx.resume().catch(() => {});
        }
        return this.ctx;
    }

    /** 主总线：压限 + 轻增益；音效与环境各走一条子总线，方便整体让位。 */
    private bus(): AudioNode | null {
        const ctx = this.getContext();
        if (!ctx) return null;
        if (!this.master) {
            const comp = ctx.createDynamicsCompressor();
            comp.threshold.value = -16;
            comp.knee.value = 14;
            comp.ratio.value = 4;
            comp.attack.value = 0.003;
            comp.release.value = 0.2;
            const master = ctx.createGain();
            master.gain.value = 0.92;
            master.connect(comp);
            comp.connect(ctx.destination);
            const sfx = ctx.createGain(); sfx.gain.value = 1; sfx.connect(master);
            const amb = ctx.createGain(); amb.gain.value = 1; amb.connect(master);
            this.master = master;
            this.sfxGain = sfx;
            this.ambGain = amb;
        }
        return this.master;
    }

    /** 打击与界面音效的子总线。 */
    private fx(): AudioNode | null { return this.bus() ? this.sfxGain : null; }

    /** 环境声的子总线，交战激烈时整体压下去。 */
    private ambient(): AudioNode | null { return this.bus() ? this.ambGain : null; }

    /** 危险音响一次就占住优先级最高的一层，装饰音在 80ms 内让开。 */
    private danger() {
        this.lastDanger = Date.now();
        this.duckBeds(0.55, 260);
    }

    private crowded(ms = 80): boolean { return Date.now() - this.lastDanger < ms; }

    /** 武器音效的令牌桶：90ms 内最多 4 记，塔再多也不会糊成一片。 */
    private takeWeapon(): boolean {
        const now = Date.now();
        if (now - this.weaponAt > 90) { this.weaponAt = now; this.weaponBudget = 4; }
        if (this.weaponBudget <= 0) return false;
        this.weaponBudget--;
        return true;
    }

    /** 一秒白噪声，循环取样做瞬态，省掉每次分配。 */
    private grain(): AudioBuffer | null {
        const ctx = this.ctx;
        if (!ctx) return null;
        if (!this.noise) {
            const len = Math.floor(ctx.sampleRate * 0.6);
            const buf = ctx.createBuffer(1, len, ctx.sampleRate);
            const data = buf.getChannelData(0);
            for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
            this.noise = buf;
        }
        return this.noise;
    }

    private rand(spread = 0.06) { return 1 + (Math.random() * 2 - 1) * spread; }

    private fade(param: AudioParam, target: number, seconds = 0.8) {
        const ctx = this.ctx;
        if (!ctx) return;
        const now = ctx.currentTime;
        param.cancelScheduledValues(now);
        param.setValueAtTime(param.value, now);
        param.linearRampToValueAtTime(target, now + seconds);
    }

    /** 雨声：限带噪声 + 缓慢摆动的低通，避免“白噪音糊一层”。 */
    private startRain(): void {
        const ctx = this.getContext(), bus = this.ambient(), buf = this.grain();
        if (!ctx || !bus || !buf) return;
        const src = ctx.createBufferSource();
        src.buffer = buf; src.loop = true;
        const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 420; hp.Q.value = 0.6;
        const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1500; lp.Q.value = 0.8;
        const lfo = ctx.createOscillator(); lfo.type = 'sine'; lfo.frequency.value = 0.09;
        const depth = ctx.createGain(); depth.gain.value = 320;
        lfo.connect(depth); depth.connect(lp.frequency);
        const gain = ctx.createGain(); gain.gain.value = 0.0001;
        src.connect(hp); hp.connect(lp); lp.connect(gain); gain.connect(bus);
        src.start(); lfo.start();
        this.fade(gain.gain, 0.115, 1.2);
        this.rain = { src, lfo, gain };
    }

    /** 蝉鸣：高频窄带噪声 + 6Hz 颤音 + 十几秒一次的起伏。 */
    private startCicada(): void {
        const ctx = this.getContext(), bus = this.ambient(), buf = this.grain();
        if (!ctx || !bus || !buf) return;
        const src = ctx.createBufferSource();
        src.buffer = buf; src.loop = true; src.playbackRate.value = 1.4;
        const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 5200; bp.Q.value = 9;
        const gain = ctx.createGain(); gain.gain.value = 0.02;
        const lfo = ctx.createOscillator(); lfo.type = 'sine'; lfo.frequency.value = 6.2;
        const trem = ctx.createGain(); trem.gain.value = 0.018;
        lfo.connect(trem); trem.connect(gain.gain);
        const swell = ctx.createOscillator(); swell.type = 'sine'; swell.frequency.value = 0.11;
        const width = ctx.createGain(); width.gain.value = 0.012;
        swell.connect(width); width.connect(gain.gain);
        src.connect(bp); bp.connect(gain); gain.connect(bus);
        src.start(); lfo.start(); swell.start();
        this.fade(gain.gain, 0.026, 2.5);
        this.cicada = { src, lfo, swell, gain };
    }

    private stopRain(): void {
        const bed = this.rain; this.rain = undefined;
        if (!bed) return;
        this.fade(bed.gain.gain, 0.0001, 1.1);
        setTimeout(() => { try { bed.src.stop(); bed.lfo.stop(); } catch (e) { /* 已停 */ } }, 1200);
    }

    private stopCicada(): void {
        const bed = this.cicada; this.cicada = undefined;
        if (!bed) return;
        this.fade(bed.gain.gain, 0.0001, 1.6);
        setTimeout(() => { try { bed.src.stop(); bed.lfo.stop(); bed.swell.stop(); } catch (e) { /* 已停 */ } }, 1700);
    }

    /** 雪天的冷风：一条很闷的气流，靠超慢的滤波摆动出“呼——”，不加高频颗粒（雪是闷的）。 */
    private startWind(): void {
        const ctx = this.getContext(), bus = this.ambient(), buf = this.grain();
        if (!ctx || !bus || !buf) return;
        const src = ctx.createBufferSource();
        src.buffer = buf; src.loop = true; src.playbackRate.value = 0.5;
        const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 340; bp.Q.value = 0.55;
        const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1100; lp.Q.value = 0.6;
        const lfo = ctx.createOscillator(); lfo.type = 'sine'; lfo.frequency.value = 0.045;
        const depth = ctx.createGain(); depth.gain.value = 170;
        lfo.connect(depth); depth.connect(bp.frequency);
        const gain = ctx.createGain(); gain.gain.value = 0.0001;
        src.connect(bp); bp.connect(lp); lp.connect(gain); gain.connect(bus);
        src.start(); lfo.start();
        this.fade(gain.gain, 0.07, 2.2);
        this.wind = { src, lfo, gain };
    }

    private stopWind(): void {
        const bed = this.wind; this.wind = undefined;
        if (!bed) return;
        this.fade(bed.gain.gain, 0.0001, 1.4);
        setTimeout(() => { try { bed.src.stop(); bed.lfo.stop(); } catch (e) { /* 已停 */ } }, 1500);
    }

    /** 环境床的整体电平：战斗中随敌人数量让位，给打击声腾空间。 */
    private setAmbLevel(level: number) {
        const target = Math.max(0.45, Math.min(1, level));
        if (Math.abs(target - this.ambLevel) < 0.03) return;
        this.ambLevel = target;
        const gain = this.ambGain?.gain;
        if (gain) this.fade(gain, target, 1.6);
    }

    /** 危险音响起的瞬间把环境床压一下，让“鸡舍受击”浮出来。 */
    private duckBeds(depth = 0.55, ms = 260) {
        const gain = this.ambGain?.gain;
        if (!gain) return;
        this.fade(gain, Math.max(0.2, this.ambLevel * depth), 0.1);
        if (this.ambHold) clearTimeout(this.ambHold);
        this.ambHold = setTimeout(() => this.fade(gain, this.ambLevel, 0.3), ms);
    }

    /** 春季/秋季的白天鸟叫：两三个上行的短啾，间隔随机。 */
    private chirp(): void {
        const notes = 2 + Math.floor(Math.random() * 2);
        const base = 1900 + Math.random() * 800;
        for (let i = 0; i < notes; i++) {
            const hz = base * (1 + i * 0.12);
            setTimeout(() => this.playTone(hz, 0.055 + Math.random() * 0.04, 'sine', 0.022, hz * 1.3), i * (70 + Math.random() * 45));
        }
    }

    /** 秋夜的蟋蟀：三连短脉冲，节奏比蛙鸣规整。 */
    private cricket(): void {
        const hz = 4200 + Math.random() * 500;
        for (let i = 0; i < 3; i++) {
            setTimeout(() => this.thump(hz, 0.97, 0.026, 0.016, 'sine'), i * 42);
        }
    }

    /** 一声蛙鸣：几段短促脉冲，低沉的用 150Hz 当牛蛙。 */
    private croak(): void {
        const base = Math.random() < 0.28 ? 150 * this.rand(0.12) : (300 + Math.random() * 110);
        const pulses = 3 + Math.floor(Math.random() * 4);
        const gap = 34 + Math.random() * 22;
        const level = base < 200 ? 0.05 : 0.038;
        for (let i = 0; i < pulses; i++) {
            setTimeout(() => this.thump(base * (1 - i * 0.015), 0.88, 0.028, level), i * gap);
        }
    }

    /**
     * 环境声跟随天气、季节和昼夜。
     * night 是 0（白天）到 1（深夜）的连续值，直接取 WorldView 的黑暗度。
     * heat 是 0..1 的战况热度（敌人数量），交战时环境床整体让位。
     *
     * 分层规矩：天气床最多一条（雨或风），生物层最多一条（蝉/鸟/蟋蟀/蛙），
     * 两条以上就会糊成背景噪声，反而听不出天气。
     */
    public ambience(weather: string, season: number, night: number, dt: number, heat = 0): void {
        const ctx = this.getContext();
        if (!ctx || !this.enabled || this.hidden) {
            if (this.rain) this.stopRain();
            if (this.wind) this.stopWind();
            if (this.cicada) this.stopCicada();
            return;
        }
        this.env = { weather, season, night };
        this.setAmbLevel(1 - Math.max(0, Math.min(1, heat)) * 0.4);

        const raining = weather === 'rain';
        const snowing = weather === 'snow';
        const clear = !raining && !snowing;

        // 天气床：雨与风互斥
        if (raining && !this.rain) this.startRain();
        else if (!raining && this.rain) this.stopRain();
        if (snowing && !this.wind) this.startWind();
        else if (!snowing && this.wind) this.stopWind();

        // 生物层：雨天和雪天一律闭嘴，晴天只留一条
        const summer = season === 1, autumn = season === 2;
        const cicadaNow = summer && clear && night < 0.38 && (weather === 'sunny' || weather === 'cloudy');
        if (cicadaNow && !this.cicada) this.startCicada();
        else if (!cicadaNow && this.cicada) this.stopCicada();

        // 雨点打在棚顶的零星滴答
        if (raining) {
            this.dripTimer -= dt;
            if (this.dripTimer <= 0) {
                this.dripTimer = 0.22 + Math.random() * 0.95;
                this.thump(900 + Math.random() * 900, 0.4, 0.05, 0.016);
            }
        }

        // 春秋白天的鸟叫；夏天白天有蝉就不再叠鸟
        const birdsNow = clear && !summer && night < 0.4;
        if (birdsNow) {
            this.birdTimer -= dt;
            if (this.birdTimer <= 0) {
                this.birdTimer = Math.abs(this.birdTimer) + 3.5 + Math.random() * 5;
                this.chirp();
            }
        } else if (this.birdTimer < 0) this.birdTimer = 0;

        // 秋夜的蟋蟀；夏夜换成蛙
        const cricketNow = autumn && clear && night > 0.45;
        if (cricketNow) {
            this.cricketTimer -= dt;
            if (this.cricketTimer <= 0) {
                this.cricketTimer = Math.abs(this.cricketTimer) + 0.9 + Math.random() * 0.8;
                this.cricket();
            }
        } else if (this.cricketTimer < 0) this.cricketTimer = 0;

        const frogsNow = summer && night > 0.5;
        if (frogsNow) {
            this.frogTimer -= dt;
            if (this.frogTimer <= 0) {
                this.frogTimer = 1.4 + Math.random() * (raining ? 4.5 : 3.0);
                if (!raining || Math.random() < 0.55) this.croak();
            }
        } else if (this.frogTimer < 0) this.frogTimer = 0;

        // 旋律速度：只在天亮（准备阶段）换档，避免打到一半突然变速
        const want = this.tempoKey(weather, season);
        if (want !== this.bgmKey && night < 0.45) this.retune(want);
    }

    /** 晴与夏往快走，雨雪与冬往慢走；平时保持原速。 */
    private tempoKey(weather: string, season: number): string {
        const score = (season === 1 ? 1 : season === 3 ? -1 : 0) +
            (weather === 'rain' || weather === 'snow' ? -1 : weather === 'sunny' ? 0.5 : 0);
        if (score >= 1) return 'music/coop_theme_fast';
        if (score <= -1) return 'music/coop_theme_slow';
        return 'music/coop_theme';
    }

    /** 换速度档：先淡出，换曲，再淡入。只在天亮时被调用，所以听感上像换了张唱片。 */
    private retune(key: string): void {
        const s = this.source;
        if (!s?.isValid || !s.clip || !this.bgmKey || !this.enabled || !this.bgmEnabled || this.hidden) return;
        if (Date.now() - this.bgmAt < 40000) return;
        this.bgmAt = Date.now();
        this.fadeBgm(0.001, 520, () => this.music(false, undefined, key));
    }

    /** 音乐音量用步进渐变，AudioSource 的 volume 没有斜坡。 */
    private fadeBgm(to: number, ms: number, done?: () => void) {
        const s = this.source;
        const from = s?.volume ?? 0;
        const steps = Math.max(2, Math.round(ms / 45));
        let i = 0;
        const tick = () => {
            if (!this.source?.isValid) return;
            i++;
            this.source.volume = from + (to - from) * (i / steps);
            if (i < steps) setTimeout(tick, 45);
            else done?.();
        };
        tick();
    }

    /** 空气/材质层：一段被带通塑形的噪声。 */
    private grainHit(freq: number, q: number, dur: number, gain: number, type: BiquadFilterType = 'bandpass', sweep = 1) {
        const ctx = this.getContext(), buf = this.grain(), bus = this.fx();
        if (!ctx || !buf || !bus) return;
        try {
            const src = ctx.createBufferSource();
            src.buffer = buf;
            src.playbackRate.value = this.rand(0.08);
            const filter = ctx.createBiquadFilter();
            filter.type = type;
            filter.Q.value = q;
            filter.frequency.value = freq * this.rand(0.05);
            const now = ctx.currentTime;
            if (sweep !== 1) filter.frequency.exponentialRampToValueAtTime(Math.max(80, freq * sweep), now + dur);
            const env = ctx.createGain();
            env.gain.setValueAtTime(0.0001, now);
            env.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), now + 0.0025);
            env.gain.exponentialRampToValueAtTime(0.0008, now + dur);
            src.connect(filter); filter.connect(env); env.connect(bus);
            src.start(now, Math.random() * 0.35, dur + 0.04);
            src.stop(now + dur + 0.05);
        } catch (e) {
            // 静默容错
        }
    }

    /** 重量层：低频滑音，负责“砰”的那一下。 */
    private thump(freq: number, ratio: number, dur: number, gain: number, type: OscillatorType = 'sine') {
        const ctx = this.getContext(), bus = this.fx();
        if (!ctx || !bus) return;
        try {
            const osc = ctx.createOscillator();
            osc.type = type;
            const now = ctx.currentTime;
            osc.frequency.setValueAtTime(Math.max(24, freq * this.rand(0.05)), now);
            osc.frequency.exponentialRampToValueAtTime(Math.max(24, freq * ratio), now + dur);
            const env = ctx.createGain();
            env.gain.setValueAtTime(0.0001, now);
            env.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), now + 0.004);
            env.gain.exponentialRampToValueAtTime(0.0008, now + dur);
            osc.connect(env); env.connect(bus);
            osc.start(now); osc.stop(now + dur + 0.02);
        } catch (e) {
            // 静默容错
        }
    }

    /** 大动作时把背景音乐压一下，让打击声浮出来。 */
    private duck(depth = 0.7, ms = 150) {
        const s = this.source;
        if (!s?.isValid || !s.clip || !this.bgmBase) return;
        s.volume = this.bgmBase * depth;
        if (this.duckTimer) clearTimeout(this.duckTimer);
        this.duckTimer = setTimeout(() => {
            if (this.source?.isValid) this.source.volume = this.bgmBase;
        }, ms);
    }

    /** 播放简单音符 */
    public playTone(
        freq: number,
        duration: number,
        type: OscillatorType = 'sine',
        volume = 0.2,
        glideFreq?: number
    ): void {
        const ctx = this.getContext(), bus = this.fx();
        if (!ctx || !bus) return;
        try {
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = type;
            const now = ctx.currentTime;
            osc.frequency.setValueAtTime(freq, now);
            if (glideFreq !== undefined) {
                osc.frequency.exponentialRampToValueAtTime(Math.max(20, glideFreq), now + duration);
            }

            gain.gain.setValueAtTime(volume, now);
            gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

            osc.connect(gain);
            gain.connect(bus);

            osc.start(now);
            osc.stop(now + duration);
        } catch (e) {
            // 静默容错
        }
    }

    /** 母鸡下蛋：布一声轻响 + 三连升的咯哒 */
    public playEggLaid(): void {
        if (!this.ready('EggLaid', 200)) return;
        this.grainHit(1700, 1.6, 0.04, 0.05);
        this.playTone(330, 0.08, 'triangle', 0.18, 440);
        setTimeout(() => this.playTone(440, 0.08, 'triangle', 0.2, 550), 90);
        setTimeout(() => this.playTone(550, 0.15, 'triangle', 0.22, 660), 180);
    }

    /** 鸡蛋孵化：壳裂 + 绒毛翅膀 + 雏鸡叫 */
    public playHatch(): void {
        if (!this.ready('Hatch', 270)) return;
        this.grainHit(3400, 2.6, 0.05, 0.13, 'bandpass', 0.55);
        this.grainHit(1100, 1.2, 0.11, 0.07, 'lowpass');
        setTimeout(() => this.playTone(1180, 0.09, 'sine', 0.12, 1700), 55);
        setTimeout(() => this.playTone(1320, 0.12, 'sine', 0.11, 1840), 150);
    }

    /** 卖出收钱：金属币边的叮 + 两个音 */
    public playSell(): void {
        if (this.crowded()) return;
        this.grainHit(5200, 7, 0.06, 0.06, 'highpass');
        this.playTone(987.77, 0.08, 'sine', 0.2);
        setTimeout(() => this.playTone(1318.51, 0.2, 'sine', 0.23), 80);
    }

    /** 通用点击：一记很短的木鱼，不加音高 */
    public playButton(): void {
        if (this.crowded()) return;
        this.grainHit(2400, 5, 0.03, 0.1, 'highpass');
        this.thump(520, 0.62, 0.05, 0.05, 'triangle');
    }

    /** 建造/升级：夯土落地 + 木料扣合两次 */
    public playBuild(): void {
        this.grainHit(300, 0.8, 0.14, 0.16, 'lowpass');
        this.thump(150, 0.55, 0.18, 0.2, 'triangle');
        setTimeout(() => this.grainHit(900, 1.6, 0.06, 0.09), 55);
        this.duck(0.78, 130);
    }

    /** 玉米机枪：小爆裂，只有 50 毫秒 */
    public playPopcornShot(): void {
        if (!this.ready('PopcornShot', 78) || !this.takeWeapon()) return;
        this.grainHit(1900, 1.5, 0.045, 0.12);
        this.thump(185, 0.45, 0.07, 0.09, 'triangle');
    }

    /** 弹弓：皮筋收势的呼啸，滤波往上扫 */
    public playSlingshot(): void {
        if (!this.ready('Slingshot', 120) || !this.takeWeapon()) return;
        this.grainHit(850, 1.1, 0.16, 0.1, 'bandpass', 2.6);
        this.thump(120, 0.45, 0.12, 0.07);
    }

    /** 捕兽夹：高 Q 金属咬合 + 回弹 */
    public playTrapSnap(): void {
        if (!this.ready('TrapSnap', 100) || !this.takeWeapon()) return;
        this.grainHit(3600, 9, 0.05, 0.15);
        this.grainHit(1400, 3.5, 0.08, 0.1);
        this.thump(240, 0.5, 0.09, 0.09, 'square');
        setTimeout(() => this.grainHit(2600, 6, 0.05, 0.07), 34);
    }

    /** 特斯拉：三簇放电噪声，间隔随机所以不重复 */
    public playTesla(): void {
        if (!this.ready('Tesla', 118) || !this.takeWeapon()) return;
        const bursts = 3;
        for (let i = 0; i < bursts; i++) {
            setTimeout(() => this.grainHit(3800 + Math.random() * 2400, 3, 0.032, 0.1), i * (12 + Math.random() * 16));
        }
        this.thump(320, 0.5, 0.1, 0.05, 'sawtooth');
    }

    /** 激光：快速下滑的锯齿 + 一层空气嘶 */
    public playLaser(): void {
        if (!this.ready('Laser', 128) || !this.takeWeapon()) return;
        this.thump(1350, 0.22, 0.1, 0.055, 'sawtooth');
        this.grainHit(2600, 2, 0.08, 0.045);
    }

    /** 黄鼠狼受伤：闷在皮肉里的低通噪声 */
    public playWeaselHit(): void {
        if (!this.ready('WeaselHit', 190)) return;
        this.lastDanger = Date.now();
        this.grainHit(700, 0.8, 0.09, 0.11, 'lowpass');
        this.thump(240, 0.42, 0.1, 0.14);
    }

    /** 老鹰：粗糙的嘶叫，靠锯齿 + 高频噪声叠出狠劲 */
    public playEagleScreech(): void {
        if (!this.ready('EagleScreech', 780)) return;
        this.danger();
        this.thump(1080, 0.55, 0.3, 0.05, 'sawtooth');
        this.grainHit(2500, 4.5, 0.24, 0.055);
    }

    /** 暴击：短促金属撞击叠一记上扬音，和普通命中错开。 */
    public playCritical(): void {
        if (!this.ready('Critical', 90)) return;
        this.grainHit(3200, 7, 0.045, 0.12, 'highpass');
        this.thump(180, 0.35, 0.08, 0.08, 'triangle');
        this.playTone(784, 0.09, 'triangle', 0.12, 1175);
    }

    public playCombo(n: number) {
        if (this.crowded(110)) return;
        const pitch = n < 5 ? 523 : n < 10 ? 659 : n < 20 ? 784 : 1047;
        this.playTone(pitch, 0.14, 'triangle', 0.11, pitch * 1.25);
        this.grainHit(4200, 4, 0.07, 0.045);
    }
    public playDeposit(tier:number) {
        if (tier===4) {
            if (!this.ready('Jackpot',1100)) return;
            [659,988,1319,1661,1976].forEach((hz,i)=>setTimeout(()=>this.playTone(hz,.23,'sine',.085),i*56));
            return;
        }
        if (!this.ready('Deposit',145)) return;
        const note=tier===3?1568:tier===2?1319:1047;
        this.playTone(note,.085,'sine',.055,note*1.05);
        if (tier>1) this.playTone(note*1.5,.13,'sine',.035);
    }
    public playGearDrop(grade:number) {
        if (!this.ready('GearDrop',390)) return;
        const notes=grade===5?[523,784,988,1319,1568]:grade===4?[523,784,1047,1319]:[523,784,1047];
        notes.forEach((hz,i)=>setTimeout(()=>this.playTone(hz,.19,'triangle',.066),i*64));
    }
    public playStow() {
        if (this.ready('GearStow',240)) this.thump(330,.52,.10,.08,'triangle');
    }
    public playTreasure() {
        this.grainHit(3000, 2, 0.18, 0.07, 'highpass');
        [784, 988, 1175, 1568].forEach((hz, i) => setTimeout(() => this.playTone(hz, 0.32, 'sine', 0.1), i * 82));
    }
    public playTriumph() {
        [392, 523, 659].forEach((hz, i) => setTimeout(() => this.playTone(hz, 0.28, 'triangle', 0.12), i * 95));
    }

    /** 鸡舍受击：真实木头闷击采样「砰」，四记随机 + 音量微扰；采样未就绪时退回纯低频兜底 */
    public playCoopHit(): void {
        if (!this.ready('CoopHit', 150)) return;
        this.danger();
        const key = 'coop_hit_' + (1 + Math.floor(Math.random() * 4));
        const clip = this.samples.get(key);
        if (clip && this.sampleSource?.isValid) {
            this.sampleSource.playOneShot(clip, 0.85 + Math.random() * 0.2);
        } else {
            this.grainHit(260, 0.7, 0.34, 0.2, 'lowpass');
            this.thump(72, 0.42, 0.44, 0.34, 'sine');
        }
        this.duck(0.6, 180);
    }

    /** Distinct campaign cue for the guaranteed low-HP story beat. */
    public playNearDeath(): void {
        if (!this.ready('NearDeath', 900)) return;
        this.danger();
        this.grainHit(180, 1.1, 0.42, 0.26, 'lowpass');
        this.thump(64, 0.55, 0.34, 0.32, 'triangle');
        this.playTone(196, 0.28, 'sawtooth', 0.13, 92);
        setTimeout(() => this.playTone(110, 0.34, 'sawtooth', 0.1, 72), 120);
        this.duck(0.42, 520);
    }

    /** A single source switches from the instrumental title preview to the looping score. */
    public attach(parent: Node) {
        this.stopBgm();
        this.hidden = false;
        if (!AudioSource) return;
        this.source = parent.addComponent(AudioSource);
        this.source.playOnAwake = false;
        let node = parent.getChildByName('SfxSamples');
        if (!node) { node = new Node('SfxSamples'); parent.addChild(node); }
        this.sampleSource = node.getComponent(AudioSource) || node.addComponent(AudioSource);
        this.sampleSource.playOnAwake = false;
        this.sampleSource.volume = 1;
        for (let i = 1; i <= 4; i++) {
            const key = 'coop_hit_' + i;
            if (this.samples.has(key)) continue;
            resources.load('sfx/' + key, AudioClip, (err, clip) => {
                if (!err && clip) this.samples.set(key, clip);
            });
        }
    }
    /** key 决定用哪一档速度的旋律，默认按当前天气与季节挑。 */
    private music(song: boolean, finished?: (failed: boolean) => void, key?: string) {
        this.stopBgm();
        const source = this.source, ticket = this.request;
        if (!source?.isValid || !this.enabled || !this.bgmEnabled) { finished?.(true); return; }
        const path = song ? 'music/coop_song' : (key || this.tempoKey(this.env.weather, this.env.season));
        resources.load(path, AudioClip, (err, clip) => {
            if (ticket !== this.request || !source.isValid) return;
            // 变速档没导入时退回原速，宁可慢一点也别没音乐
            if ((err || !clip) && !song && path !== 'music/coop_theme') { this.music(false, finished, 'music/coop_theme'); return; }
            if (err || !clip) { finished?.(true); return; }
            source.clip = clip;
            this.bgmKey = path;
            this.bgmAt = Date.now();
            this.bgmBase = song ? 0.52 : 0.31;
            source.volume = this.hidden ? this.bgmBase : 0.001;
            source.loop = !song;
            if (finished) {
                this.ended = () => { this.stopBgm(); finished(false); };
                source.node.on(AudioSource.EventType.ENDED, this.ended);
            }
            if (!this.hidden) { source.play(); this.fadeBgm(this.bgmBase, 900); }
        });
    }
    private ended?: () => void;
    public playSong(finished: (failed: boolean) => void) { this.music(true, finished); }
    public startBgm() { this.music(false); }
    public setHidden(hidden: boolean) {
        if (this.hidden === hidden) return;
        this.hidden = hidden;
        if (hidden) { this.stopRain(); this.stopWind(); this.stopCicada(); }
        const s = this.source;
        if (s?.isValid && s.clip && this.enabled) { if (hidden) s.pause(); else s.play(); }
    }
    public stopBgm(): void {
        this.request++;
        const s = this.source;
        if (!s?.isValid) return;
        if (this.ended) s.node.off(AudioSource.EventType.ENDED, this.ended);
        this.ended = undefined;
        this.bgmKey = '';
        if (s.clip) { s.stop(); s.clip = null; }
    }

    public toggleMute(): boolean {
        this.enabled = !this.enabled;
        if (!this.enabled) {
            this.stopBgm();
            this.stopRain();
            this.stopWind();
            this.stopCicada();
        } else {
            this.startBgm();
        }
        return this.enabled;
    }
}

export const Sfx = new SoundManager();