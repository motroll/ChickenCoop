# 木桶评分卡

评估基线：2026-12-21。评分只采用 `tools/test-*.cjs`、`tools/bench-*.cjs` 的实跑输出，或源码中的具体分支/常量；本卡不把最近改动自动视为加分。仓库：`E:/AIGame/ChickenCoop`。

| 木板 | 分数 | 证据（文件:行号 或 命令+关键输出行） | 到 8 分还差什么（一句可验证的话） |
|---|---:|---|---|
| 战斗手感 | 7.8 | `node tools/test-coins.cjs <typescript>` → `Coins: enemy tiers, early bounty, chests, flight, spending, reload, overflow and exact jackpot passed.`；`assets/scripts/Sim.ts:2347-2350` 在 3/5/10 连击节点同时播放连击音效并生成“连击 ×N”飘字；`assets/scripts/Sim.ts:2436-2440` 对暴击使用金色大号伤害字。 | 需要一条 bench 在同一波同时记录普通命中、暴击、金币飞行三类反馈，并证明高密度击杀时反馈不丢失。 |
| 难度与节奏 | 7.2 | `node tools/bench-challenge.cjs <typescript> 24 --profiles=combat,mixed,laser,farm` → 主线 combat/mixed `cleared:24, failed:0`，laser `cleared:5, failed:19`；守夜 combat `cleared:24, below60:4`，无响应 `cleared:15, failed:9`；`assets/scripts/FieldTactics.ts:30,103-115,154-169` 定义风暴预警、目标锁定、移塔解除与拥挤拆台。 | 主线必须至少有一处可由玩家响应止损的可复现机制，并用响应/不响应两组 bench 证明胜率或掉血显著分叉。 |
| 农场经营 | 7.5 | `node tools/bench-campaign.cjs <typescript> 12 mixed 1` → `cleared:12/12`、`means.farm:140`、`means.hp:1842.3`；`node tools/bench-campaign.cjs <typescript> 12 farm 1` → `cleared:12/12`、`means.farm:1760`、`means.hp:1874.1`；`assets/scripts/Sim.ts:382-399` 仅在 `farm.path===2` 给育雏伤害/攻速加成，并把路线摘要写入 HUD/结算。 | 需要同一装备、同一阵型下路线 A/B 的通关率或最终鸡舍余量出现可重复分叉，而不是只证明产出不同。 |
| 宠物养成 | 7.4 | `node tools/test-orchard.cjs <typescript>` → `Orchard: ... personalities, shield, individual rescue history, report attribution and roster memory passed.`；`assets/scripts/Sim.ts:2519-2534` 将实际挡伤鸡写入 `history.saves` 与 `reports.current.helper/assists`；`assets/scripts/BattleReport.ts:54-56` 输出“鸡群援护 N 次 · 最近一次来自…”。 | 还需让个体历史至少在一场完整战斗结算和名册首屏都能直接回看，并用重放断言证明记录顺序稳定。 |
| 邻里社交 | 7.4 | `node tools/bench-social-loop.cjs 1000` → `playerSteals.rate:1`、`playerGetsStolen.rate:0.939`、`playerRevenge.conditionalRate:1`；`assets/scripts/Album.ts:32` 在被偷后把落地页切到足迹页，`assets/scripts/VillageMap.ts:380` 提供“追踪反击”入口。 | 需要首日把主动偷鸡与被偷错开，并用真实或模拟时序证明提示能把玩家带到反击入口，而不是只证明条件成功率。 |
| 长线留存 | 7.5 | `node tools/bench-return-path.cjs` → 第 2 天“守住 5 波 · 领第一份契约”、第 3 天“偷鸡 → 被偷 → 追踪反击”、第 7 天“领取丰收节”；`node tools/bench-festival.cjs` → 丰收节目标 5 的达标率 `82.01%`；`assets/scripts/Daily.ts:105-106` 只在未领取时显示第 7 天领取目标。 | 需要把七天路径的“每天一个主行动”和重复进入/重复点击不重复发奖做成自动化断言，并持续通过回归。 |
| 表现与 UI | 7.4 | `node tools/verify-mobile-layout.cjs` → portrait `scale:0.428489,width:308.51,height:548.47`，landscape `scale:0.966666,width:1237.33,height:696`；`assets/scripts/UIKit.ts:12-55` 集中定义字号、颜色、圆角和三色按钮 token；`assets/scripts/ReportView.ts:10-19,116-121` 对长标题/双行收据切换布局。 | 需要给主要弹窗补自动化越界断言，至少覆盖长标题、状态文字和按钮在竖屏下不裁切。 |
| 技术完成度 | 8.0 | `node temp/coop-quality-gate.cjs` → `git diff --check OK`、`go vet ./... OK`、`go test ./... OK`、`go build ... OK`、`PASSED 40 /40`；但 `village/main.go:260` 仍执行 `user.merge(*req.Progress)`，客户端整包进度可被服务端直接合并。 | 将 `village/main.go:260` 的进度写入改为服务端按操作裁决，并为伪造/越权/重复结算补 Go 测试后，才有依据升到 8.5。 |
| 上手友好 | 7.2 → 8.0 | `node tools/first-ten-minutes.cjs <typescript>` → `新系统数量：6 · 0–2分钟：1 · 每分钟上限：1`，签到 `10.0 分钟`、任务 `3.0 分钟`、赛季 `11.0 分钟`；`node tools/test-rookie.cjs <typescript>` → staged opening、老存档迁移与入口节点断言通过；全量门禁 → `PASSED 40 /40`、TypeScript/Go/diff check 全 OK。 | 已满足“0–2 分钟只有塔防、每分钟最多一个系统、签到不早于 10 分钟、未解锁入口不创建、解锁间隔显示下一步预告”；后续只需真人试玩校准文字是否易懂。 |

## 方法说明

- “战斗手感”和“难度与节奏”分开计分：前者看命中、连击、金币与战报反馈，后者看玩家是否被波次压力逼出决策。
- 农场经营按 7.5 计分：路线收益已经可见且有产出差异，但当前 bench 还没有证明路线选择改变同局战斗结果。
- 邻里社交按 7.4 计分：三步闭环的模拟成功率高，但首日时序和互动深度仍有限。
- 技术完成度按 8.0 计分：竞技场与账本有服务端校验，主农场进度仍存在客户端整包 merge，因此不按“全服务端权威”计分。
- 未跟踪文件 `village/village.exe~` 保留，不纳入本次提交。