# apply_final_fixes.py
import re

# 1. Update Sim.ts
with open('assets/scripts/Sim.ts', 'r', encoding='utf-8') as f:
    sim_content = f.read()

# Add chicks
old_chickens = """        // 初始化2只母鸡
        this.chickens = [];
        for (let i = 0; i < CONFIG.INIT_ADULT_CHICKENS; i++) {
            this.addChicken('adult');
        }"""

new_chickens = """        // 初始化2只母鸡
        this.chickens = [];
        for (let i = 0; i < CONFIG.INIT_ADULT_CHICKENS; i++) {
            this.addChicken('adult');
        }

        // 初始赠送2只黄色小鸡（可直接卖12G/只换24G，或等长大产蛋）
        for (let i = 0; i < (CONFIG.INIT_CHICKS || 2); i++) {
            this.addChicken('chick');
        }"""

if old_chickens in sim_content:
    sim_content = sim_content.replace(old_chickens, new_chickens, 1)
    print("Sim.ts: Added chicks in init()")

old_gift = "this.addFloatText('🎁 开局大礼包: 80G + 6鲜蛋 + 3门防守装备已就位!', 0, 85, '#4ade80', 20);"
new_gift = "this.addFloatText('🎁 开局大礼包: 80G + 6鲜蛋 + 2只小鸡 + 3门防守装备已就位!', 0, 85, '#4ade80', 20);"
if old_gift in sim_content:
    sim_content = sim_content.replace(old_gift, new_gift, 1)
    print("Sim.ts: Updated starter gift text")

old_overlap = """        // 防叠处理：如果已有飘字位置过近，自动将新飘字垂直往上推开并随机横向微抖，避免文字重叠成暗红块
        for (const ft of this.floatingTexts) {
            if (Math.abs(ft.x - targetX) < 80 && Math.abs(ft.y - targetY) < 22) {
                targetY = Math.max(targetY, ft.y + 24);
                targetX += rnd(-12, 12);
            }
        }"""

new_overlap = """        // 防叠处理：向上推开避让，只要与任何存活飘字距离过近 (|dx| < 90 且 |dy| < 24)，就推至该飘字上方并微抖横坐标
        let shifted = true;
        let passes = 0;
        while (shifted && passes < 6) {
            shifted = false;
            passes++;
            for (const ft of this.floatingTexts) {
                if (Math.abs(ft.x - targetX) < 90 && Math.abs(ft.y - targetY) < 24) {
                    targetY = ft.y + 25;
                    targetX += rnd(-15, 15);
                    shifted = true;
                }
            }
        }"""

if old_overlap in sim_content:
    sim_content = sim_content.replace(old_overlap, new_overlap, 1)
    print("Sim.ts: Enhanced anti-overlap logic in addFloatText")

with open('assets/scripts/Sim.ts', 'w', encoding='utf-8') as f:
    f.write(sim_content)

# 2. Update Hud.ts
with open('assets/scripts/Hud.ts', 'r', encoding='utf-8') as f:
    hud_content = f.read()

old_wave_btn = "'⚔️ 迎敌 (+5G)'"
new_wave_btn = "'⚔️ 迎敌 (+10G)'"
if old_wave_btn in hud_content:
    hud_content = hud_content.replace(old_wave_btn, new_wave_btn, 1)
    print("Hud.ts: Updated NextWaveBtn label to (+10G)")

with open('assets/scripts/Hud.ts', 'w', encoding='utf-8') as f:
    f.write(hud_content)

# 3. Update Game.ts
with open('assets/scripts/Game.ts', 'r', encoding='utf-8') as f:
    game_content = f.read()

old_free_place = """        } else if (this.panels.activeBuildType) {
            // 自由建造模式：直接在玩家点击的草地位置部署装备！
            const ok = this.sim.placeTower(localPos.x, localPos.y, this.panels.activeBuildType);
            if (ok) {
                this.panels.refreshTabUI();
            }
        }"""

new_free_place = """        } else if (this.panels.activeTab === 'defense' && this.panels.activeBuildType) {
            // 自由建造模式：只有在【防御装备工坊】Tab下，直接在玩家点击的草地位置部署装备！
            const ok = this.sim.placeTower(localPos.x, localPos.y, this.panels.activeBuildType);
            if (ok) {
                this.panels.refreshTabUI();
            }
        }"""

if old_free_place in game_content:
    game_content = game_content.replace(old_free_place, new_free_place, 1)
    print("Game.ts: Updated onTouchStart condition for activeTab === 'defense'")

with open('assets/scripts/Game.ts', 'w', encoding='utf-8') as f:
    f.write(game_content)

print("All fixes applied successfully!")
