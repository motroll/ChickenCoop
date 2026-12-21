import type { Mutation } from './Adventure';
import type { Talent } from './Workshop';
import type { Breed } from './Growth';
/**
 * 鸡舍塔防游戏 - 数据类型定义
 */

export type ChickenType = 'adult' | 'chick';
export type TowerType = 'popcorn' | 'slingshot' | 'trap' | 'tesla' | 'laser' | 'frost' | 'bull' | 'fox';
export type EnemyKind = 'weasel' | 'eagle' | 'weasel_boss' | 'eagle_boss' | 'wolf' | 'tiger' | 'lion';
export type BulletType = 'popcorn' | 'stone' | 'lightning' | 'laser';

export interface Chicken {
    callSign?: number;
    motherId?:number;
    shelter?:number; // seconds to stay under cover after the last alarm
    love?: number;
    history?: { since:number; waves:number; bosses:number; best:number; eggs:number; chicks:number; saves:number; counters?:number; parent?:number };
    edition?: number;
    trait?: number;
    line?: number;
    talent?: Talent;
    locked?: boolean;
    breeder?: boolean;
    mutation?: Mutation;
    powerTimer?: number;
    paidOnce?: boolean;
    breed: Breed;
    id: number;
    type: ChickenType;
    age: number;             // 成长时间（秒）
    raising: boolean;        // 小鸡是否已选择进入饲养阶段
    eggTimer: number;        // 下蛋倒计时累积（秒）
    x: number;
    y: number;
    targetX: number;
    targetY: number;
    animTimer: number;
    peckTimer: number;
    facingLeft: boolean;
}

export interface Egg {
    pedigree?: Mutation;
    edition?: number;
    cross?: number;
    rare?: boolean;
    parentTalent?: Talent;
    mother?: number;
    motherName?: number;
    breed: Breed;
    id: number;
    incubating: boolean;     // 是否正在孵化
    incTimer: number;        // 孵化已进行时间（秒）
    incTotalTime: number;    // 孵化所需总时间（受孵化器加速影响）
    incubatorId: number;     // 所在孵化器
}

export interface IncubatorDef {
    level: number;
    name: string;
    desc: string;
    capacity: number;        // 容量
    eggInterval: number;     // 该级别大鸡产蛋周期（秒）
    hatchDuration: number;   // 该级别孵化小鸡所需时间（秒）
    upgradeCost: number;     // 升级消耗金币
}

export type EnemyRole = 'siege' | 'leader' | 'treasure' | 'digger' | 'roar' | 'pack' | 'bank';
export interface Enemy {
    resolve?:{id:number;left:number};
    affix?: import('./Seasons').Affix;
    spent?: boolean;
    role?: EnemyRole;
    escort?: boolean;
    clutch?: boolean; // Story wave 13 lion that visibly collides with the coop.
    dig?: number;
    dug?: boolean;
    prepared?: boolean;
    secondCast?: boolean; // Latched on windup, including interrupted casts.
    rime?: {id:number;left:number}; // Frost primer and snare retain the originating guard ID.
    snaredBy?: {id:number;left:number};
    interceptedBy?: number[];
    shadows?: number; // Two fake birds during the eagle king’s first cast, one bit each.
    maneuver?: true; // One scheduled tactical attacker, consumed on commitment.
    assault?: { x:number; y:number; allies:number[] };
    markedGuards?: number[];
    claw?: {id:number; left:number};
    swiped?: boolean;
    windup?: number;
    frozen?: number;
    thaw?: number;
    burn?: { damage: number; ticks: number; timer: number; roar: boolean };
    enraged?: boolean;
    fractured?: number;
    sprint?: number;
    lunged?: boolean;
    id: number;
    kind: EnemyKind;
    isAir: boolean;          // 是否为老鹰（空中飞行，无视地面路线和地面陷阱）
    hp: number;
    maxHp: number;
    speed: number;
    x: number;
    y: number;
    pathIndex: number;       // 地面怪物路标索引
    pathSide: 'left' | 'right';
    fork?:boolean;
    targetX: number;
    targetY: number;
    damage: number;
    atkCooldown: number;
    atkTimer: number;
    stunTimer: number;       // 眩晕/捕兽夹定身时间
    slowTimer: number;
    slowFactor: number;
    goldReward: number;
    angle: number;
    wingTimer: number;       // 老鹰振翅相位
    hitFlashTimer: number;
    knockbackVx: number;
    knockbackVy: number;
    knockAt?: number;        // 上次被击退的场景时间；高频塔按 0.25 秒窗口限流，避免被永久顶在射程边缘
    shock?: number;          // 雷云羊留下的感电时间，期间受到伤害提高
    dead: boolean;
}

export interface TowerDef {
    unlock?: number;
    type: TowerType;
    name: string;
    desc: string;
    cost: number;
    range: number;
    damage: number;
    fireRate: number;        // 攻击冷却间隔（秒）
    canTargetAir: boolean;   // 能否攻击老鹰
    canTargetGround: boolean;// 能否攻击黄鼠狼
    color: string;
}

export interface Tower {
    charge?:number;
    manual?:boolean;
    volley?:import('./Awakening').Volley;
    alternate?: boolean;
    wear?: number;
    dazed?: number;
    surgeWait?: number;
    shove?: {angle:number; left:number};
    gear?: number[];
    fed?: number;            // 本局喂蛋数量，每枚 +8% 伤害
    id: number;
    type: TowerType;
    level: number;
    x: number;
    y: number;
    range: number;
    damage: number;
    fireRate: number;
    cooldownTimer: number;
    recoilTimer: number;
    angle: number;
    targetEnemyId: number | null;
    canTargetAir: boolean;
    canTargetGround: boolean;
    cost: number;
    totalInvested: number;   // 累计投入金币（升级+初装），拆除时返还70%
}

export interface Bullet {
    setBonus?: import('./Workshop').Bonus;
    roar?: boolean;
    critical?: boolean;
    owl?: number;
    shadow?: 1|2;
    ambush?: boolean;
    frost?: boolean;
    id: number;
    type: BulletType;
    x: number;
    y: number;
    startX: number;
    startY: number;
    targetX: number;
    targetY: number;
    targetEnemyId: number;
    speed: number;
    damage: number;
    progress: number;
    life: number;
    maxLife: number;
}

export interface FloatingText {
    id: number;
    text: string;
    x: number;
    y: number;
    color: string;
    size: number;
    life: number;
    maxLife: number;
    critical?: boolean;
}

export interface Particle {
    x: number;
    y: number;
    vx: number;
    vy: number;
    r: number;
    color: string;
    life: number;
    maxLife: number;
}
