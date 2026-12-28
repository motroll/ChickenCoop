const fs=require('fs');
function patch(file,repls){let s=fs.readFileSync(file,'utf8');for(const [a,b] of repls)s=s.replace(a,b);fs.writeFileSync(file,s)}
patch('assets/scripts/PrefabUI.ts',[["'Adventure', 'Life'","'Adventure', 'Life', 'Report', 'Pass', 'Legacy', 'Sneak', 'VillageMap'"]]);
patch('assets/scripts/ReportView.ts',[
 ["const n=this.node=board(parent,art,'BossChest','oak',0,0,1120,672);", "const root=PrefabUI.mount(parent,'Report',1280,720); const n=board(root,art,'BossChest','oak',0,0,1120,672); this.node=root;"],
 ["uiNode('ReportInk',n).addComponent(Graphics)", "uiPart(n,'ReportInk',Graphics)"],
 ["uiNode('DamageBars',n).addComponent(Graphics)", "uiPart(n,'DamageBars',Graphics)"],
 ["const card=this.card=uiNode('ShareCard',n,420,600);\n        card.addComponent(BlockInputEvents);", "const card=this.card=uiChild(n,'ShareCard');"],
 ["const paper=card.addComponent(Graphics);", "const paper=uiPart(card,'',Graphics);"],
 ["uiNode('CardBars',card).addComponent(Graphics)", "uiPart(card,'CardBars',Graphics)"],
 ["import { BlockInputEvents, Graphics, Label, Node, Sprite, UITransform } from 'cc';", "import { Graphics, Label, Node, Sprite, UITransform } from 'cc';"],
 ["import { UIButton, gameButton, gameLabel, uiNode, UI, TypeSize, shortText, panelStyle } from './UIKit';", "import { UIButton, gameButton, gameLabel, uiNode, UI, TypeSize, shortText, panelStyle } from './UIKit';\nimport { uiChild, uiPart } from './PrefabUI';"]
]);
patch('assets/scripts/LegacyView.ts',[
 ["import { Label, Node } from 'cc';", "import { Label, Node } from 'cc';\nimport { PrefabUI } from './PrefabUI';"],
 ["const panel=this.node=board(parent,art,'LegacyBoard','oak',0,0,936,640);", "const root=PrefabUI.mount(parent,'Legacy',1280,720); const panel=board(root,art,'LegacyBoard','oak',0,0,936,640); this.node=root;"],
]);
patch('assets/scripts/PassView.ts',[
 ["import { Graphics, Label, Node, Sprite, UITransform } from 'cc';", "import { Graphics, Label, Node, Sprite, UITransform } from 'cc';\nimport { PrefabUI, uiPart } from './PrefabUI';"],
 ["constructor(n:Node,private s:Sim", "constructor(n:Node,private s:Sim"],
 ["        const text=(x:number,y:number,size=15", "        n=PrefabUI.mount(n,'Pass',936,640).getChildByName('PassBoard')!;\n        const text=(x:number,y:number,size=15"],
 ["this.bar=uiNode('RankProgress',n).addComponent(Graphics)", "this.bar=uiPart(n,'RankProgress',Graphics)"],
 ["const road=uiNode('Road',this.track).addComponent(Graphics)", "const road=uiPart(this.track,'Road',Graphics)"],
 ["const pin=uiNode('Pin',row).addComponent(Graphics)", "const pin=uiPart(row,'Pin',Graphics)"],
 ["const bar=uiNode('TaskMeter',this.jobs).addComponent(Graphics)", "const bar=uiPart(this.jobs,`TaskMeter_${this.counters.length}`,Graphics)"],
]);
patch('assets/scripts/MarketArt.ts',[["const g=n.addComponent(Graphics);g.fillColor=hexColor(base);", "const g=n.getComponent(Graphics) || n.addComponent(Graphics);g.fillColor=hexColor(base);"]]);
patch('assets/scripts/SneakView.ts',[
 ["import { PrefabUI } from './PrefabUI';", "import { PrefabUI, uiChild, uiPart } from './PrefabUI';"],
 ["import { UIButton, uiButton, uiLabel, uiNode } from './UIKit';", "import { UIButton, uiButton, uiLabel } from './UIKit';"],
 ["const n=this.root=PrefabUI.mount(parent,'Sneak',1280,720); n.name='NightRun';n.active=false;n.addComponent(BlockInputEvents);\n        const bg=n.addComponent(Graphics);", "const n=this.root=PrefabUI.mount(parent,'Sneak',1280,720); n.name='NightRun';n.active=false;\n        const bg=uiPart(n,'NightBackground',Graphics);"],
 ["this.floor=uiNode('Estate',n).addComponent(Graphics);", "this.floor=uiPart(n,'Estate',Graphics);"],
 ["this.fx=uiNode('Searchlight',n).addComponent(Graphics);", "this.fx=uiPart(n,'Searchlight',Graphics);"],
 ["const collar=uiNode('WatchdogCollar',this.dog.node).addComponent(Graphics);", "const collar=uiPart(this.dog.node,'WatchdogCollar',Graphics);"],
 ["const mask=uiNode('Bandit',this.runner.node).addComponent(Graphics);", "const mask=uiPart(this.runner.node,'Bandit',Graphics);"],
 ["const frame=uiNode('NightFrame',n).addComponent(Graphics);", "const frame=uiPart(n,'NightFrame',Graphics);"],
 ["const field=uiNode('SneakField',n,1170,516);", "const field=uiChild(n,'SneakField');"],
 ["if(!this.meter)this.meter=uiNode('Suspicion',this.root).addComponent(Graphics);", "if(!this.meter)this.meter=uiPart(this.root,'Suspicion',Graphics);"],
]);
patch('assets/scripts/VillageMap.ts',[
 ["import { PrefabUI } from './PrefabUI';", "import { PrefabUI, uiChild, uiPart } from './PrefabUI';"],
 ["import { reveal, UIButton, uiButton, uiLabel, uiNode } from './UIKit';", "import { reveal, UIButton, uiButton, uiLabel, uiNode } from './UIKit';"],
 ["const root=this.root=PrefabUI.mount(parent,'VillageMap',1280,720);root.active=false;root.addComponent(BlockInputEvents);\n        const g=root.addComponent(Graphics);", "const root=this.root=PrefabUI.mount(parent,'VillageMap',1280,720);root.active=false;\n        const g=uiPart(root,'Scrim',Graphics);"],
 ["this.terrain=uiNode('Valley',root,1280,720);", "this.terrain=uiChild(root,'Valley');"],
 ["const field=uiNode('MapField',root,1280,550);", "const field=uiChild(root,'MapField');"],
 ["this.visit=uiNode('VisitManor',root,1280,570);this.visit.addComponent(BlockInputEvents);\n        const vg=this.visit.addComponent(Graphics);", "this.visit=uiChild(root,'VisitManor');\n        const vg=uiPart(this.visit,'',Graphics);"],
 ["this.garden=uiNode('VisitDecor',this.visit,908,511).addComponent(Graphics);", "this.garden=uiPart(this.visit,'VisitDecor',Graphics);"],
 ["this.regalia=uiNode('ChampionCrest',this.visit);this.regalia.setPosition(-231,100);\n        crown(this.regalia.addComponent(Graphics),0,0,1.15);", "this.regalia=uiChild(this.visit,'ChampionCrest');this.regalia.setPosition(-231,100);\n        crown(uiPart(this.regalia,'',Graphics),0,0,1.15);"],
 ["const ribbon=uiNode('NeighborRibbon',this.visit,826,74);", "const ribbon=uiChild(this.visit,'NeighborRibbon');"],
 ["panel(ribbon.addComponent(Graphics),-413,-37,826,74,'#433226');", "panel(uiPart(ribbon,'',Graphics),-413,-37,826,74,'#433226');"],
 ["const file=this.caseFile=uiNode('Incident',this.visit,822,84);", "const file=this.caseFile=uiChild(this.visit,'Incident');"],
 ["panel(file.addComponent(Graphics),-411,-42,822,84,'#3d3027');", "panel(uiPart(file,'',Graphics),-411,-42,822,84,'#3d3027');"],
 ["const chrome=uiNode('MapChrome',root).addComponent(Graphics);", "const chrome=uiPart(root,'MapChrome',Graphics);"],
 ["this.controls=uiNode('CompassBar',root);", "this.controls=uiChild(root,'CompassBar');"],
 ["const n=this.hall=uiNode('FestivalHall',this.root,1280,720);n.active=false;n.addComponent(BlockInputEvents);\n        const g=n.addComponent(Graphics);", "const n=this.hall=uiChild(this.root,'FestivalHall');n.active=false;\n        const g=uiPart(n,'',Graphics);"],
 ["this.meter=uiNode('HarvestMeter',n).addComponent(Graphics);", "this.meter=uiPart(n,'HarvestMeter',Graphics);"],
]);
