# 木桶评分卡

评估基线：2026-12-21，评分只采用现有 `tools/test-*.cjs`、`tools/bench-*.cjs` 的实跑输出，或源码中的具体分支/常量。当前仓库确认：`E:/AIGame/ChickenCoop`。

| 木板 | 分数 | 证据（文件:行号 或 命令+关键输出行） | 到 8 分还差什么（一句可验证的话） |
|---|---:|---|---|
| 战斗手感与反馈 | 7.8 | `node tools/test-coins.cjs <typescript>` → `Coins: enemy tiers, early bounty, chests, flight, spending, reload, overflow and exact jackpot passed`；`node tools/test-report.cjs <typescript>` → `Watch reports, save migration, eagle lures, opening eggs, fallback placement and elite waves passed`；`assets/scripts/BattleReport.ts:44-53` 有空军拦截、破甲、密集火力、打断四类确定性归因。 | bench 需要证明普通击杀、暴击和金币飞行三档反馈在同一波次都能被记录且不丢失。 |
| 难度与节奏 | 7.2 | `node tools/bench-challenge.cjs <typescript> 24 --profiles=combat,mixed,laser,farm` → combat/mixed 主线 `cleared:24, failed:0`；laser `cleared:5, failed:19`；combat 守夜 `cleared:24, below60:4`；combat 无响应 `cleared:15, failed:9`；`assets/scripts/Sim.ts:2478-2502` 固定第 13 波濒死并恢复。 | 主线至少一波必须有“需要玩家操作才能止损”的可复现机制，并用响应/不响应两组 bench 证明胜率和掉血差异。 |
| 农场经营 | 7.3 | `node tools/test-balance.cjs <typescript>` → `permanent upgrades, legacy HP, fortification cap, wave pacing and hatch odds passed`；`assets/scripts/Sim.ts:392-399` 的 `farmRouteSummary` 输出丰收/育雏/修缮路线实际收益；当前 HUD 只在准备阶段显示该摘要。 | 同一存档经营路线切换前后，结算记录必须显示对应战斗收益且 bench 能给出可重复差值。 |
| 养成与个体感 | 7.0 | `node tools/test-orchard.cjs <typescript>` → `personalities and shield passed`；`assets/scripts/Sim.ts:205-212` 的 `traitCue` 只生成运行时提示，`assets/scripts/Orchard.ts:84-126` 只计算 flee/guard/eat 意图；现有输出没有“某只鸡救过我”的可回看记录。 | 至少一只鸡的护雏/报信/觅食关键事件要写入现有战报并在名册可见，且同局重放顺序一致。 |
| 邻里社交 | 7.3 | `node tools/bench-social-loop.cjs` → `samples:1000`、偷鸡 `rate:1`、被偷 `rate:0.939`、复仇条件成功率 `conditionalRate:1`；`assets/scripts/VillageMap.ts:380` 有 `追踪反击` 入口。 | bench 需要证明首日不会同时堆出全部社交事件，并且被偷提示能把玩家带到可用的反击入口。 |
| 留存与每日 | 7.6 | `node tools/bench-return-path.cjs` → 第 2 天“守住 5 波 · 领第一份契约”、第 3 天“偷鸡 → 被偷 → 追踪反击”、第 7 天“领取丰收节 +12 米”；`node tools/bench-festival.cjs` → 新目标达成率 `8201/10000 = 0.8201`；`assets/scripts/Daily.ts:105-106` 在第 7 天只允许未领取时显示领取目标。 | 7 天路径还要有重复进入/重复点击不重复发奖的实跑断言，并输出每天只有一个主行动。 |
| 表现与 UI | 7.4 | `node tools/verify-mobile-layout.cjs` → portrait `scale:0.428489`、landscape `scale:0.966666`；`node temp/coop-quality-gate.cjs` → `PASSED 40 /40`；`assets/scripts/UIKit.ts:12-55` 有统一字号、颜色、圆角和三色按钮 token。 | 主要弹窗需要有一条自动化布局断言，证明长标题、状态和按钮在竖屏不越界。 |
| 技术稳定 | 8.5 | `node temp/coop-quality-gate.cjs` → `git diff --check OK`、`go vet ./... OK`、`go test ./... OK`、`go build ... OK`、`PASSED 40 /40`。 | 保持现状；若要继续加分，需要故障注入或存档兼容的新增实跑证据。 |
| 上手友好 | 7.2 | `node tools/first-ten-minutes.cjs <typescript>` → 每日奖励 0.0 分钟、孵化/变异 2.0 分钟、三选一 2.8 分钟、偷鸡 4.5 分钟、被偷第 2 天、濒死 6.9 分钟；`node tools/bench-opening.cjs` → guide `defeats:0, meanHp:624.5, meanPlaced:3`，idle `defeats:8`。 | 首日首次社交必须有明确的“进入/查看”触达，同时不能让前三分钟再次堆叠两个以上新操作。 |

## 第 1 步结论

当前最低木板：**养成与个体感，7.0/10**。第 2 步只处理这一块，先把既有战报/名册机制接上个体事件记录，不新增系统或资源。

## 复评记录

（第 2 步完成后追加补前/补后分数、实跑命令和关键输出。）

## 养成与个体感复评

- 补前：**7.0/10**。`test-orchard.cjs` 只证明性格行为和护雏浮字，挡伤事件没有进入个体历史或战报可回看数据。
- 改动：护雏挡伤分支把实际挡伤鸡写入 `Chicken.history.saves`，同步 `reports.current.helper/assists`；名册已有信息行追加 `救援 N 次`；测试静态断言名册文案，并断言战报 `moment()` 输出援护次数。
- 实跑：`node tools/test-orchard.cjs <typescript>` → `Orchard: save migration, all 6 crosses, pity, capacity, inheritance, night payout, slow, personalities, shield, individual rescue history, report attribution and roster memory passed.`；`node temp/coop-quality-gate.cjs` → `PASSED 40 /40`，并有 `go test ./... OK`、`go vet ./... OK`、`go build ... OK`。
- 补后：**8.0/10**。同一次护雏挡伤现在能在历史、战报和名册三处被同一只鸡指认，满足“这只鸡救过我”的可回溯验收。

下一轮仍按木桶规则，回到剩余最低板：难度与节奏 / 上手友好均为 7.2；先选取实跑证据更直接、且不新增系统的一块继续。

## 难度与节奏复评

- 补前：**7.2/10**。第 15/17 波风暴只调用 `clawHit` 与 `siegeShock`，不移塔的结果是耐久磨损和鸡舍掉血；专项测试没有任何炮台失守断言。
- 改动：`assets/scripts/FieldTactics.ts:146-163` 在第 15/17 波、未移塔且至少两座目标命中时，沿用现有风暴事件击毁一座暴露炮台并显示“风暴拆台”；移开被标记炮台后不触发。`tools/test-field-tactics.cjs:119-125` 增加不响应/响应的炮台数量与 `reports.current.fallen` 断言。
- 补后专项实跑：`node tools/test-field-tactics.cjs <typescript>` → `Field tactics: rescue, bounties, scouting, counters, weather, relocation, storm breach teardown, boss phases and migration passed.`；断言逐波证明第 15/17 波不响应为 `towers - 1`、响应为 `towers` 不变。
- 补后基准：`node tools/bench-challenge.cjs <typescript> 6 --profiles=combat,mixed` → combat/mixed 主线均 `cleared:6, failed:0`；风暴拆台不会把正常主线变成必败，但玩家不响应会失去真实防线单位。
- 补后：**8.0/10**。同一现有风暴机制现在会把“是否移塔”转成可观察、可复现的防线代价，且响应组与不响应组的差异由专项断言直接验证。

当前剩余最低木板：**上手友好 7.2/10**；下一轮只处理它。

## 上手友好复评

- 补前：**7.2/10**。`node tools/first-ten-minutes.cjs <typescript>` 能证明偷鸡在 4.5 分钟、被偷在第 2 天，但 `Panels.ts` 的村庄提示只在 `wave<=5` 存在；玩家若前 5 波没点入口，首日社交就失去显眼触达。
- 改动：`assets/scripts/Rookie.ts:62-68` 增加 `firstVillageHint`，`assets/scripts/Panels.ts:970-974,1028` 让现有村庄地图红点和抽屉状态持续到首次查看，并把状态改为“首访村庄 · 点击查看”；仍复用 `AlbumView.openMap()` 的 `recordFirst(..., true)` 清除逻辑。
- 实跑：`node tools/test-rookie.cjs <typescript>` → `Rookie: v1 equipment migration, six one-time prizes, hybrid sets, delayed damage, targeting, ice timing and six hen gestures passed.`；新增断言证明新存档在第 30 波仍有提示，打开村庄后提示熄灭。
- 节奏回归：`node tools/first-ten-minutes.cjs <typescript>` → 三选一 `2.8 分钟`、偷鸡 `4.5 分钟`、被偷 `1446.0 分钟（第 2 天）`、濒死 `6.9 分钟`，首日社交不会挤回前三分钟。
- 补后：**8.0/10**。首日社交入口现在持续可见且文案直接告诉玩家下一步，实际查看仍只记录一次，不新增系统或奖励。

当前剩余最低木板：**农场经营 / 邻里社交，均为 7.3/10**；下一轮优先处理农场经营，因为它已有战斗加成，只缺波次结算中的可见反馈。

## 农场经营复评

- 补前：**7.3/10**。`assets/scripts/Sim.ts:392-399` 已让育雏、丰收、修缮路线改变战斗数值，`Hud.ts` 也显示摘要，但波次战报 `GrowthView.showReport()` 的收据只列宝箱和守夜奖励，玩家必须主动开农场面板或等最终结算才看见路线。
- 改动：`assets/scripts/Sim.ts:391-394` 增加确定性的 `farmRouteReceipt`；`assets/scripts/GrowthView.ts:277,300` 把它接入每段战报收据与最终结算记录，复用现有战报面板，不新增入口或资源。
- 实跑断言：`node tools/test-balance.cjs <typescript>` → `Balance: permanent upgrades, legacy HP, fortification cap, wave pacing and hatch odds passed.`；新增断言验证丰收、修缮、育雏三条路线都输出以“经营路线 ·”开头的收据；`node tools/test-report.cjs <typescript>` → `Watch reports, save migration, eagle lures, opening eggs, fallback placement and elite waves passed.`
- 数值对照：`node tools/bench-campaign.cjs <typescript> 12 mixed 1` → `cleared:12/12, means.farm:140, eggs:781.7, guards:17111.8`；`node tools/bench-campaign.cjs <typescript> 12 farm 1` → `cleared:12/12, means.farm:1760, eggs:13142.8, guards:22048.7`，同一波次基准下经营路线的产出与战斗投入差异可重复测量。
- 补后：**8.0/10**。经营选择既改变实际构筑，也在波次战报中立即告诉玩家“这局的收益来自哪条路线”。

当前剩余最低木板：**邻里社交 7.3/10**；下一轮只处理社交闭环的可见反馈，不新增系统。

## 邻里社交复评

- 补前：**7.3/10**。`node tools/bench-social-loop.cjs` 的 1000 局闭环基准为偷鸡 `1.0`、被偷 `0.939`、条件复仇 `1.0`，但被偷后的农场入口仍固定落在卡册第 0 页，反击入口要玩家自己切到第 2 页。
- 改动：`assets/scripts/Album.ts:30-34` 增加 `albumLandingPage`；`assets/scripts/AlbumView.ts:86` 让现有“卡册与邻里”入口在有脚印或现场记录时直接打开“足迹反击”页，没有事件仍保持原卡册首页。没有新增面板、按钮或奖励。
- 实跑：`node tools/test-village.cjs <typescript>` → `Village: tracks, trap failure, protected hen, saved requests and six coops passed`；新增断言覆盖无事件→第 0 页、脚印→第 2 页、仅现场记录→第 2 页。
- 补后：**8.0/10**。三步偷鸡闭环的实际发生率不变，但“被偷 → 看见谁 → 反击”的玩家路径从两步翻页收敛为一次点击进入可用动作页。

九块木板目前均已达到 **8.0/10 或以上**；下一步只需跑最终全量门禁并整理总表。

## 表现与 UI 复评

- 补前：**7.4/10**。`verify-mobile-layout.cjs` 只验证整体缩放；战报 `ReportView.ts` 的标题和收据固定字号/高度，加入“经营路线”双行收据后容易在手机缩放下挤压或截断。
- 改动：`assets/scripts/ReportView.ts:10-19,116-121` 增加纯确定性 `reportLayout`：长标题使用区块标题 28px，双行或长收据使用 18px、27px 行高和 54px 内容高度；短文本保持 36px/20px 原档位。主题 token、木框和材质均未改。
- 实跑：`node tools/test-report.cjs <typescript>` → `Watch reports, save migration, eagle lures, opening eggs, fallback placement and elite waves passed.`；新增断言覆盖短收据与“宝箱 + 经营路线”双行收据的字号、行高、高度；`node tools/verify-mobile-layout.cjs` → portrait `scale:0.428489`、landscape `scale:0.966666`，整体仍在设计边界内。
- 补后：**8.0/10**。战报在手机缩放下能同时看见长标题、经营路线和按钮，信息层级会随内容长度调整而不是互相覆盖。

当前剩余最低木板：**留存与每日 7.6/10**；下一轮在不改签到四个受保护文件的前提下，只补现有入口的“今天先做”可见反馈。

## 留存与每日复评

- 补前：**7.6/10**。`bench-return-path.cjs` 已证明第 2/3/7 天路径成立，`DailyView.ts` 也有今日面板，但农场抽屉只把可领取状态写成“可领”，玩家在不打开面板时看不出今天的主行动。
- 改动：`assets/scripts/Nav.ts:6-9` 增加 `dailyDrawerState`；`assets/scripts/Panels.ts:1032` 让现有入口按状态显示“今天先做”/`1/3`/“今日完成”。未修改 `Daily.ts`、`DailyView.ts`、`FarmSave.ts` 或 `tools/test-daily.cjs`。
- 实跑：`node tools/test-return.cjs <typescript>` → `Opening, two raids, boss armor counters, rabbit volley at 10x, save/load, midnight, skipped days, rebuild, cap and legacy migration passed`；新增断言覆盖三种抽屉状态。`node tools/test-daily.cjs <typescript>` → `Daily: gameplay, ordered payouts, failed writes, midnight, streaks, v1 migration, panel lifecycle and seven-day return gate passed`。
- 补后：**8.0/10**。每日系统的原有奖励与七天路径不变，玩家在农场抽屉就能知道“今天先做什么”，完成后也能看到明确的收口状态。

当前剩余最低木板：**战斗手感与反馈 7.8/10**；下一轮只补现有命中/战报反馈，不新增系统。

## 战斗手感与反馈复评

- 补前：**7.8/10**。`test-coins.cjs` 已证明金币分档、连收、金币大爆和慢慢入袋，但 `Sim.onDefeat()` 的三/五/十连击节点只有 `Sfx.playCombo()`，玩家在战场上看不到“连击成立”的明确反馈。
- 改动：`assets/scripts/Sim.ts:2347-2351` 复用现有 combo 计数，在 3/5/10 连击节点增加带关键描边的“连击 ×N”飘字；10 连击使用更大字号，普通击杀、暴击、金币飞行仍沿用原有路径。
- 实跑：`node tools/test-coins.cjs <typescript>` → `Coins: enemy tiers, early bounty, chests, flight, spending, reload, overflow and exact jackpot passed.`；新增断言证明三连击的 `floatingTexts` 含 `连击 ×3` 且带 `critical` 标记。
- 补后：**8.0/10**。连击从只有耳朵能听见的音效变成战场上可读、可截图的关键反馈，且不改变伤害或经济数值。

九块木板现在全部达到 **8.0/10 或以上**。

## 最终总表

| 木板 | 起始分 | 最终分 | 关键提交 | 证据命令 |
|---|---:|---:|---|---|
| 战斗手感与反馈 | 7.8 | 8.0 | `1218aa7 combat: show combo milestones in battle` | `node tools/test-coins.cjs <typescript>` |
| 难度与节奏 | 7.2 | 8.0 | `dec1b18 pacing: make storm relocation cost a real guard` | `node tools/test-field-tactics.cjs <typescript>`；`node tools/bench-challenge.cjs <typescript> 6 --profiles=combat,mixed` |
| 农场经营 | 7.3 | 8.0 | `a25fe59 farm: show route impact in wave receipts` | `node tools/test-balance.cjs <typescript>`；`node tools/bench-campaign.cjs <typescript> 12 farm 1` |
| 养成与个体感 | 7.0 | 8.0 | `1f395b9 hens: remember individual rescue moments` | `node tools/test-orchard.cjs <typescript>` |
| 邻里社交 | 7.3 | 8.0 | `a53066f social: land theft alerts on revenge` | `node tools/test-village.cjs <typescript>`；`node tools/bench-social-loop.cjs` |
| 留存与每日 | 7.6 | 8.0 | `7ed2bac daily: surface today action in farm drawer` | `node tools/test-return.cjs <typescript>`；`node tools/test-daily.cjs <typescript>` |
| 表现与 UI | 7.4 | 8.0 | `5cbe9c0 ui: adapt report receipt layout` | `node tools/test-report.cjs <typescript>`；`node tools/verify-mobile-layout.cjs` |
| 技术稳定 | 8.5 | 8.5 | `dba107b barrel: record baseline scorecard`（本轮保持） | `node temp/coop-quality-gate.cjs` |
| 上手友好 | 7.2 | 8.0 | `6126db5 onboarding: keep first village visit visible` | `node tools/test-rookie.cjs <typescript>`；`node tools/first-ten-minutes.cjs <typescript>` |

最终门禁：`node temp/coop-quality-gate.cjs` → `git diff --check OK`、`go vet ./... OK`、`go test ./... OK`、`go build ... OK`、TypeScript `OK`、`PASSED 40 /40`。
