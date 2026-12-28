const fs=require('fs');
const p='assets/scripts/VillageMap.ts';let s=fs.readFileSync(p,'utf8');
const reps=[
[/const root=this\.root=PrefabUI\.mount\(parent,'VillageMap',1280,720\);root\.active=false;root\.addComponent\(BlockInputEvents\);\s*const g=root\.addComponent\(Graphics\);/,"const root=this.root=PrefabUI.mount(parent,'VillageMap',1280,720);root.active=false;\n        const g=uiPart(root,'Scrim',Graphics);"],
[/this\.visit=uiNode\('VisitManor',root,1280,570\);this\.visit\.addComponent\(BlockInputEvents\);\s*const vg=this\.visit\.addComponent\(Graphics\);/,"this.visit=uiChild(root,'VisitManor');\n        const vg=uiPart(this.visit,'',Graphics);"],
[/this\.regalia=uiNode\('ChampionCrest',this\.visit\);this\.regalia\.setPosition\(-231,100\);\s*crown\(this\.regalia\.addComponent\(Graphics\),0,0,1\.15\);/,"this.regalia=uiChild(this.visit,'ChampionCrest');this.regalia.setPosition(-231,100);\n        crown(uiPart(this.regalia,'',Graphics),0,0,1.15);"],
[/const ribbon=uiNode\('NeighborRibbon',this\.visit,826,74\);/,"const ribbon=uiChild(this.visit,'NeighborRibbon');"],
[/panel\(ribbon\.addComponent\(Graphics\),-413,-37,826,74,'#433226'\);/,"panel(uiPart(ribbon,'',Graphics),-413,-37,826,74,'#433226');"],
[/const file=this\.caseFile=uiNode\('Incident',this\.visit,822,84\);/,"const file=this.caseFile=uiChild(this.visit,'Incident');"],
[/panel\(file\.addComponent\(Graphics\),-411,-42,822,84,'#3d3027'\);/,"panel(uiPart(file,'',Graphics),-411,-42,822,84,'#3d3027');"],
[/const chrome=uiNode\('MapChrome',root\)\.addComponent\(Graphics\);/,"const chrome=uiPart(root,'MapChrome',Graphics);"],
[/this\.controls=uiNode\('CompassBar',root\);/,"this.controls=uiChild(root,'CompassBar');"],
[/const n=this\.hall=uiNode\('FestivalHall',this\.root,1280,720\);n\.active=false;n\.addComponent\(BlockInputEvents\);\s*const g=n\.addComponent\(Graphics\);/,"const n=this.hall=uiChild(this.root,'FestivalHall');n.active=false;\n        const g=uiPart(n,'',Graphics);"],
[/this\.meter=uiNode\('HarvestMeter',n\)\.addComponent\(Graphics\);/,"this.meter=uiPart(n,'HarvestMeter',Graphics);"],
];for(const [a,b] of reps)s=s.replace(a,b);fs.writeFileSync(p,s);
const q='assets/scripts/SneakView.ts';s=fs.readFileSync(q,'utf8');const reps2=[
[/const n=this\.root=PrefabUI\.mount\(parent,'Sneak',1280,720\); n\.name='NightRun';n\.active=false;n\.addComponent\(BlockInputEvents\);\s*const bg=n\.addComponent\(Graphics\);/,"const n=this.root=PrefabUI.mount(parent,'Sneak',1280,720); n.name='NightRun';n.active=false;\n        const bg=uiPart(n,'NightBackground',Graphics);"],
[/this\.floor=uiNode\('Estate',n\)\.addComponent\(Graphics\);/,"this.floor=uiPart(n,'Estate',Graphics);"],
[/this\.fx=uiNode\('Searchlight',n\)\.addComponent\(Graphics\);/,"this.fx=uiPart(n,'Searchlight',Graphics);"],
[/const collar=uiNode\('WatchdogCollar',this\.dog\.node\)\.addComponent\(Graphics\);/,"const collar=uiPart(this.dog.node,'WatchdogCollar',Graphics);"],
[/const mask=uiNode\('Bandit',this\.runner\.node\)\.addComponent\(Graphics\);/,"const mask=uiPart(this.runner.node,'Bandit',Graphics);"],
[/const frame=uiNode\('NightFrame',n\)\.addComponent\(Graphics\);/,"const frame=uiPart(n,'NightFrame',Graphics);"],
[/const field=uiNode\('SneakField',n,1170,516\);/,"const field=uiChild(n,'SneakField');"],
[/if\(!this\.meter\)this\.meter=uiNode\('Suspicion',this\.root\)\.addComponent\(Graphics\);/,"if(!this.meter)this.meter=uiPart(this.root,'Suspicion',Graphics);"],
];for(const [a,b] of reps2)s=s.replace(a,b);fs.writeFileSync(q,s);
