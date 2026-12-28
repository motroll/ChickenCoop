# Cocos Creator UI 编辑与迁移

**可编辑源只有 `assets/resources/prefabs/ui/`**。Creator 里从 `assets → resources → prefabs → ui` 打开，运行时 `PrefabUI.preload()` 加载的也是这里。以前的 `assets/prefabs/ui` 是另一套 UUID，编辑它不影响游戏；已核对内容和引用并将重复副本移出 `assets`。不要把它复制回来。`tools/generate-ui-prefabs.cjs` 现在只执行只读审计，不会重写 Prefab 或 `.meta`。

## 可以直接编辑的布局

| 文件 | 主要节点 | 运行时更新 |
| --- | --- | --- |
| `Login.prefab` | `OrchardMorning`、`LoginCard`、`Flock/Bird0…3` | 身份状态、点击、基于原位的啄食动作 |
| `Daily.prefab` | `Board/CheckinSection`、`TaskSection`、`SummarySection` | 签到、补签、任务轮换、领取、倒计时、丰收节 |
| `Cockfight.prefab` | `CockBoard` 下的材料、部位、技能、擂台、战术和底栏 | 装备外观、交锋特效、战报、血条与状态；真人擂台另属 `Arena` |
| `Hud.prefab` | `TopBar/HudBg`、`WaveSign`、`BattleAction`、`SpeedBtn`、`SfxBtn` | 数值、血条、鼓舞、变速、声音开关 |
| `World.prefab` | `WeatherBack`、`HousePivot`、`WorkSite`、战场分层、`TextLayer` | 动态实体、天气切换、战斗绘制与飘字池；鸡舍和道路的碰撞坐标仍属模拟层 |
| `Coin.prefab` | `CoinSprites/Mint`、`CoinAmounts/Amount`、`GoldJackpot` | 按需要复制模板，控制飞行轨迹与金额 |
| `Board.prefab` | `Illustration`、`PanelTopGlow` | 通用面板按调用方尺寸适配、切换材质、绘制底色与高光 |
| `Panels.prefab` | `PanelFrame`、四个页面、`Inspector`、`ConfirmPurchase/Quote`、农场抽屉 | 养鸡、护卫、科技、农场入口、购买弹窗；数值、解锁、动态库存和交互仍由 `Panels.ts` 更新同一批控件 |
| `Growth.prefab` | `FarmJournal`、成长入口；`GrowthPerkDraft`/`GrowthHomecoming` 为独立页面 Prefab | 成长数值、流派选择、结算文案、奖励图和按钮状态；静态底板、标签、按钮、槽位均可在 Creator 编辑 |
| `Errand.prefab` | `ErrandBoard`、`Parcel_0…7`、`ErrandBack`、遮罩层 | 货物图标、配对状态、进度文字与入口可见性；固定卡片、标题、按钮和位置均可在 Creator 编辑 |
| `Atlas.prefab` | `AtlasBoard`、`MapWindow/Pan`、`AtlasCard`、`AtlasRoam`、`ArenaRank/Ladder` | 地图地形、庄园标记、榜单行和漫游鸡群为运行时数据；地图窗口、工具条、庄园卡、榜单和漫游操作按钮可在 Creator 编辑 |
| `Estate.prefab` | `EstateBoard`、`ManorShop`、`ManorField`、图册按钮、四个部件槽、底部操作栏 | 布置数据、费用、预览部件和防守圈由运行时更新；面板框架、标题、按钮、图册槽位与可点击区域可在 Creator 编辑 |
| `Arena.prefab` | `ArenaBoard`、真人榜、战术区；`ArenaRosterBook`/`ArenaDuel` 为独立页面 Prefab | 赛季数据、对手行、参赛鸡、装备/技能选中、血条和回放帧由运行时更新；擂台、名册和回放的固定布局、按钮和占位槽可在 Creator 编辑 |
| `Adventure.prefab` | `AdventureBoard`、`BattleSkills`、7 个 `GuidePage`、技能页、远行地图、变异图鉴、村庄委托、我的小院、四季敌情 | 技能冷却、章节解锁、变异进度、委托数据和季节状态由运行时更新；手册页签、页面底板、图标槽、任务按钮和场景槽可在 Creator 编辑 |
| `Report.prefab` | `BossChest`、伤害条、三项输出、`ShareCard` | 战报数据、排序、动态伤害条、分享内容和按钮回调由运行时更新；固定面板、标题、统计槽、按钮和分享卡片可在 Creator 编辑 |
| `Pass.prefab` | `PassBoard`、`track/Tier_0…6`、`PassJobs`、奖励按钮 | 赛季积分、奖励图标、任务进度和解锁状态由运行时更新；赛季页签、奖励轨道、任务槽和操作按钮可在 Creator 编辑 |
| `Legacy.prefab` | `LegacyBoard`、三条传承路线、确认层 | 当前代数、声望、传承效果和确认状态由运行时更新；路线卡、说明文字、底板和确认按钮可在 Creator 编辑 |
| `Sneak.prefab` | 夜间底板、搜索场地、警戒槽、角色与固定操作栏 | 搜索灯、警戒度、角色运动、路线回放和实时提示由运行时更新；夜景底板、角色槽、顶部信息栏和返回按钮可在 Creator 编辑 |
| `VillageMap.prefab` | 地图地形、庄园参观页、邻里栏、地图控制栏、丰收节 | 地图实体、邻居数据、排行、节日进度和动态装饰由运行时更新；地图层、参观信息栏、控制按钮、丰收节面板和槽位可在 Creator 编辑 |

**Prefab 绑定已完成**：`Login`、`Daily`、`Coin`、`World`、`Board`、`Hud`、`Cockfight`、`Panels`、`Growth`、`Workshop`、`Album`、`Shortcuts`、`Errand`、`Atlas`、`Estate`、`Arena`、`Adventure`、`Life`、`Report`、`Pass`、`Legacy`、`Sneak`、`VillageMap`。后续只需在 Creator 中继续细化视觉资源和间距，不再为固定布局回到运行时代码。`Node.prefab` 是基础空节点，不是界面。这些文件的预览并不等于运行时界面。

## 编辑约定

- 调整位置、尺寸、图片、颜色和字体时保留脚本依赖的节点名称、路径与组件。若修改了路径，同步更新对应的 View。缺失的控件会报出具体路径，不再临时生成第二套控件。
- `Panels.prefab` 的 `PanelFrame` 负责右侧总框；`View_poultry`、`View_defense`、`View_tech`、`View_farm` 是互斥页，`Inspector` 和 `ConfirmPurchase` 是独立层。可以在层级面板临时切换可见性检查，脚本只更新文字、库存、解锁、按钮回调和动态效果，不再用空节点替代页面。
- 状态互斥的节点可在层级面板临时切换可见性检查。例如 `DailyLogin / Signed / MakeupActions`、`Brief2 / Festival`、`CockStart + CockPractice / CockShout` 和 `BattleAction` 下的四种按钮。编辑后恢复默认状态。
- `DailyTile0…6` 对应 `Daily.ts` 的 `STREAK` 顺序，`DailyRow0…3` 的图标按 `CONTRACTS` 原顺序配置。任务文字、奖励及计数由同一条当天契约更新。不要用编辑器里的示例数值修改奖励逻辑。
- 登录、主场景和弹窗使用 1280 × 720 设计尺寸；视口适配和弹窗过渡由 `Game` 统一处理。粒子、实时战况与角色数量由游戏决定。

## 本地验证

```powershell
$env:NODE_PATH=(Resolve-Path .\temp\ts\node_modules).Path
node (Join-Path $env:NODE_PATH 'typescript\bin\tsc') --noEmit -p tools/tsconfig.check.json
node tools/audit-ui-layout.cjs
node tools/test-prefab-bindings.cjs
node tools/test-daily.cjs
node tools/test-cockfight.cjs
```

审计读取 Prefab 的真实父子关系、组件归属、fileId 和 SpriteFrame 子资源，检查迁移布局的静态边界。绑定测试通过轻量适配器读取同一份 Prefab 并触发 View 回调，不代替 Creator 真机渲染或微信授权测试。





## 编辑器中的静态底板

不是所有 Prefab 都需要一张大底框。`Coin`、`Hud`、`World`、`Shortcuts`、`Node` 等功能型/透明层只保留实际需要的槽位和动态特效，不套用统一面板。弹窗和功能页才绑定对应的正式 `board_*` 底板：`Adventure/BattleSkills`、`Panels/EncounterBoard`、`Estate/EstateBoard` 已补齐静态底板与 `Illustration`/`PanelTopGlow` 层级。一个界面里互相独立的弹窗/页面也已拆成独立 Prefab：`AdventureBattleSkills`、`AlbumFarmBook`、`AlbumFarmAccount`、`AlbumRaidVista`、`ArenaRosterBook`、`ArenaDuel`、`GrowthPerkDraft`、`GrowthHomecoming`、`EstateBoardPanel`、`PanelsQuote`、`PanelsEncounterBoard`。主界面运行时只负责把这些 Prefab 组合到对应页面节点，不再把固定布局重新拼出来。`Board.prefab` 仍是动态面板模板，运行时按调用方切换材质，不能把它当成某个具体界面的固定底框。

固定界面底板优先使用 `assets/resources/yard` 中的正式 `board_*` 素材，并通过 Prefab 的 Sprite 槽位绑定；代码只保留动态状态和按页面变化的素材切换。`cc.Graphics` 仅保留给实时血条、进度、特效和确实无法静态化的动态内容。
