// node tools/test-atlas.cjs [path to the Creator TypeScript module]
// 覆盖：村庄生成确定性 / 坐标在界内 / 榜单排序与我的名次 / 漫游权限 / 点击命中。
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require(process.argv[2] || 'typescript');
const modules = {};
function load(key) {
    if (modules[key]) return modules[key];
    const file = path.join(__dirname, '../assets/scripts', key + '.ts');
    const source = fs.readFileSync(file, 'utf8');
    const result = ts.transpileModule(source, { compilerOptions: {
        module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2019,
    } });
    const obj = modules[key] = {};
    new Function('require', 'exports', result.outputText)(load, obj);
    return obj;
}
const A = load('./Atlas');
let checks = 0;
const ok = (v, msg) => { assert.ok(v, msg); checks++; };

const me = { name: '我的庄园', skin: 2, tier: 3, wins: 3, best: 4 };
const one = A.village(me);
const two = A.village(me);

// 1. 确定性：同一个种子 = 同一张村庄
ok(JSON.stringify(one) === JSON.stringify(two), '两次生成应完全一致');
ok(one.length === 13, '12 个邻居 + 自己，实际 ' + one.length);
ok(new Set(one.map(p => p.id)).size === one.length, 'id 不能重复');
ok(one.filter(p => p.mine).length === 1, '必须正好一个自己的庄园');

// 2. 坐标都在地图界内
for (const p of one) {
    ok(Math.abs(p.x) <= A.MAP_W / 2 && Math.abs(p.y) <= A.MAP_H / 2, `${p.name} 坐标越界 ${p.x},${p.y}`);
}

// 3. 自己的数值进榜
const mine = one.find(p => p.mine);
ok(mine.skin === 2 && mine.tier === 3 && mine.best === 4, '自己的皮肤/等级/连胜应写进地图');
ok(mine.score === A.scoreOf(3, 4), '自己的分数应按胜场与连胜算');

// 4. 榜单排序
const rank = A.ranking(one);
ok(rank.length === one.length, '榜单应包含所有庄园');
for (let i = 1; i < rank.length; i++) ok(rank[i - 1].score >= rank[i].score, '榜单必须按分数降序');
const myPlace = A.myRank(one);
ok(myPlace === rank.findIndex(p => p.mine) + 1, '我的名次应与排序一致');
ok(myPlace >= 1 && myPlace <= one.length, '名次应在 1..N');

// 5. 漫游权限只给第一名
ok(A.canRoam(1) === true, '第一名可以漫游');
ok(A.canRoam(2) === false && A.canRoam(5) === false, '非第一名不能漫游');

// 6. 点击命中：庄园中心一定命中自己，远处不该命中
ok(A.nearest(one, mine.x, mine.y)?.id === mine.id, '点在庄园中心应命中自己');
ok(A.nearest(one, mine.x + 4000, mine.y) === undefined, '远处点击不该命中任何庄园');

// 7. 榜单靠前的庄园确实更强
const top = rank[0];
ok(top.score >= 40, '榜首分数应在合理区间 ' + top.score);
ok(rank[rank.length - 1].score <= rank[0].score, '末位不高于榜首');

// 8. 轮次号随日期推进
ok(A.roundNo(Date.UTC(2026, 11, 20, 4)) === A.roundNo(Date.UTC(2026, 11, 20, 4)), '同一时刻轮次一致');
ok(A.roundNo(Date.UTC(2026, 11, 23, 4)) > A.roundNo(Date.UTC(2026, 11, 20, 4)), '三天后应进入下一轮');

console.log(`test-atlas: ${checks} checks passed`);