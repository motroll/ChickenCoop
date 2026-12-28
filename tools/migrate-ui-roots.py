from pathlib import Path
repls = {
 'AlbumView.ts': [("import { hexColor", "import { PrefabUI } from './PrefabUI';\nimport { hexColor"), ("const mask = this.overlay = uiNode('AlbumOverlay', dialogs, 1280, 720);", "const mask = this.overlay = PrefabUI.mount(dialogs, 'Album', 1280, 720);\n        mask.name = 'AlbumOverlay';")],
 'AtlasView.ts': [("import {", "import { PrefabUI } from './PrefabUI';\nimport {")],
 'CockfightView.ts': [("import {", "import { PrefabUI } from './PrefabUI';\nimport {")],
 'DailyView.ts': [("import { farmIcon }", "import { PrefabUI } from './PrefabUI';\nimport { farmIcon }"), ("this.overlay = uiNode('DailyOverlay', parent, 1280, 720);", "this.overlay = PrefabUI.mount(parent, 'Daily', 1280, 720);\n        this.overlay.name = 'DailyOverlay';")],
 'ErrandView.ts': [("import {", "import { PrefabUI } from './PrefabUI';\nimport {")],
 'GrowthView.ts': [("import {", "import { PrefabUI } from './PrefabUI';\nimport {")],
 'LoginView.ts': [("import {", "import { PrefabUI } from './PrefabUI';\nimport {")],
 'WorkshopView.ts': [("import {", "import { PrefabUI } from './PrefabUI';\nimport {")],
 'WorldView.ts': [("import {", "import { PrefabUI } from './PrefabUI';\nimport {")],
 'ArenaView.ts': [("import {", "import { PrefabUI } from './PrefabUI';\nimport {")],
 'VillageMap.ts': [("import {", "import { PrefabUI } from './PrefabUI';\nimport {")],
 'ManorView.ts': [("import {", "import { PrefabUI } from './PrefabUI';\nimport {")],
 'SneakView.ts': [("import {", "import { PrefabUI } from './PrefabUI';\nimport {")],
 'ReportView.ts': [("import {", "import { PrefabUI } from './PrefabUI';\nimport {")],
}
root_repls = {
 'AlbumView.ts': [("const mask = this.overlay = uiNode('AlbumOverlay', dialogs, 1280, 720);", "const mask = this.overlay = PrefabUI.mount(dialogs, 'Album', 1280, 720);\n        mask.name = 'AlbumOverlay';")],
 'AtlasView.ts': [("this.overlay = uiNode('AtlasOverlay', dialogs, 1280, 720);", "this.overlay = PrefabUI.mount(dialogs, 'Atlas', 1280, 720);\n        this.overlay.name = 'AtlasOverlay';")],
 'CockfightView.ts': [("this.overlay = uiNode('CockOverlay', dialogs, 1280, 720);", "this.overlay = PrefabUI.mount(dialogs, 'Cockfight', 1280, 720);\n        this.overlay.name = 'CockOverlay';")],
 'ErrandView.ts': [("this.overlay = uiNode('ErrandOverlay', dialogs, 1280, 720);", "this.overlay = PrefabUI.mount(dialogs, 'Errand', 1280, 720);\n        this.overlay.name = 'ErrandOverlay';")],
 'GrowthView.ts': [("this.overlay = uiNode('GrowthOverlay', dialogs, 1280, 720);", "this.overlay = PrefabUI.mount(dialogs, 'Growth', 1280, 720);\n        this.overlay.name = 'GrowthOverlay';")],
 'LoginView.ts': [("this.root = uiNode('LoginView', parent, 1280, 720);", "this.root = PrefabUI.mount(parent, 'Login', 1280, 720);\n        this.root.name = 'LoginView';")],
 'WorkshopView.ts': [("this.overlay = uiNode('WorkshopOverlay', dialogs, 1280, 720);", "this.overlay = PrefabUI.mount(dialogs, 'Workshop', 1280, 720);\n        this.overlay.name = 'WorkshopOverlay';")],
 'WorldView.ts': [("this.root = uiNode('WorldView', parent, 1280, 720);", "this.root = PrefabUI.mount(parent, 'World', 1280, 720);\n        this.root.name = 'WorldView';")],
 'ArenaView.ts': [("const n=this.root=uiNode('LiveArena',parent,1280,720);", "const n=this.root=PrefabUI.mount(parent,'Arena',1280,720); n.name='LiveArena';")],
 'VillageMap.ts': [("const root=this.root=uiNode('VillageMap',parent,1280,720);", "const root=this.root=PrefabUI.mount(parent,'VillageMap',1280,720);")],
 'ManorView.ts': [("const root=this.root=uiNode('ManorEditor',parent,1280,720);", "const root=this.root=PrefabUI.mount(parent,'Estate',1280,720); root.name='ManorEditor';")],
 'SneakView.ts': [("const n=this.root=uiNode('NightRun',parent,1280,720);", "const n=this.root=PrefabUI.mount(parent,'Sneak',1280,720); n.name='NightRun';")],
 'ReportView.ts': [("const n=this.root=uiNode('Report',parent,1280,720);", "const n=this.root=PrefabUI.mount(parent,'Report',1280,720); n.name='Report';"), ("const n=this.root=uiNode('BattleReport',parent,1280,720);", "const n=this.root=PrefabUI.mount(parent,'Report',1280,720); n.name='BattleReport';")],
}
for fn, edits in repls.items():
    p=Path('assets/scripts')/fn
    s=p.read_text(encoding='utf-8')
    if "import { PrefabUI } from './PrefabUI';" not in s:
        # insert before first import; preserve BOM-less source
        s="import { PrefabUI } from './PrefabUI';\n"+s
    for a,b in root_repls.get(fn,[]):
        if a in s: s=s.replace(a,b,1)
    p.write_text(s,encoding='utf-8')
