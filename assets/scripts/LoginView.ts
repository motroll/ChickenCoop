import { Label, Node, sys, Vec3 } from 'cc';
import { PrefabUI, uiChild, uiClick, uiPart } from './PrefabUI';
import { Sfx } from './Sfx';
import { destroySafe } from './UIKit';
import { hexColor } from './Utils';

export type LoginMode = 'guest' | 'wechat';

export interface LoginIdentity {
    mode: LoginMode;
    userId: string;
    nickname: string;
    avatarUrl?: string;
    wechatCode?: string;
}

const LOGIN_STORAGE_KEY = 'my_chicken_coop_identity';

export class LoginView {
    public readonly root: Node;
    private statusLabel: Label;
    private loginPending = false;

    private flock: { bird: Node; idle: Node; peck: Node; origin: Vec3; scale: Vec3 }[];
    private elapsed = 0;

    constructor(parent: Node, private readonly onLogin: (identity: LoginIdentity) => void) {
        this.root = PrefabUI.mount(parent, 'Login');
        this.root.name = 'LoginView';
        this.flock = uiChild(this.root, 'Flock').children.filter(node => /^Bird[0-9]+$/.test(node.name)).map(bird => ({
            bird, idle: uiChild(bird, 'Idle'), peck: uiChild(bird, 'Peck'),
            origin: bird.position.clone(), scale: bird.scale.clone(),
        }));
        this.update(0);
        const card = uiChild(this.root, 'LoginCard');
        this.statusLabel = uiPart(card, 'Status', Label);
        uiClick(card, 'WechatLogin', () => void this.loginWithWechat());
        uiClick(card, 'GuestLogin', () => this.loginAsGuest());
        const song = uiPart(card, 'PlaySong/Label', Label);
        const caption = song.string;
        let playing = false;
        uiClick(card, 'PlaySong', () => {
            if (playing) { Sfx.stopBgm(); playing = false; song.string = caption; return; }
            playing = true;
            song.string = '停止播放 · 田埂晨风';
            Sfx.playSong(failed => {
                playing = false;
                if (song.isValid) song.string = failed ? '音乐加载失败 · 重试' : caption;
            });
        });
    }

    public update(dt: number) {
        this.elapsed += dt;
        this.flock.forEach(({ bird, idle, peck, origin, scale }, i) => {
            const t = this.elapsed + i * 1.29;
            peck.active = t % 4.6 > 3.94 && t % 4.6 < 4.34;
            idle.active = !peck.active;
            bird.setPosition(origin.x + (i ? 6 * Math.sin(t * 1.7) : 0),
                origin.y + (i ? 3 * Math.abs(Math.sin(t * 3)) : 0), origin.z);
            bird.setScale(scale.x, scale.y * (1 + .013 * Math.sin(t * 3.5)), scale.z);
        });
    }

    public destroy(): void {
        Sfx.stopBgm();
        destroySafe(this.root);
    }

    private loginAsGuest(): void {
        if (this.loginPending) return;
        this.loginPending = true;
        const existing = this.readStoredIdentity();
        const identity: LoginIdentity = existing?.mode === 'guest' ? existing : {
            mode: 'guest',
            userId: `guest_${Date.now()}_${Math.floor(Math.random() * 10000)}`,
            nickname: `游客${Math.floor(1000 + Math.random() * 9000)}`,
        };
        this.finishLogin(identity);
    }

    private async loginWithWechat(): Promise<void> {
        if (this.loginPending) return;
        const wxApi = (globalThis as any).wx;
        if (!wxApi?.login || !wxApi?.getUserProfile) {
            this.statusLabel.string = '微信授权需在微信小游戏环境中运行';
            this.statusLabel.color = hexColor('#8b341d');
            return;
        }

        this.loginPending = true;
        this.statusLabel.string = '正在请求微信授权…';
        try {
            const profile = await new Promise<any>((resolve, reject) => {
                wxApi.getUserProfile({
                    desc: '用于显示农场主昵称与头像',
                    success: resolve,
                    fail: reject,
                });
            });
            const loginResult = await new Promise<any>((resolve, reject) => {
                wxApi.login({ success: resolve, fail: reject });
            });
            if (!loginResult?.code) throw new Error('微信登录未返回 code');

            const userInfo = profile?.userInfo ?? {};
            const identity: LoginIdentity = {
                mode: 'wechat',
                userId: `wx_pending_${loginResult.code.slice(0, 8)}`,
                nickname: userInfo.nickName || '微信农场主',
                avatarUrl: userInfo.avatarUrl,
                wechatCode: loginResult.code,
            };
            // 正式环境需把 code 发送到服务端换取 openid/session，并用服务端用户 ID 覆盖临时 ID。
            this.finishLogin(identity);
        } catch {
            this.loginPending = false;
            this.statusLabel.string = '微信授权未完成，请重试或使用游客登录';
            this.statusLabel.color = hexColor('#8b341d');
        }
    }

    private finishLogin(identity: LoginIdentity): void {
        const persistedIdentity = { ...identity };
        delete persistedIdentity.wechatCode;
        sys.localStorage.setItem(LOGIN_STORAGE_KEY, JSON.stringify(persistedIdentity));
        this.statusLabel.string = `欢迎，${identity.nickname}`;
        this.onLogin(identity);
    }

    private readStoredIdentity(): LoginIdentity | null {
        const raw = sys.localStorage.getItem(LOGIN_STORAGE_KEY);
        if (!raw) return null;
        try {
            return JSON.parse(raw) as LoginIdentity;
        } catch {
            return null;
        }
    }
}
