import { PrefabUI, uiChild, uiClick, uiPart } from './PrefabUI';
import { CoinView } from './CoinView';
import { captain, ORDERS } from './FarmLife';
/**
 * 鸡舍塔防游戏 - 顶部 HUD 状态栏
 */

import { Label, Node, Sprite, UIOpacity, Vec3 } from 'cc';
import { EVOLUTIONS, laneName } from './WildPacks';
import { waitingForFirstMove } from './Rookie';
import { doubleRaid, hasRaid, raidDamage } from './Siege';
import { TRIALS, TACTICS, canChoose, huntStatus, flagStrength, flagUp, hasVeil, VEIL_RANGE } from './NightWatch';
import { ELITES, SEASONS } from './Seasons';
import { Sfx } from './Sfx';
import { Sim } from './Sim';
import { UI, shortText } from './UIKit';
import { hexColor } from './Utils';
import { skinKey } from './HarvestPass';
import { GuardArt } from './GuardArt';

const {color:C}=UI;
export class Hud {
    /** 全屏面板（工坊/图鉴/冒险）盖上来时压暗顶栏：数字还看得见，但不再跟面板抢注意力。 */
    public dim(on: boolean) {
        this.opacity.opacity = on ? 70 : 255;
    }
    public root: Node;
    private opacity: UIOpacity;
    private hpBar: Sprite;
    private hpScale: Vec3;
    private goldScale: Vec3;
    private hpMax = -1;

    private goldLabel: Label;
    private hpLabel: Label;
    private goldContainerNode: Node;
    private hpContainerNode: Node;
    private coins: CoinView;
    private lastHp = -1;
    private hpPulseUntil = 0;
    private waveLabel: Label;
    private weatherLabel: Label;
    private nextWaveBtnNode: Node;
    private restartBtnNode: Node;
    private rallyBtn: Node;
    private rallyTitle: Label;
    private rallyActive: Node;
    private rallySpent: Node;
    private rallyHint: Label;
    private speedBtnLabel: Label;
    private house: Sprite;
    private resumeBtn: Node;

    constructor(
        parent: Node,
        private art: GuardArt,
        callbacks?: {
            onNextWave?: () => void;
            onRally?: () => void;
            onResume?: () => void;
            onRestart?: () => void;
            onSpeed?: () => void;
        }
    ) {
        this.root = PrefabUI.mount(parent, 'Hud');
        this.opacity = uiPart(this.root, '', UIOpacity);
        const top = uiChild(this.root, 'TopBar');
        const bg = uiChild(top, 'HudBg');
        this.house = uiPart(bg, 'CoopPortrait', Sprite);
        this.goldContainerNode = uiChild(bg, 'GoldBox');
        this.goldScale = this.goldContainerNode.scale.clone();
        this.goldLabel = uiPart(this.goldContainerNode, 'Value', Label);
        this.hpContainerNode = uiChild(bg, 'HpBox');
        this.hpScale = this.hpContainerNode.scale.clone();
        this.hpLabel = uiPart(this.hpContainerNode, 'Value', Label);
        this.hpBar = uiPart(this.hpContainerNode, 'Durability/Track/Fill', Sprite);
        this.waveLabel = uiPart(top, 'WaveSign/Wave', Label);
        this.weatherLabel = uiPart(top, 'WaveSign/Weather', Label);

        const actions = uiChild(top, 'BattleAction');
        this.nextWaveBtnNode = uiClick(actions, 'NextWaveBtn', () => callbacks?.onNextWave?.());
        this.rallyBtn = uiClick(actions, 'RallyBtn', () => callbacks?.onRally?.());
        this.rallyTitle = uiPart(this.rallyBtn, 'Label', Label);
        this.rallyHint = uiPart(this.rallyBtn, 'Hint', Label);
        this.rallyActive = uiChild(this.rallyBtn, 'Active');
        this.rallySpent = uiChild(this.rallyBtn, 'Spent');
        this.restartBtnNode = uiClick(actions, 'RestartBtn', () => callbacks?.onRestart?.());
        this.resumeBtn = uiClick(actions, 'ResumeGuard', () => callbacks?.onResume?.());
        this.resumeBtn.active = this.rallyBtn.active = this.restartBtnNode.active = this.nextWaveBtnNode.active = false;
        uiClick(top, 'SpeedBtn', () => callbacks?.onSpeed?.());
        this.speedBtnLabel = uiPart(top, 'SpeedBtn/Label', Label);
        const speaker = uiChild(top, 'SfxBtn/Speaker');
        const muted = uiChild(top, 'SfxBtn/Muted');
        const showSound = (enabled: boolean) => {
            speaker.active = enabled;
            muted.active = !enabled;
        };
        uiClick(top, 'SfxBtn', () => showSound(Sfx.toggleMute()));
        showSound(Sfx.enabled);
        this.coins = new CoinView(this.root);
    }

    public update(sim: Sim, placing = false, dt=1/60): void {
        this.art.show(this.house, skinKey(sim.pass.skin, sim.farm.tier));
        this.resumeBtn.active = sim.regrouping;
        const weather = sim.weather.key === 'rain' ? '雨 · 雷羊 +50%' : sim.weather.key === 'snow' ? '雪 · 减速 25%' : sim.weather.name;
        const farmBuild = sim.farmRouteSummary;
        this.weatherLabel.string = SEASONS[sim.season].name+' · '+(sim.waveState==='prepare' ? (sim.waveTimer>5?'白昼':'黄昏') : '守夜')+' · '+weather;
        if (farmBuild && sim.waveState === 'prepare') this.weatherLabel.string = farmBuild+' · '+weather;
        if (sim.waveState==='prepare' && sim.sunrise.life>0) this.weatherLabel.string=sim.sunrise.text;
        const combat = sim.waveState === 'spawning' || sim.waveState === 'fighting';
        this.rallyBtn.active = combat && sim.wave >= 3;
        const danger = combat && sim.threatened;
        const low = sim.coopHp <= sim.coopMaxHp * .3;
        this.hpLabel.color = hexColor(danger || low ? C.danger : C.text);
        if (this.lastHp !== Math.round(sim.coopHp) || this.hpMax !== sim.coopMaxHp) {
            this.hpMax = sim.coopMaxHp;
            this.hpBar.fillRange = Math.min(1, Math.max(0, sim.coopHp / Math.max(1, this.hpMax)));
            this.hpBar.color = hexColor(low ? C.danger : C.success);
        }
        const now = Date.now();
        this.coins.update(sim.coins,sim.gold,dt);
        if (this.lastHp >= 0 && Math.round(sim.coopHp) !== this.lastHp) this.hpPulseUntil = now + 220;
        this.lastHp = Math.round(sim.coopHp);

        const goldPulse = sim.coins.pulse/.25;
        const hpPulse = Math.max(0, (this.hpPulseUntil - now) / 220);
        const goldScale = 1 + Math.sin(goldPulse * Math.PI) * 0.12;
        const hpScale = 1 + Math.sin(hpPulse * Math.PI) * 0.04;
        this.goldContainerNode.setScale(this.goldScale.x * goldScale, this.goldScale.y * goldScale, this.goldScale.z);
        this.hpContainerNode.setScale(this.hpScale.x * hpScale, this.hpScale.y * hpScale, this.hpScale.z);

        const shown=sim.coins.shown;
        this.goldLabel.string = shown>=100000 ? Math.floor(shown/10000)+'万' : String(shown);
        this.hpLabel.string = `${Math.round(sim.coopHp)}/${sim.coopMaxHp}`;

        if (sim.regrouping) {
            this.waveLabel.string = `第 ${sim.wave} 波 · 整备中`;
            this.waveLabel.color = hexColor(C.gold);
            this.weatherLabel.string = '补好防线后点「继续守卫」';
            this.rallyBtn.active = this.restartBtnNode.active = this.nextWaveBtnNode.active = false;
        } else if (sim.waveState === 'prepare') {
            const left = Math.max(0, Math.ceil(sim.waveTimer));
            const theme=sim.watch.evolution?EVOLUTIONS[sim.watch.evolution].name:sim.journey.scout?ELITES[sim.journey.scout].name+'精英':sim.waveTheme;
            const topic=sim.watch.hunt.active ? `悬赏 ${(sim.wave-1)%5+1}/5` : sim.watch.plan ? TACTICS[sim.watch.plan][0] : sim.contract && sim.wave%5===1 ? sim.contract.name : theme;
            this.waveLabel.string = waitingForFirstMove(sim) ? '第 1 波 · 等你开场' : `${sim.wave}波 ${left}s ${topic}`;
            this.waveLabel.color = hexColor(C.gold);
            if (hasRaid(sim.wave)) {
                const info = sim.sunrise.life > 0 ? sim.sunrise.text.split(' · ').pop() : weather;
                this.weatherLabel.string = doubleRaid(sim.wave) ? `拆台×2 −${raidDamage(sim.wave)} 震晕` : `拆台 −${raidDamage(sim.wave)} · ${info}`;
            }
            this.nextWaveBtnNode.active = sim.waveTimer > 1.2;
            this.restartBtnNode.active = false;
        } else if (combat) {
            const warning = sim.rushCountdown;
            const surge=sim.packWarning;
            const variant=sim.watch.evolution && EVOLUTIONS[sim.watch.evolution];
            const side=surge?.signal==='pincer' ? '双路夹击' : surge ? laneName(surge.lane)+'路突袭' : '';
            const left = sim.spawnQueue.length + sim.enemies.filter(e => !e.dead).length;
            const status = danger ? '鸡舍告急' : surge ? `${side} ${Math.ceil(sim.spawnTimer)}s` : warning ? sim.waveTheme + '来袭 ' + warning + 's'
                : sim.enemies.some(e => !e.dead && e.enraged) ? '首领狂暴'
                : sim.enemies.length === 0 && sim.spawnTimer > 1 ? '下一批 ' + Math.ceil(sim.spawnTimer) + 's'
                : variant && sim.enemies.some(e=>e.kind===variant.kind && e.affix===variant.affix && !e.dead) ? variant.name+'来袭'
                : sim.journey.scout && sim.enemies.some(e=>e.affix===sim.journey.scout && !e.dead) ? ELITES[sim.journey.scout].name+'精英'
                : '剩余 ' + left + ' 只';
            this.waveLabel.string = '第 ' + sim.wave + ' 波 · ' + status;
            this.waveLabel.color = hexColor(danger ? C.danger : warning || surge ? C.gold : C.text);
            if (sim.watch.trial) this.weatherLabel.string=TRIALS[sim.watch.trial]+' · '+weather;
            if (sim.watch.hunt.active) this.weatherLabel.string=`悬赏 ${(sim.wave-1)%5+1}/5 · ${huntStatus(sim)}`;
            if (flagStrength(sim) && sim.enemies.some(e=>flagUp(sim,e))) {
                this.weatherLabel.string=hasVeil(sim)?`旗阵限距 ${VEIL_RANGE} · ${sim.book.lamp<0?'提灯破阵':'控旗破阵'}`:`军旗减伤 ${flagStrength(sim)}% · ${sim.book.lamp<0?'提灯压制':'破甲或眩晕'}`;
            } else if (farmBuild && !sim.watch.trial && !sim.watch.hunt.active && !sim.packWarning && !sim.rushCountdown) {
                this.weatherLabel.string=farmBuild+' · '+weather;
            }
            const buff = sim.rallySeconds;
            this.rallyActive.active = buff > 0;
            this.rallySpent.active = buff <= 0 && !sim.canRally;
            this.rallyTitle.string = buff > 0 ? '鼓舞 ' + Math.ceil(buff) + 's' : buff === 0 ? '鼓舞已用' : '鼓舞';
            const leader=captain(sim);
            this.rallyHint.string = buff > 0 ? '全员伤害 +50%' : buff === 0 ? '下波恢复'
                : leader && !sim.book.ordered ? leader.dazed ? '队长眩晕中' : '+50% · '+ORDERS[leader.type][1] : '伤害 +50% · 5秒';
            this.nextWaveBtnNode.active = false;
            this.restartBtnNode.active = false;
        } else if (sim.waveState === 'over') {
            this.waveLabel.string = sim.canRunErrand ? '失守 · 还可自救' : '鸡舍失守！';
            this.waveLabel.color = hexColor(C.danger);
            this.weatherLabel.string = sim.canRunErrand ? '点下方「集市配货」' : '可重建鸡舍再战';
            this.nextWaveBtnNode.active = false;
            this.restartBtnNode.active = true;
        }

        // Keep the urgent information readable instead of shrinking both lines.
        this.waveLabel.string = shortText(this.waveLabel.string.replace(/^第 (\d+) 波 · /,'$1波 ').replace('来袭 ', ' '), 9.5);
        this.weatherLabel.string = shortText(this.weatherLabel.string.replace(/ · /g,' '), 11);
        this.rallyHint.string = shortText(this.rallyHint.string.replace('伤害 +50% · 5秒','+50% / 5秒'), 6.6);
        this.speedBtnLabel.string = sim.field.rescue ? '救援' : sim.field.front || sim.field.haze || sim.packWarning || sim.enemies.some(e=>!e.dead && e.windup) ? '预警'
            : placing && sim.arranging ? '布阵' : sim.waveTimer>12 && canChoose(sim) ? '试炼' : `${sim.timeScale}×`;
    }
}
