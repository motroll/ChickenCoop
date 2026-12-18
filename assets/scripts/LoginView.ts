import { Sfx } from './Sfx';
import { Label, Node, Sprite, UITransform, sys } from 'cc';
import { destroySafe, uiButton, uiLabel, uiNode } from './UIKit';
import { board, paintSign } from './FarmBoard';
import { GuardArt } from './GuardArt';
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

    private art=new GuardArt();
    private flock: {sprite:Sprite; key:string; x:number; y:number; flip:number}[]=[];
    private elapsed=0;
    constructor(parent: Node, private readonly onLogin: (identity: LoginIdentity) => void) {
        this.root = uiNode('LoginView', parent, 1280, 720);
        const backdrop = this.art.sprite(this.root,'OrchardMorning',1280);
        backdrop.node.getComponent(UITransform)!.setContentSize(1280,720);
        this.art.show(backdrop,'weather/welcome');
        const bird=(key:string,x:number,y:number,size:number,flip=1)=>{
            const sprite=this.art.sprite(this.root,'Welcome_'+key,size);
            this.flock.push({sprite,key,x:x-640,y:360-y,flip});
        };
        bird('hen_common',337,526,214);
        bird('chick_common',212,521,100);
        bird('chick_common',511,566,112,-1);
        bird('chick_gold',585,532,90,-1);
        this.update(0);
        const card=board(this.root,this.art,'LoginCard','welcome',305,0,444,452);
        const title=uiLabel(card,'我的鸡窝',54,'#64341f',true);
        title.node.setPosition(0,160);
        const motto=uiLabel(card,'白天养鸡，夜里守家',18,'#89512d',true);
        motto.node.setPosition(0,106);
        const entry=(id:string,caption:string,tint:string,y:number,icon:string,click:()=>void)=>{
            const button=uiButton(card,id,336,64,caption,tint,click,paintSign);
            button.node.setPosition(0,y);button.label.fontSize=21;button.label.lineHeight=28;
            button.label.node.setPosition(11,0);
            const badge=this.art.sprite(button.node,'EntryIcon',42);
            badge.node.setPosition(-120,0);this.art.show(badge,'yard/'+icon);
            uiLabel(button.node,'›',29,'#ffdfa3',true).node.setPosition(133,2);
        };
        entry('WechatLogin','微信授权登录','#187757',18,'board_icon_barn',()=>void this.loginWithWechat());
        entry('GuestLogin','游客登录','#99502c',-61,'board_icon_nest',()=>this.loginAsGuest());
        this.statusLabel=motto;
        let playing=false;
        const caption='试听纯音乐 · 田埂晨风';
        const song=uiButton(card,'PlaySong',260,42,caption,'#325568',()=>{
            if (playing) { Sfx.stopBgm(); playing=false; song.updateText(caption);return; }
            playing=true;song.updateText('停止播放 · 田埂晨风');
            Sfx.playSong(failed=>{
                playing=false;song.updateText(failed?'音乐加载失败 · 重试':caption);
            });
        },paintSign);
        song.label.fontSize=16;song.node.setPosition(0,-141);
        uiLabel(card,'登录即表示同意用户协议与隐私说明',14,'#f0e0b9').node.setPosition(0,-178);
    }

    public update(dt:number) {
        this.elapsed+=dt;
        this.flock.forEach(({sprite,key,x,y,flip},i)=>{
            const t=this.elapsed+i*1.29;
            const peck=t%4.6>3.94 && t%4.6<4.34;
            this.art.show(sprite,'yard/'+key+(peck?'_low':''));
            sprite.node.setPosition(x+(i?6*Math.sin(t*1.7):0),y+(i?3*Math.abs(Math.sin(t*3)):0));
            sprite.node.setScale(flip,1+.013*Math.sin(t*3.5),1);
        });
    }
    public destroy(): void {
        Sfx.stopBgm();
        this.art.dispose();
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
