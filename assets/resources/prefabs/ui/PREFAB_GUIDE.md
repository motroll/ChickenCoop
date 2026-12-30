# UI Prefab 结构

## 完整功能界面（当前目录）

这些 Prefab 是可以直接在 Cocos Creator 中打开、理解和调整的完整页面。它们包含页面底板、标题、主体区域、按钮和返回入口：

- `Adventure.prefab`：冒险契约完整界面
- `Album.prefab`：图鉴完整界面，包含技能卡册、村庄地图、成长足迹、排行榜、世界首领和农场账本
- `Arena.prefab`：斗鸡擂台完整界面
- `Growth.prefab`：成长/农场手记完整界面
- `Estate.prefab`：庄园布置完整界面
- `Panels.prefab`：主场景右侧功能面板
- 其他同级 Prefab 也按“一个功能页面一个 Prefab”维护

## 页面内功能模块（`modules/`）

`modules/` 下的 Prefab 不是独立页面，而是完整页面中需要单独编辑或复用的功能区域。运行时会把它们挂到对应的完整页面里；编辑器中看到内容少是因为它们只负责这一块：

| 模块 Prefab | 所属完整页面 | 负责内容 |
| --- | --- | --- |
| `AdventureBattleSkills` | `Adventure` | 冒险战斗底部技能栏 |
| `AlbumFarmBook` | `Album` | 成长足迹里的养鸡档案/育种记录 |
| `AlbumFarmAccount` | `Album` | 图鉴里的农场账本信息区 |
| `AlbumRaidVista` | `Album` | 世界首领展示卡 |
| `ArenaRosterBook` | `Arena` | 斗鸡装备/参赛鸡选择区 |
| `ArenaDuel` | `Arena` | 斗鸡双方、血条、战斗操作区 |
| `GrowthPerkDraft` | `Growth` | 强化选择卡片区 |
| `GrowthHomecoming` | `Growth` | 结算/回归奖励区 |
| `EstateBoardPanel` | `Estate` | 庄园建设数据面板 |
| `PanelsQuote` | `Panels` | 购买确认弹窗内容 |
| `PanelsEncounterBoard` | `Panels` | 奇遇弹窗内容 |

修改完整页面的整体布局时，请打开同级的完整页面 Prefab；修改页面内某一块的固定布局时，再打开 `modules/` 中对应模块。代码只更新数据、显隐和点击事件，不再负责固定布局。
