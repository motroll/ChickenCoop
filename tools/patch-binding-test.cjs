const fs=require('fs');const p='tools/test-prefab-bindings.cjs';let s=fs.readFileSync(p,'utf8');const needle="    const {LoginView}=load('./LoginView');";const add=`    const report=PrefabUI.mount(root,'Report');
    assert.ok(report.getChildByPath('BossChest/ClaimChest').getComponent(load('cc').Button));
    assert.ok(report.getChildByPath('BossChest/ShareCard/CardCopy').getComponent(load('cc').Button));
    const pass=PrefabUI.mount(root,'Pass');
    assert.ok(pass.getChildByPath('PassBoard/track/Tier_6/Pin').getComponent(load('cc').Graphics));
    assert.ok(pass.getChildByPath('PassBoard/PassCollect').getComponent(load('cc').Button));
    const legacy=PrefabUI.mount(root,'Legacy');
    assert.ok(legacy.getChildByPath('LegacyBoard/Path_1').getComponent(load('cc').Button));
    assert.ok(legacy.getChildByPath('LegacyBoard/LegacyConfirm').getComponent(load('cc').Button));
    const sneak=PrefabUI.mount(root,'Sneak');
    for (const name of ['Estate','Searchlight','NightFrame','SneakField','Suspicion']) assert.ok(sneak.getChildByName(name));
    const village=PrefabUI.mount(root,'VillageMap');
    for (const name of ['Valley','MapField','VisitManor','MapChrome','CompassBar','FestivalHall']) assert.ok(village.getChildByName(name));
    assert.ok(village.getChildByPath('Map_Confirm').getComponent(load('cc').Button));
`;
if(!s.includes("const report=PrefabUI.mount(root,'Report')"))s=s.replace(needle,add+needle);s=s.replace("Prefab bindings: Growth, Panels mount, Login, Coin pool, World, Weather, Board, Hud and Cockfight passed","Prefab bindings: 23 authored layouts, Growth, Panels mount, Login, Coin pool, World, Weather, Board, Hud and Cockfight passed");fs.writeFileSync(p,s)
