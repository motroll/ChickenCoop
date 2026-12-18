import { CoinView } from './CoinView';
import { captain, ORDERS } from './FarmLife';
/**
 * 鸡舍塔防游戏 - 顶部 HUD 状态栏
 */

import { Graphics, Label, Node, Sprite, UIOpacity } from 'cc';
import { EVOLUTIONS, laneName } from './WildPacks';
import { waitingForFirstMove } from './Rookie';
import { doubleRaid, hasRaid, raidDamage } from './Siege';
import { TRIALS, TACTICS, canChoose, huntStatus, flagStrength, flagUp, hasVeil, VEIL_RANGE } from './NightWatch';
import { ELITES, SEASONS } from './Seasons';
import { Sfx } from './Sfx';
import { Sim } from './Sim';
import { UIButton, uiButton, uiLabel, uiNode } from './UIKit';
import { hexColor } from './Utils';
import { board, paintSign } from './FarmBoard';
import { skinKey } from './HarvestPass';
import { GuardArt } from './GuardArt';

export class Hud {
    /** 全屏面板（工坊/图鉴/冒险）盖上来时压暗顶栏：数字还看得见，但不再跟面板抢注意力。 */
    public dim(on: boolean) {
        const op = this.root.getComponent(UIOpacity) || this.root.addComponent(UIOpacity);
        op.opacity = on ? 70 : 255;
    }
    public root: Node;
    private hpBar: Graphics;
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
    private rallyBtn: UIButton;
    private rallyColor = '';
    private rallyHint: Label;
    private speedBtnLabel: Label;
    private house: Sprite;
    private resumeBtn: Node;

    private onNextWaveClick?: () => void;
    private onRestartClick?: () => void;
    private onSpeedClick?: () => void;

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
        this.root = uiNode('Hud', parent, 1280, 80);
        this.root.setPosition(0, 312);
        board(this.root, art, 'HudBg', 'battle_stores', -436, 0, 398, 80);
        board(this.root, art, 'WaveSign', 'battle_wave', -106, 3, 256, 90);
        this.house = art.sprite(this.root, 'CoopPortrait', 60);
        this.house.node.setPosition(-437, 1);
        this.onNextWaveClick = callbacks?.onNextWave;
        this.onRestartClick = callbacks?.onRestart;
        this.onSpeedClick = callbacks?.onSpeed;

        this.goldContainerNode = uiNode('GoldBox', this.root, 80, 48);
        this.goldContainerNode.setPosition(-527, 0);
        uiLabel(this.goldContainerNode, '金币', 12, '#ffe4aa', true).node.setPosition(0, 12);
        this.goldLabel = uiLabel(this.goldContainerNode, '', 21, '#ffda66', true);
        this.goldLabel.node.setPosition(0, -7);
        this.hpContainerNode = uiNode('HpBox', this.root, 144, 48);
        this.hpContainerNode.setPosition(-326, 9);
        this.hpLabel = uiLabel(this.hpContainerNode, '', 16, '#fff1bf', true);
        this.hpBar = uiNode('Durability', this.root, 144, 15).addComponent(Graphics);
        this.hpBar.node.setPosition(-326, -10);

        const wave = uiNode('WaveBox', this.root, 222, 52);
        wave.setPosition(-106, -1);
        this.waveLabel = uiLabel(wave, '', 18, '#ffebad', true);
        this.waveLabel.node.setPosition(0, 10);
        this.weatherLabel = uiLabel(wave, '', 14, '#fff3d6');
        this.weatherLabel.node.setPosition(0, -12);

        const advance = uiButton(this.root, 'NextWaveBtn', 150, 62, '迎敌', '#ac4021',
            () => this.onNextWaveClick?.(), paintSign);
        this.nextWaveBtnNode = advance.node;
        advance.label.fontSize = 20; advance.label.lineHeight = 24;
        advance.label.node.setPosition(0, 9);
        uiLabel(advance.node, '提前开战 +10G', 13, '#ffebaa', true).node.setPosition(0, -11);
        this.rallyBtn = uiButton(this.root, 'RallyBtn', 150, 62, '鼓舞', '#a74c16', callbacks?.onRally, paintSign);
        this.rallyBtn.label.fontSize = 17; this.rallyBtn.label.lineHeight = 22;
        this.rallyBtn.label.node.setPosition(0, 10);
        this.rallyHint = uiLabel(this.rallyBtn.node, '伤害 +50% · 5秒', 13, '#fff1bd');
        this.rallyHint.node.setPosition(0, -11);
        this.restartBtnNode = uiButton(this.root, 'RestartBtn', 150, 58, '重建鸡舍', '#23735a',
            () => this.onRestartClick?.(), paintSign).node;
        this.resumeBtn = uiButton(this.root, 'ResumeGuard', 150, 58, '继续守卫', '#23735a', callbacks?.onResume, paintSign).node;
        for (const node of [this.nextWaveBtnNode, this.rallyBtn.node, this.restartBtnNode, this.resumeBtn]) node.setPosition(103, 0);
        this.resumeBtn.active = this.rallyBtn.node.active = this.restartBtnNode.active = false;

        const speed = uiButton(this.root, 'SpeedBtn', 113, 54, '1x 倍速', '#255b66', () => this.onSpeedClick?.(), paintSign);
        speed.node.setPosition(243, 0);
        this.speedBtnLabel = speed.label;
        speed.label.fontSize = 16; speed.label.lineHeight = 21;
        speed.label.node.setPosition(12, 0);
        const arrow = art.sprite(speed.node, 'Fast', 24);
        arrow.node.setPosition(-34, 0); art.show(arrow, 'yard/board_icon_speed');
        const sound = uiButton(this.root, 'SfxBtn', 60, 60, '', '#365943', () => showSound(Sfx.toggleMute()), paintSign);
        sound.node.setPosition(340, 0);
        const icon = art.sprite(sound.node, 'Speaker', 34);
        const showSound = (enabled: boolean) => {
            sound.updateBg(enabled ? '#365943' : '#674438');
            art.show(icon, enabled ? 'yard/board_icon_sound' : 'yard/board_icon_mute');
        };
        showSound(Sfx.enabled);
        this.coins=new CoinView(this.root,art);
    }

    public update(sim: Sim, placing = false, dt=1/60): void {
        this.art.show(this.house, skinKey(sim.pass.skin, sim.farm.tier));
        this.resumeBtn.active = sim.regrouping;
        const weather = sim.weather.key === 'rain' ? '雨 · 雷羊 +50%' : sim.weather.key === 'snow' ? '雪 · 减速 25%' : sim.weather.name;
        this.weatherLabel.string = SEASONS[sim.season].name+' · '+(sim.waveState==='prepare' ? (sim.waveTimer>5?'白昼':'黄昏') : '守夜')+' · '+weather;
        if (sim.waveState==='prepare' && sim.sunrise.life>0) this.weatherLabel.string=sim.sunrise.text;
        const combat = sim.waveState === 'spawning' || sim.waveState === 'fighting';
        this.rallyBtn.node.active = combat;
        const danger = combat && sim.threatened;
        const low = sim.coopHp <= sim.coopMaxHp * .3;
        this.hpLabel.color = hexColor(danger || low ? '#ff9b79' : '#fff1bf');
        if (this.lastHp !== Math.round(sim.coopHp) || this.hpMax !== sim.coopMaxHp) {
            this.hpMax = sim.coopMaxHp;
            const bar = this.hpBar;
            const amount = Math.max(0, Math.min(140, Math.round(140 * sim.coopHp / this.hpMax)));
            bar.clear(); bar.fillColor = hexColor('#d7a85d'); bar.roundRect(-72, -7, 144, 14, 6); bar.fill();
            bar.fillColor = hexColor('#241a14'); bar.roundRect(-71, -6, 142, 12, 5); bar.fill();
            if (amount) {
                bar.fillColor = hexColor(low ? '#df4026' : '#6ba633');
                bar.roundRect(-70, -5, amount, 10, Math.min(4, amount/2)); bar.fill();
                bar.fillColor = hexColor(low ? '#ffad69' : '#c9f77a');
                bar.roundRect(-70, 1, amount, 3, Math.min(1, amount/2)); bar.fill();
            }
            bar.fillColor = hexColor('#343321');
            for (let i = -42; i <= 42; i += 28) { bar.rect(i, -5, 1, 10); bar.fill(); }
        }
        const now = Date.now();
        this.coins.update(sim.coins,sim.gold,dt);
        if (this.lastHp >= 0 && Math.round(sim.coopHp) !== this.lastHp) this.hpPulseUntil = now + 220;
        this.lastHp = Math.round(sim.coopHp);

        const goldPulse = sim.coins.pulse/.25;
        const hpPulse = Math.max(0, (this.hpPulseUntil - now) / 220);
        const goldScale = 1 + Math.sin(goldPulse * Math.PI) * 0.12;
        const hpScale = 1 + Math.sin(hpPulse * Math.PI) * 0.04;
        this.goldContainerNode.setScale(goldScale, goldScale, 1);
        this.hpContainerNode.setScale(hpScale, hpScale, 1);

        this.goldLabel.fontSize = sim.gold >= 1000000 ? 13 : sim.gold >= 100000 ? 17 : 21;
        this.hpLabel.fontSize = this.hpMax >= 10000 ? 12 : this.hpMax >= 1000 ? 14 : 16;
        this.goldLabel.string = String(sim.coins.shown);
        this.hpLabel.string = `鸡舍  ${Math.round(sim.coopHp)}/${sim.coopMaxHp}`;

        if (sim.regrouping) {
            this.waveLabel.string = `第 ${sim.wave} 波 · 整备中`;
            this.waveLabel.color = hexColor('#ffe4a0');
            this.weatherLabel.string = '补好防线后点「继续守卫」';
            this.rallyBtn.node.active = this.restartBtnNode.active = this.nextWaveBtnNode.active = false;
        } else if (sim.waveState === 'prepare') {
            const left = Math.max(0, Math.ceil(sim.waveTimer));
            const theme=sim.watch.evolution?EVOLUTIONS[sim.watch.evolution].name:sim.journey.scout?ELITES[sim.journey.scout].name+'精英':sim.waveTheme;
            const topic=sim.watch.hunt.active ? `悬赏 ${(sim.wave-1)%5+1}/5` : sim.watch.plan ? TACTICS[sim.watch.plan][0] : sim.contract && sim.wave%5===1 ? sim.contract.name : theme;
            this.waveLabel.string = waitingForFirstMove(sim) ? '第 1 波 · 等你开场' : `第 ${sim.wave} 波 · ${topic}  ${left}s`;
            this.waveLabel.color = hexColor('#ffe4a0');
            if (hasRaid(sim.wave)) {
                const info = sim.sunrise.life > 0 ? sim.sunrise.text.split(' · ').pop() : weather;
                this.weatherLabel.string = doubleRaid(sim.wave) ? `拆台两次 · 每次 −${raidDamage(sim.wave)} 并震晕` : `${info} · 拆台 −${raidDamage(sim.wave)} 耐久`;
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
            this.waveLabel.color = hexColor(danger ? '#ff7967' : warning || surge ? '#ffcf68' : '#f5e9c8');
            if (sim.watch.trial) this.weatherLabel.string=TRIALS[sim.watch.trial]+' · '+weather;
            if (sim.watch.hunt.active) this.weatherLabel.string=`悬赏 ${(sim.wave-1)%5+1}/5 · ${huntStatus(sim)}`;
            if (flagStrength(sim) && sim.enemies.some(e=>flagUp(sim,e))) {
                this.weatherLabel.string=hasVeil(sim)?`旗阵限距 ${VEIL_RANGE} · ${sim.book.lamp<0?'提灯破阵':'控旗破阵'}`:`军旗减伤 ${flagStrength(sim)}% · ${sim.book.lamp<0?'提灯压制':'破甲或眩晕'}`;
            }
            const buff = sim.rallySeconds;
            const color = buff > 0 ? '#198060' : !sim.canRally ? '#475569' : danger ? '#bf3827' : '#a74c16';
            if (color !== this.rallyColor) {
                this.rallyBtn.updateBg(color);
                this.rallyColor = color;
            }
            this.rallyBtn.updateText(buff > 0 ? '鼓舞中 · ' + Math.ceil(buff) + 's' : buff === 0 ? '鼓舞已用' : '鼓舞 · 1 次');
            const leader=captain(sim);
            this.rallyHint.string = buff > 0 ? '全员伤害 +50%' : buff === 0 ? '下波恢复'
                : leader && !sim.book.ordered ? leader.dazed ? '队长眩晕中' : '+50% · '+ORDERS[leader.type][1] : '伤害 +50% · 5秒';
            this.nextWaveBtnNode.active = false;
            this.restartBtnNode.active = false;
        } else if (sim.waveState === 'over') {
            this.waveLabel.string = sim.canRunErrand ? '失守 · 还可自救' : '鸡舍失守！';
            this.waveLabel.color = hexColor('#ffab83');
            this.weatherLabel.string = sim.canRunErrand ? '点下方「集市配货」' : '可重建鸡舍再战';
            this.nextWaveBtnNode.active = false;
            this.restartBtnNode.active = true;
        }

        // Scale the two lines independently for long raid, contract and sunrise messages.
        this.waveLabel.fontSize = this.waveLabel.string.length > 16 ? 14 : this.waveLabel.string.length > 13 ? 16 : 18;
        this.weatherLabel.fontSize = this.weatherLabel.string.length > 17 ? 12 : 14;
        this.speedBtnLabel.string = sim.field.rescue ? '1x 救援' : sim.field.front || sim.field.haze || sim.packWarning || sim.enemies.some(e=>!e.dead && e.windup) ? '1x 预警'
            : placing && sim.arranging ? '1x 布阵' : sim.waveTimer>12 && canChoose(sim) ? '1x 试炼' : `${sim.timeScale}x 倍速`;
    }
}
