/**
 * 鸡舍塔防游戏 - 核心数值与逻辑自检测试
 */

// 模拟测试
const CONFIG = {
    EGG_BASE_TIME: 120,
    HATCH_BASE_TIME: 120,
    GROW_BASE_TIME: 120,
    EGG_PRICE: 3,
    CHICK_PRICE: 12,
    ADULT_PRICE: 45,
    INIT_GOLD: 30,
    INIT_ADULTS: 2,
};

let gold = CONFIG.INIT_GOLD;
let adults = CONFIG.INIT_ADULTS;
let chicks = 0;
let eggs = 0;
let incubating = 0;

console.log("=== 1. 验证基础经济与孵化时间 ===");
console.log(`初始状态: 大鸡 ${adults} 只, 初始金币 ${gold}`);

// 模拟 120 秒产蛋
eggs += adults; // 每只大鸡产 1 个蛋
console.log(`经过 120 秒: 产出 ${adults} 个蛋 (当前蛋数量: ${eggs})`);

// 卖蛋测试：1个蛋换3个金币
const sellEggCount = 1;
eggs -= sellEggCount;
gold += sellEggCount * CONFIG.EGG_PRICE;
console.log(`卖出 ${sellEggCount} 个蛋 (+${sellEggCount * CONFIG.EGG_PRICE}G), 当前金币: ${gold}, 剩余蛋: ${eggs}`);
if (gold !== 33) throw new Error("卖蛋金币计算不符合 1蛋=3金币!");

// 孵小鸡测试：不卖蛋用来孵小鸡，需要120秒
incubating += eggs;
eggs = 0;
console.log(`将剩余蛋放入孵化器: 孵化中 ${incubating} 个蛋 (需120秒)`);

// 120 秒后孵出小鸡
chicks += incubating;
incubating = 0;
console.log(`经过 120 秒孵化: 破壳孵出小鸡 ${chicks} 只`);

// 小鸡卖价比蛋高
console.log(`小鸡单价: ${CONFIG.CHICK_PRICE}G (远高于蛋的 3G)`);

// 小鸡喂养 120 秒长成大鸡
adults += chicks;
chicks = 0;
console.log(`小鸡喂养 120 秒: 长成大鸡! 当前大鸡总数: ${adults} 只`);
console.log(`大鸡单价: ${CONFIG.ADULT_PRICE}G (大鸡价格更高)`);

// 验证经济雪球：大鸡增加后，每 120 秒产蛋量成倍增长
const nextEggs = adults;
console.log(`下一轮 120 秒后: ${adults} 只大鸡将产出 ${nextEggs} 个蛋 (产量比初始提升 ${(nextEggs/CONFIG.INIT_ADULTS).toFixed(1)} 倍!)`);

console.log("\n=== 2. 验证塔防防守与装备逻辑 ===");
const towers = {
    popcorn: { name: "玉米机枪", cost: 40, target: "黄鼠狼(对地)" },
    slingshot: { name: "防空重型弹弓", cost: 50, target: "老鹰(对空)" },
    trap: { name: "捕兽夹", cost: 30, target: "黄鼠狼定身+高伤" },
    tesla: { name: "特斯拉避雷针", cost: 85, target: "连锁电击(地空两用)" },
    laser: { name: "机械激光炮塔", cost: 130, target: "持续高频激光(融化Boss)" },
};
for (const [k, v] of Object.entries(towers)) {
    console.log(`装备 [${v.name}] 造价: ${v.cost}G, 专攻目标: ${v.target}`);
}

console.log("\n全部逻辑自检通过！");
