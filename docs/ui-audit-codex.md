# 鸡窝界面审查 — Codex 修复交接单

审查时间：2026-12-28  
审查方式：Cocos 3.8.8 本地预览 + 无头浏览器实际渲染截图 + 运行场景树检查。  
本次只做审查，**未修改游戏源码、预制体或发布构建**。

## 给 Codex 的任务

修复 `LifeView` 运行时重复挂载页面导致的控件重影。只改必要位置，不要重做 Life 预制体，不要顺手调整其他界面风格。修完后按本文验收项逐项检查。

---

## P0：生活页控件重复挂载，文字和按钮叠成两套

### 复现路径

1. 进入游戏，农场等级达到 `FRIENDS`。
2. 打开「成长 → 鸡群伙伴」。
3. 观察陪伴按钮、属性文本和翻页按钮。
4. 切到「农场繁荣」「护卫队长」，问题同样存在。

### 实际现象

- 三个陪伴按钮显示为「操作 / 操作 / 撒把小米」，正确文案应为「轻轻摸头 / 陪它巡窝 / 撒把小米」。
- 属性区出现重复文本压在同一条进度条上。
- 翻页按钮出现「操作 / 操作 / —」等重复或占位文字。
- 「农场繁荣」页的说明文字与进度条重叠。
- 「护卫队长」页底部多个按钮显示「操作」。

证据截图：

- `outputs/ui-audit-life-pages/life-page-0.png`
- `outputs/ui-audit-life-pages/life-page-1.png`
- `outputs/ui-audit-life-pages/life-page-2.png`
- 标注图：`outputs/ui-life-duplicate-annotated.png`

### 根因

`assets/resources/prefabs/ui/Life.prefab` 的真实层级是：

```text
Life
├─ Scrim
├─ LifeBook
│  ├─ LifeTab_0..2
│  ├─ LifePage_0
│  ├─ LifePage_1
│  └─ LifePage_2
├─ Label
└─ LifeBack
```

但 `assets/scripts/LifeView.ts:47-56` 把 `LifeBook` 丢弃，改为直接以 `Life` 根节点作为页面父节点：

```ts
const root=PrefabUI.mount(parent,'Life',1280,720);
root.active=false;
const n=this.node=root;
board(root,art,'LifeBook','oak',0,0,936,640);
// ...
this.tabs.push(button(n,'LifeTab_'+i,...));
const p=uiNode('LifePage_'+i,n);
```

运行场景树中因此同时存在：

```text
Life/LifeBook/LifePage_0/Care_0   → 预制体旧控件，文案仍是「操作」
Life/LifePage_0/Care_0           → 运行时新控件，文案正确
```

两套节点坐标基本一致，叠加渲染后就是截图中的重影。

### 建议修改

只调整 `LifeView.ts` 的父节点，不删除预制体节点：

```ts
const root = PrefabUI.mount(parent, 'Life', 1280, 720);
root.active = false;
this.node = root;

const n = board(root, art, 'LifeBook', 'oak', 0, 0, 936, 640);

// LifeTab_*、LifePage_*、Progress_* 等全部继续挂到 n（LifeBook）。
// this.node 仍保留为 root，供 GrowthView 控制整个 LifeOverlay。
```

根级节点仍挂根节点，不能一起改到 `LifeBook`：

```ts
// note 是 Life 根节点下的 Label
this.note = text(root, 0, -181, '', 16, '#65321c');

// LifeBack 是 Life 根节点下的按钮
button(root, 'LifeBack', 327, 253, 152, '返回', () => {
    n.active = false;
    this.exit();
}, blue);
```

### 配套清理

`Life.prefab` 中大量 Label 的默认文案是「操作」或「—」。修复挂载后正常动态绑定会覆盖它们，但建议把已知按钮的默认文案改成真实标签，避免以后绑定回归时再次直接暴露占位文字：

- `LifeTab_0..2`：鸡群伙伴 / 农场繁荣 / 护卫队长
- `Care_0..2`：轻轻摸头 / 陪它巡窝 / 撒把小米
- `LifeStep_*`：‹ / ›
- `LifeJump_*`：前 5 位 / 后 5 位
- `HenDiary`：成长手记
- `RenameHen`：换个小名
- `LifeBreeder`：留作种鸡
- `AppointCaptain`：任命队长

### 验收标准

- [ ] 运行场景中每个 `LifeTab_*`、`LifePage_*`、`Care_*` 只出现一次。
- [ ] `LifePage_*` 的父节点统一为 `Life/LifeBook`。
- [ ] 鸡群页三个按钮文案正确，无「操作」占位文字。
- [ ] 农场繁荣页说明文字不与进度条重叠。
- [ ] 护卫队长页按钮文案正确，无重影。
- [ ] 三个页签可正常切换，返回按钮只关闭生活页，不关闭整个成长遮罩。
- [ ] 关闭后重新进入，不残留旧的页面激活状态。

### 回归测试建议

在 `tools/test-prefab-bindings.cjs` 现有 Life 预制体断言附近，增加一次真实 `LifeView` 实例化断言，而不是只检查预制体路径：

```js
const {LifeView} = load('./LifeView');
const life = new LifeView(lifeRoot, sim, save, art);
// 断言 root.getChildByName('LifePage_0') === null
// 断言 root.getChildByPath('LifeBook/LifePage_0') 存在
// 断言 Care_0/1/2 的 Label.string 分别为正确陪伴文案
```

同时运行：

```text
node tools/test-life.cjs <Cocos TypeScript 路径>
node tools/test-prefab-bindings.cjs <Cocos TypeScript 路径>
```

注意：本次审查时 `test-prefab-bindings.cjs` 在旧 mock 代码第 31 行因 `errand.find('Scrim')` 返回空而失败；这是测试适配器问题，不是本次 UI 缺陷。修复 Life 时不要顺手改这个 mock，除非单独提交测试修复。

---

## 待确认：手机竖屏预览被裁切，不建议直接改分辨率策略

在 390×844 竖屏浏览器预览中，游戏画面按 1280×720 左对齐裁切，右侧内容不可见；运行态读取到 `cc.view.getVisibleSize()` 仍是 `1280×720`，`Game.angle` 仍为 0。

证据：`outputs/ui-audit-mobile/01-farm-portrait.png`

这可能是本地 Cocos 预览容器没有随浏览器 viewport 切换，而非正式构建问题。Codex 应先在正式 Web Mobile 构建或真机确认：

- [ ] 正式构建是否会自动进入 `Game.layoutResponsiveLayers()` 的竖屏分支。
- [ ] 若正式构建正常，不要修改 `settings/v2/packages/project.json` 的 `fitWidth/fitHeight`。
- [ ] 若正式构建同样裁切，再统一处理 Cocos resolution policy 与 `Game.ts:281-290` 的旋转缩放，避免只改一处。

---

## 已检查、未发现明显错位的界面

以下界面已实际截图检查，未发现需要本次 Codex 修改的明确布局缺陷：

- 登录页、农场主界面
- 技能卡册、村庄地图、农场榜、世界首领、农场账本
- 工坊 0–7 页
- 守夜手册 0–6 页
- 斗鸡备战室
- 每日签到
- 庄园建设、农场传承
- 战报正文
- 支线配货

相关截图目录：

- `outputs/ui-audit2/`
- `outputs/ui-audit-force/`
- `outputs/ui-audit-growth/`
- `outputs/ui-audit-extra/`

## 本次范围限制

- 未修改 `assets/` 下任何源码或预制体。
- 未重新构建、未发布。
- 未验证需要真人村庄/网络数据的在线斗鸡与夜袭页面。
- 手机竖屏项仅完成预览层复现，需 Codex 在正式构建中复核。
