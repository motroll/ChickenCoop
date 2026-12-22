# 路线判断分析：塔位、成长与长期策略

日期：2026-12-22  
仓库：`E:/AIGame/ChickenCoop`  
范围：本轮只分析，不改玩法；上手阶梯（`onboarding:`）完成后才进入实现。

## 先复核基线：机器策略与“人类节奏”不是同一件事

我先在当前提交 `ab22b65 pacing: extend tower growth and preserve farm tradeoffs` 上重跑了探针和基准。

### 机器最优策略

`$env:NODE_PATH='E:\AIGame\ChickenCoop\temp\ts\node_modules'; node temp/probe-max.cjs` 的当前输出为：

```text
combat seed1: towers 24, maxTowerLevel 4, totalLevels 87/120, farmLevel 10, coopHp 1817
combat seed7: towers 24, maxTowerLevel 5, totalLevels 97/120, farmLevel 10, coopHp 1817
farm seed1:   towers 24, maxTowerLevel 5, totalLevels 115/120, farmLevel 11, coopHp 1900
farm seed7:   towers 24, maxTowerLevel 5, totalLevels 95/120, farmLevel 11, coopHp 1900
```

这个探针只能证明“这套购买脚本能在一局内铺满塔位”，不能直接证明真人节奏。更严重的是，`temp/probe-max.cjs` 把 `seed` 作为标签传给 `play()`，但没有像基准入口那样覆盖 `Math.random`；所以这四个标签不能当作可复现的四个随机种子。

可复现的机器基准是：

```text
$env:NODE_PATH='E:\AIGame\ChickenCoop\temp\ts\node_modules'; node tools/bench-campaign.cjs
combat 4/4 cleared, first checkpoints: w5=8 towers, w10=12, w15=16, w20=24
farm   4/4 cleared, first checkpoints: w5=7 towers, w10=11/12, w15=19, w20=24
combat towerLevels: 87,102,97,90
farm   towerLevels: 108,111,105,109
```

`tools/bench-campaign.cjs:13-47` 的 `prepare()` 每波自动铺塔、升塔、卖蛋和维修，这正是“机器最优”而不是自然玩家。

### 60% 花费对照

我另外跑了一组受控对照：每波先卖出可卖蛋，再把该波可用金币的最多 60% 作为总支出上限；如果一次购买会超出上限，就回滚该次购买。其余战斗响应和塔位顺序保持 `bench-campaign.cjs` 的策略不变。因此这仍然是“慢消费机器”，不是真人试玩，但能回答“结论是否只依赖 100% 花钱”。

```text
human-60 controlled run, 24 samples each
combat: cleared 24/24, final 24/24 tower slots, total levels mean 112.4 (108–119), mean coopHp 1841.3
mixed:  cleared 24/24, final 24/24 tower slots, total levels mean 112.6 (109–120), mean coopHp 1853.8
farm:   cleared 24/24, final 24/24 tower slots, total levels mean 110.1 (109–111), mean coopHp 1844.5
```

这组对照说明：即使只花 60%，第 30 波结束时塔位仍会填满；但它没有测出真人的首次满塔波次，也没有证明“第 20 波必满”。因此“塔位在一局内会毕业”的方向成立，“必须直接把上限砍到 18”还没有证据。总等级均值约 110/120，但这不是 24 座全 Lv.5；它反而说明升级预算仍有取舍。

## 逐条可行性分析

### 1. 塔位上限从 24 收到约 18

**判断：暂不接受直接改成 18；接受先做 18/20/24 的实验。**

- **与现有代码的关系：** `assets/scripts/Config.ts:19` 固定 `GUARD_LIMIT: 24`；`assets/scripts/Sim.ts:1122-1125` 在 `placeTower()` 中硬限制塔位。现在是自由摆放，`assets/scripts/Sim.ts:1072-1077` 用坐标和距离判定是否合法，`assets/scripts/Sim.ts:1080-1098` 允许战中移防。
- **冲突：** 直接改 18 会同时改变铺塔经济、拥挤拆台、前后排风暴判定和已有存档的可见战场密度；它不是只改一个数字。
- **成本：** 低到中。改 `Config.ts`、塔位提示、基准统计即可；不需要存档迁移，也不需要美术。若把 18 写死，还要重新校准购买脚本和主线压力。
- **证明它生效的断言：** `bench-campaign.cjs` 增加 `--guard-limit=18,20,24`，输出达到满位的波次、通关率、受击波次、最低鸡舍比例；`bench-tension.cjs` 对同一 profile 输出 `below60`、`worstRatio` 和 `meanWorstRatio`。
- **取舍：** 先找“重新产生守哪条路”的最低有效上限；如果 20 已经让满位时间推迟且压力形状变好，就不牺牲 6 个可见单位直接砍到 18。

### 2. 把 Lv.1→5 推迟到第 26–28 波

**判断：部分接受目标，不接受只靠普遍涨价。**

- **与现有代码的关系：** `assets/scripts/Sim.ts:188-192` 通过农场等级把局内等级上限逐步开到 3/4/5/6/7；`assets/scripts/Sim.ts:1184-1188` 已有明显的升级价格阶梯 `.8/1.6/3/7/11/16 × 基础价`；`assets/scripts/Sim.ts:1198-1208` 在当前金币足够时直接升级。
- **冲突：** 当前系统已经让 Lv.4+ 与农场成长竞争。机器基准的总等级在 87–111 之间，60% 花费对照为 110 左右，说明“所有塔全满”已不成立；继续整体涨价可能只会让玩家把钱卡在低级塔，而不是产生更好的分支决策。
- **成本：** 中。先改 `tools/bench-campaign.cjs` 记录第 5/10/15/20/25/28/30 波平均等级、首次 Lv.5 波次和升级支出；只有数据仍过早时才改 `Sim.ts:1184-1188` 或专精分支。无存档迁移、无美术改动。
- **证明它生效的断言：** `bench-campaign.cjs`、`bench-awake.cjs` 输出首次 Lv.5 波次和波段平均等级；`test-workshop.cjs` 保证价格单调、专精仍可用；目标不是“所有塔第 28 波才 5 级”，而是 26–28 波之前不能无成本完成整套高阶升级。
- **结论：** 先测时间分布再调；当前证据支持“升级还有取舍”，不支持直接继续加价。

### 3. 不做塔等级跨局重置

**判断：接受，保持现状。**

- **与现有代码的关系：** `assets/scripts/Types.ts:142-166` 的 `Tower` 等级是局内对象字段；`assets/scripts/Sim.ts:1198-1208` 只在本局塔对象上升级。农场、装备、传承分别由 `Farm.ts`/`FarmSave.ts`/`Workshop.ts` 管理。
- **冲突：** 没有需要修复的冲突。跨局保留塔等级会让“这一局布什么塔”与传承长期成长重叠，削弱重开和构筑差异。
- **成本：** 零实现成本；只需把规则写进回归断言。无迁移、无美术。
- **证明它生效的断言：** `test-legacy.cjs`/`test-workshop.cjs` 先升级局内塔、重开，再断言塔回到新局初始等级，同时长期农场等级、装备和传承仍保留。

### 4. 给金币增加战斗出口

**判断：暂不新增出口；先验证已有出口是否被看见、是否值得花。**

- **与现有代码的关系：** 修缮在 `assets/scripts/Sim.ts:1107-1118`（修复编队）、`assets/scripts/Sim.ts:584-588`（修复鸡舍）；加固在 `assets/scripts/Sim.ts:571-581`；提灯在 `assets/scripts/Orchard.ts:63-67`；战中移防在 `assets/scripts/Sim.ts:1089-1097`。
- **冲突：** “免费提灯/免费移塔”不是空白系统，而是会绕过现有的金币机会成本。若不先证明玩家不知道这些按钮，新增一个出口会扩大系统量，却不一定增加决策。
- **成本：** 可见性验证低；新增出口中到高，可能改 `Sim.ts`、`Hud.ts`、`WorldView.ts`，无存档迁移但会新增平衡面。
- **证明它生效的断言：** 扩展 `bench-campaign.cjs` 记录 `repairs/fortify/lamp/move` 的金币支出和最低血量；在 `bench-tension.cjs` 比较“保留 20% 预算用于应急”与“全花塔升级”的失败率和 `worstRatio`。只有现有出口能改变结果且玩家可见性测试失败时，才新增或改出口。

### 5. 乘算层砍到两层（装备×育雏）

**判断：不接受按字面重写；接受先做乘法审计和边界约束。**

- **与现有代码的关系：** 攻速在 `assets/scripts/Sim.ts:380-386` 同时叠加鼓舞、残血、旅程加速、育雏攻速和装备；伤害在 `assets/scripts/Sim.ts:431-440` 叠加装备、鸡群、金币、勇敢、蛋餐、训练、天气、鼓舞等；敌人缩放在 `assets/scripts/Sim.ts:1448-1478` 叠加波次、阶段、首领、契约、区域和挑战。
- **冲突：** 直接砍成两层会改变现有装备、技能、天气、契约和旧存档的意义，且“加算/条件触发”本身仍需定义优先级；这是一次大范围重平衡，不是小修。
- **成本：** 高。至少改 `Sim.ts`、`Adventure.ts`、装备/技能计算与大量基准；需要迁移或兼容旧存档的装备效果解释，但不必改美术。
- **证明它生效的断言：** 新增只读 `damageBreakdown`/`powerBreakdown`，用 `test-coins.cjs`、`test-workshop.cjs` 和 `bench-tension.cjs` 断言单项、两项、全组合的上限；先证明确有失控样本，再决定削哪一层。
- **结论：** 本轮不实现“砍成两层”。

### 6. `enemyScale` 与 `flockPower` 共用归一化标尺

**判断：接受“同一评价区间”，不接受实时跟随玩家的动态追赶。**

- **与现有代码的关系：** 当前没有统一的 `enemyScale`/`flockPower` 字段。敌人连续缩放在 `assets/scripts/Sim.ts:1448-1478`；玩家伤害和鸡群加成在 `assets/scripts/Sim.ts:417-440`。`tools/bench-challenge.cjs:35-55` 已有 `worstRatio`/`meanWorstRatio`，`tools/bench-tension.cjs:68-82` 还输出各波最低血量。
- **冲突：** 若实时把敌人调到玩家力量附近，玩家会感觉成长被系统抵消；这也会让同一构筑的 bench 失去可比较性。
- **成本：** 中。先在 benchmark 层定义区间，不改存档、不动美术；若后续做分段标尺，再改 `Sim.ts`/`Adventure.ts` 的波段参数。
- **证明它生效的断言：** `bench-challenge.cjs` 对主线、守夜、无尽分别输出 `worstRatio`、`meanWorstRatio`、通关数和受击波；每 5 波断言压力落在预设区间，且同一 profile 不因实时追赶而被抹平。当前主线 combat/mixed 的实跑行已显示 `cleared:24`、`below60:24`、`worstRatio:0.11`，守夜 combat `cleared:23/24`、`below60:7`，说明同一标尺可以区分内容层级。
- **结论：** 先做测量标尺，不改实时战斗公式。

### 7. 不扩地图，农场/村庄/塔防拆成三页或三场景

**判断：接受“不扩地图”，但不接受现在就做硬拆重构。**

- **与现有代码的关系：** 战斗渲染在 `assets/scripts/WorldView.ts`/`Panels.ts`；村庄在 `VillageMap.ts`/`Atlas.ts`/`AtlasView.ts`；入口解锁在 `Rookie.ts`。当前已经有村庄定位入口和上手阶段门控。
- **冲突：** 硬拆会破坏刚完成的抽屉和村庄定位路径，且没有基准证明“场景切换”比现有入口更易懂。
- **成本：** 高，涉及 `Panels.ts`、`Nav.ts`、`WorldView.ts`、`VillageMap.ts` 和适配回归；可能需要布局重排，但不必新增美术。
- **证明它生效的断言：** `test-rookie.cjs` 断言未解锁入口不创建；`test-village-map.cjs`/`test-atlas.cjs` 断言点击右上村庄定位可进入全村地图、返回战斗不丢状态；移动端布局脚本断言三页主要节点不裁切。
- **结论：** 不扩地图已经是正确产品边界，先保持现状。

### 8. 塔位改固定槽位

**判断：不接受替换自由摆放。**

- **与现有代码的关系：** `assets/scripts/Sim.ts:1072-1077` 用自由坐标判断放置，`assets/scripts/Sim.ts:1080-1098` 允许战中移防并把 `field.front.moved` 记为已处理；`assets/scripts/FieldTactics.ts:103-128` 用 `inFront()` 选择风暴目标和拥挤前排。
- **冲突：** 固定槽位会删掉现有的“移防止损”策略，并让风暴预警、拥挤拆台、前后排都失去空间意义；还要迁移存档中的 `x/y`。
- **成本：** 高，至少改 `Sim.ts`、`WorldView.ts`、`FieldTactics.ts`、塔位提示和存档兼容；可能需要重画布局，但本轮禁止动美术。
- **证明它生效的断言：** 若未来实验，只能在 `test-tactics.cjs` 增加槽位属性的 A/B；必须证明固定槽位保留“移防前后掉血差异”，否则不进入实现。
- **结论：** 保留自由摆放，后续可以给局部区域增加地形/词缀，而不是替换坐标系统。

### 9. 塔防作为前期唯一玩法、中期构筑解题、后期约束变化、长期标尺

**判断：接受，作为路线，不在本轮新增系统。**

- **与现有代码的关系：** 30 波剧情和每五波结算在 `assets/scripts/Adventure.ts:25-40`、`assets/scripts/Sim.ts:1779-1858`；守夜/无尽由 `tools/bench-challenge.cjs` 承载；风暴、预警和移防在 `FieldTactics.ts` 与 `Sim.ts`。
- **冲突：** 主要风险是后期继续只抬怪物血量；这不是当前结构必须重写的问题。
- **成本：** 路线层零代码；若落地约束波，需要中等成本调整 `Adventure.ts`/`FieldTactics.ts`。
- **证明它生效的断言：** `first-ten-minutes.cjs` 证明前期只暴露塔防；`bench-tension.cjs` 证明中期有受击与响应；`bench-challenge.cjs` 证明守夜/无尽的压力高于主线而不是简单延长教程。

### 10. 长线押在鸡群成长：变异、血统、编队

**判断：部分接受，优先验证现有鸡群选择；暂不硬加“固定带 5 只”。**

- **与现有代码的关系：** 鸡的性格、变异、血统字段在 `assets/scripts/Types.ts`、`FarmLife.ts`、`Growth.ts`；当前战斗通路在 `assets/scripts/Sim.ts:389-419`（育雏加成）、`assets/scripts/Sim.ts:431-440`（伤害汇总）。但 `flockBonus` 主要按成年鸡数量计算，没有完整的“五鸡编队—位置—职责”裁决入口。
- **冲突：** 直接加五鸡硬限制会牵涉 `FarmSave.ts`、`Panels.ts`、`GrowthView.ts`、斗鸡和社交兼容；它会把一个可见的选择变成新系统级改造。
- **成本：** 中到高。先做纯 bench 需要改 `tools/bench-campaign.cjs`；做硬编队则需要存档/名册/斗鸡回归，可能需要迁移选择字段。
- **证明它生效的断言：** 同一存档、同一塔阵容、同一装备和波次，只替换鸡群，跑至少 24 对样本，输出每波伤害、`worstRatio`、`meanWorstRatio`；结果方向至少 95% 样本一致，且名册首屏字段能解释差异。
- **结论：** 这是高价值候选，但先证明“编队”真的改变结果再做入口。

### 11. 敌人按 5 波/赛季分段追赶

**判断：接受方向，暂缓改公式。**

- **与现有代码的关系：** 当前连续波次缩放在 `assets/scripts/Sim.ts:1448-1452`，区域章节已经按五波切换：`assets/scripts/Adventure.ts:26` 的 `chapter(wave)`，循环编号在 `Adventure.ts:27` 的 `circuit(wave)`。
- **冲突：** 直接改成分段会混淆“塔位/编队差异”与“敌人重标差异”；当前还没有独立的策略基准。
- **成本：** 中。主要改 `Adventure.ts`/`Sim.ts` 和基准输出；无需存档迁移，美术不变。
- **证明它生效的断言：** `bench-tension.cjs` 输出每五波段的最低比例，断言段内玩家力量上升、段末压力重新出现，且第 1–9 波输出与当前完全相同。

### 12. 成长维度只允许体型/天赋/血统三条

**判断：不接受按字面删除其它维度；接受把三条做成玩家理解层分类。**

- **与现有代码的关系：** `assets/scripts/Growth.ts:43-65` 管理成长/天赋；`assets/scripts/Sim.ts:431-440` 还使用装备、技能、传承、赛季、蛋餐、天气、鼓舞；`Workshop.ts`、`NightWatch.ts` 也有独立成长效果。
- **冲突：** 删除装备、技能或传承会破坏旧存档、挑战模式和现有战报，不符合“只补短板、不加新系统”的约束。
- **成本：** 高，涉及数据迁移、UI 文案和大量回归；不应在当前版本承担。
- **证明它生效的断言：** 若做展示分类，应在 `test-workshop.cjs`/`test-rookie.cjs` 断言三类摘要能解释全部战斗加成；不能把未分类字段偷偷删除。
- **结论：** 不实现删除；最多做展示层分组。

### 13. 同一存档只换编队，余量必须出现可重复差分

**判断：完全接受，且是分析结束后的第一实现候选。**

- **与现有代码的关系：** 当前 `combat/mixed/farm/laser` 同时改变塔型、购买顺序和经营策略，不能证明“鸡群选择”本身有效；鸡群加成确实在 `assets/scripts/Sim.ts:389-419`、`431-440` 进入战斗。
- **冲突：** 不是现有玩法冲突，而是基准设计缺口：目前没有冻结塔阵容/装备/金币、只替换编队的脚本参数。
- **成本：** 中。优先改 `tools/bench-campaign.cjs` 增加 `--lineup=control,brave,nurture` 或独立同等脚本；不改存档、不动美术。若差异成立，再决定是否改 `Panels.ts`/名册入口。
- **证明它生效的断言：** 24 对同一存档样本输出每波伤害、通关数、`worstRatio`、`meanWorstRatio` 和差值；至少 95% 样本保持同一方向，且名册可见性测试能指出差异来自性格/变异/血统，而不是隐藏随机数。
- **结论：** 进入后续实现，排在塔位上限实验和高阶升级调价之前。

## 结论与后续顺序

分析确认进入实现的条目：

1. **第 13 条：先建立只换编队的可重复基准。** 这是把“养成是否真的改变战斗”从口号变成数据的最小改动。
2. **第 2 条：补齐升级波次统计，再决定是否把 Lv.5 推迟到 26–28 波。** 当前价格已经有机会成本，不能先涨价再找理由。
3. **第 1 条：做 18/20/24 塔位 A/B，不直接砍到 18。** 60% 花费对照仍在第 30 波填满 24 位，但没有真人首次满位数据。
4. **第 4 条：验证现有金币出口的可见性和预算价值。** 只有已有出口不能改变结果时，才考虑新增容错出口。
5. **第 6、9、10、11 条：作为中长期标尺与路线，等前四项数据稳定后再落地。**

本轮明确不进入实现：第 5 条按字面砍乘算层、第 7 条硬拆场景、第 8 条固定槽位、第 12 条删除成长维度。它们的共同问题是改动面大、会破坏已经验证的策略空间，且当前没有足够的 bench 证据证明它们是最短板。

本轮只新增本分析文档；不上线、不改分包、不启动 8787、不修改签到文件，也不加入现有未跟踪文件 `village/village.exe~`。
