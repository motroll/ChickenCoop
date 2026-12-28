/**
 * 鸡舍塔防游戏 - 数值配置与常量表
 */

import { IncubatorDef, TowerDef, TowerType } from './Types';

// Presentation seconds. Battle speed never shortens these beats.
export const ACTION_TIME = { guard:.24, hit:.22, firstTap:.285, lastTap:.615, reveal:.71, complete:1.85 } as const;

export const CONFIG = {
    // 基础经济数值（遵循用户明确需求）
    GROW_BASE_TIME: 120,         // 小鸡长成大鸡需要 120 秒
    FEED_PRICE: 15,
    REPAIR_PRICE: 20,
    REPAIR_HP: 150,
    FORTIFY_PRICE: 45,
    FORTIFY_HP: 200,
    FORTIFY_LIMIT: 5,
    GUARD_LIMIT: 24,
    EGG_PRICE: 3,                // 一个蛋换 3 个金币
    EGG_FEED_STEP: .08,          // 喂一枚普通蛋给护卫，本局伤害 +8%
    EGG_FEED_MAX: 5,             // 每位护卫最多喂 5 枚（+40%），蛋液强化不返还
    CHICK_PRICE: 12,             // 小鸡卖价比蛋高
    ADULT_PRICE: 45,             // 大鸡价格更高

    // 初始状态（送启动资金与初始鲜蛋，避免开局无法保卫）
    INIT_GOLD: 80,               // 开局金币
    INIT_EGGS: 6,                // 初始赠送6枚鲜鸡蛋 (可直接卖18G或立即入孵)
    INIT_ADULT_CHICKENS: 2,
    INIT_CHICKS: 2,              // 初始赠送2只黄色小鸡 (可直接卖12G/只换24G，或等长大产蛋)      // 初始大鸡数量
    INIT_COOP_HP: 600,           // 鸡舍初始血量
    COOP_POS: { x: -100, y: 30 },   // 鸡舍中心向左避开右侧商城

    // 鸡舍活动区域与自由放置限制边界
    YARD_BOUNDS: { minX: -240, maxX: 40, minY: -80, maxY: 10 },
    GROUND_BOUNDS: { minX: -580, maxX: 350, minY: -175, maxY: 220 }, // 避开右侧商城
    COOP_FORBIDDEN: { minX: -175, maxX: -25, minY: -25, maxY: 85 },

    // 初始赠送防守装备 (开局自带，防止开局赤手空拳被冲破)
    STARTER_TOWERS: [
        { type: 'popcorn' as TowerType, x: -260, y: 35 },
        { type: 'trap' as TowerType, x: 70, y: 15 },
        { type: 'slingshot' as TowerType, x: -100, y: 110 },
    ],

    // 鸡窝是永久建筑；price 是从上一级扩建到本级的金币花费。
    NESTS: [
        { capacity: 8, price: 0 }, { capacity: 12, price: 90 },
        { capacity: 18, price: 180 }, { capacity: 26, price: 360 },
        { capacity: 36, price: 620 }, { capacity: 48, price: 960 },
        { capacity: 60, price: 1450 },
    ],
    ERRAND_GOLD: 80,

    // 孵化器升级规格
    INCUBATORS: [
        {
            level: 1,
            name: '初级木草窝',
            desc: '天然麦草编织，120秒产蛋，120秒孵化',
            capacity: 6,
            eggInterval: 120,
            hatchDuration: 120,
            upgradeCost: 0,
        },
        {
            level: 2,
            name: '恒温暖风箱',
            desc: '恒温加热，产蛋加速至90秒，孵化90秒',
            capacity: 12,
            eggInterval: 90,
            hatchDuration: 90,
            upgradeCost: 50,
        },
        {
            level: 3,
            name: '智能自动化舱',
            desc: '全自动温控翻蛋，产蛋加速至60秒，孵化60秒',
            capacity: 24,
            eggInterval: 60,
            hatchDuration: 60,
            upgradeCost: 140,
        },
        {
            level: 4,
            name: '超导量子孵化仓',
            desc: '高科技极速生物仓，30秒产蛋，30秒爆鸡！',
            capacity: 60,
            eggInterval: 30,
            hatchDuration: 30,
            upgradeCost: 320,
        },
    ] as IncubatorDef[],

    // 防御装备定义（大幅降低入门价格，增加强力防御选择）
    TOWERS: {
        trap: {
            type: 'trap',
            name: '藤蔓蛙',
            desc: '缠住地面敌人 2.5 秒',
            cost: 20,            // 超廉价20G，开局轻松部署多台
            range: 90,
            damage: 140,
            fireRate: 5.0,
            canTargetAir: false,
            canTargetGround: true,
            color: '#8b8173',
        },
        popcorn: {
            type: 'popcorn',
            name: '玉米仔',
            desc: '连续抛出玉米粒，拦截黄鼠狼',
            cost: 35,            // 35G
            range: 210,
            damage: 26,
            fireRate: 0.25,
            canTargetAir: false,
            canTargetGround: true,
            color: '#98764b',
        },
        slingshot: {
            type: 'slingshot',
            name: '巡空鸮',
            desc: '专门拦截空中的老鹰',
            cost: 45,            // 45G
            range: 280,
            damage: 95,
            fireRate: 0.8,
            canTargetAir: true,
            canTargetGround: false,
            color: '#657b7d',
        },
        tesla: {
            type: 'tesla',
            name: '雷云羊',
            unlock: 2,
            desc: '落雷并跳向附近两名敌人，命中后目标感电易伤',
            cost: 75,            // 75G
            range: 220,
            damage: 74,
            fireRate: 0.72,
            canTargetAir: true,
            canTargetGround: true,
            color: '#8f633d',
        },
        laser: {
            type: 'laser',
            name: '晶光兔',
            unlock: 2,
            desc: '晶光速击，单体穿地强；兽群与空中目标有折损',
            cost: 100,           // 100G：单体核心更强，但重复堆叠需要承担机会成本
            range: 240,
            damage: 55,
            fireRate: 0.12,
            canTargetAir: true,
            canTargetGround: true,
            color: '#8f3f32',
        },
        frost: {
            type: 'frost', name: '霜羽鸭', unlock: 3, desc: '冰霜范围攻击，减速 50%，管住一整片',
            cost: 105, range: 225, damage: 100, fireRate: 0.95,
            canTargetAir: true, canTargetGround: true, color: '#69d6ec',
        },
        bull: {
            type: 'bull', name: '铁角牛', unlock: 5, desc: '震地破甲 3 秒，克制猛虎',
            cost: 145, range: 165, damage: 265, fireRate: 1.35,
            canTargetAir: false, canTargetGround: true, color: '#e58b38',
        },
        fox: {
            type: 'fox', name: '赤尾狐', unlock: 7, desc: '优先重敌，狐火无视护甲',
            cost: 190, range: 268, damage: 390, fireRate: 1.18,
            canTargetAir: true, canTargetGround: true, color: '#f3552d',
        },
    } as Record<TowerType, TowerDef>,

    // 黄鼠狼行进道路（地面路径路标点）
    PATH_LEFT: [
        { x: -580, y: -20 },
        { x: -540, y: -30 },
        { x: -440, y: 50 },
        { x: -330, y: 10 },
        { x: -240, y: -60 },
        { x: -140, y: 0 },
    ],
    PATH_RIGHT: [
        { x: 360, y: -20 },
        { x: 320, y: -30 },
        { x: 240, y: 50 },
        { x: 130, y: 10 },
        { x: 40, y: -60 },
        { x: -60, y: 0 },
    ],

};
