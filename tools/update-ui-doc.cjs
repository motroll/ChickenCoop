const fs=require('fs');const p='docs/ui-prefab-migration.md';let s=fs.readFileSync(p,'utf8');const marker="| `Adventure.prefab` | `AdventureBoard`、7 个 `GuidePage`、技能页、远行地图、变异图鉴、村庄委托、我的小院、四季敌情 | 技能冷却、章节解锁、变异进度、委托数据和季节状态由运行时更新；手册页签、页面底板、图标槽、任务按钮和场景槽可在 Creator 编辑 |";const add=`${marker}
| \`Report.prefab\` | \`BossChest\`、伤害条、三项输出、\`ShareCard\` | 战报数据、排序、动态伤害条、分享内容和按钮回调由运行时更新；固定面板、标题、统计槽、按钮和分享卡片可在 Creator 编辑 |
| \`Pass.prefab\` | \`PassBoard\`、\`track/Tier_0…6\`、\`PassJobs\`、奖励按钮 | 赛季积分、奖励图标、任务进度和解锁状态由运行时更新；赛季页签、奖励轨道、任务槽和操作按钮可在 Creator 编辑 |
| \`Legacy.prefab\` | \`LegacyBoard\`、三条传承路线、确认层 | 当前代数、声望、传承效果和确认状态由运行时更新；路线卡、说明文字、底板和确认按钮可在 Creator 编辑 |
| \`Sneak.prefab\` | 夜间底板、搜索场地、警戒槽、角色与固定操作栏 | 搜索灯、警戒度、角色运动、路线回放和实时提示由运行时更新；夜景底板、角色槽、顶部信息栏和返回按钮可在 Creator 编辑 |
| \`VillageMap.prefab\` | 地图地形、庄园参观页、邻里栏、地图控制栏、丰收节 | 地图实体、邻居数据、排行、节日进度和动态装饰由运行时更新；地图层、参观信息栏、控制按钮、丰收节面板和槽位可在 Creator 编辑 |`;
s=s.replace(marker,add);s=s.replace("**仍需迁移**：`Legacy`、`Life`、`Pass`、`Report`、`Sneak`、`VillageMap`。`Album`、`Arena`、`Adventure`、`Workshop` 已完成 Prefab 绑定。", "**Prefab 绑定已完成**：`Login`、`Daily`、`Coin`、`World`、`Board`、`Hud`、`Cockfight`、`Panels`、`Growth`、`Workshop`、`Album`、`Shortcuts`、`Errand`、`Atlas`、`Estate`、`Arena`、`Adventure`、`Life`、`Report`、`Pass`、`Legacy`、`Sneak`、`VillageMap`。后续只需在 Creator 中继续细化视觉资源和间距，不再为固定布局回到运行时代码。`Node.prefab` 是基础空节点，不是界面。")
fs.writeFileSync(p,s)
