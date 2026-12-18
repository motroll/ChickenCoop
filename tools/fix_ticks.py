import sys
sys.stdout.reconfigure(encoding='utf-8')

# Fix Utils.ts
with open("assets/scripts/Utils.ts", "r", encoding="utf-8") as f:
    u = f.read()

u = u.replace("return ${m}:;", "return `${m}:${remS < 10 ? '0' : ''}${remS}`;")
with open("assets/scripts/Utils.ts", "w", encoding="utf-8") as f:
    f.write(u)
print("Utils.ts fixed")

# Fix Sim.ts
with open("assets/scripts/Sim.ts", "r", encoding="utf-8") as f:
    s = f.read()

s = s.replace("this.addFloatText(+G 卖蛋, rnd(-15, 15), 70 + rnd(-6, 6), '#facc15', 15);",
              "this.addFloatText(`+${CONFIG.EGG_PRICE}G 卖蛋`, rnd(-15, 15), 70 + rnd(-6, 6), '#facc15', 15);")
s = s.replace("this.addFloatText(+G 卖出个蛋, rnd(-15, 15), 70, '#facc15', 18);",
              "this.addFloatText(`+${total}G 卖出${toSell.length}个蛋`, rnd(-15, 15), 70, '#facc15', 18);")
s = s.replace("this.addFloatText(${count}颗蛋已入孵!, 0, 80, '#60a5fa', 16);",
              "this.addFloatText(`${count}颗蛋已入孵!`, 0, 80, '#60a5fa', 16);")
s = s.replace("this.addFloatText(+G 卖出只小鸡, rnd(-15, 15), 70, '#4ade80', 18);",
              "this.addFloatText(`+${total}G 卖出${chicks.length}只小鸡`, rnd(-15, 15), 70, '#4ade80', 18);")
s = s.replace("this.addFloatText(+G 卖出大鸡, rnd(-15, 15), 70, '#22c55e', 18);",
              "this.addFloatText(`+${CONFIG.ADULT_PRICE}G 卖出大鸡`, rnd(-15, 15), 70, '#22c55e', 18);")
s = s.replace("this.addFloatText(🔥 升级: !, 0, 90, '#a855f7', 20);",
              "this.addFloatText(`🔥 升级: ${nextInc.name}!`, 0, 90, '#a855f7', 20);")
s = s.replace("this.addFloatText(金币不足需要 G!, x, y + 25, '#ef4444', 16);",
              "this.addFloatText(`金币不足需要 ${def.cost}G!`, x, y + 25, '#ef4444', 16);")
s = s.replace("this.addFloatText(🔨 部署: !, x, y + 30, '#38bdf8', 16);",
              "this.addFloatText(`🔨 部署: ${def.name}!`, x, y + 30, '#38bdf8', 16);")
s = s.replace("this.addFloatText(⭐ 升级 Lv.!, tower.x, tower.y + 30, '#f59e0b', 18);",
              "this.addFloatText(`⭐ 升级 Lv.${tower.level}!`, tower.x, tower.y + 30, '#f59e0b', 18);")
s = s.replace("this.addFloatText(+G 拆除回收, tower.x, tower.y + 30, '#94a3b8', 16);",
              "this.addFloatText(`+${refund}G 拆除回收`, tower.x, tower.y + 30, '#94a3b8', 16);")
s = s.replace("this.addFloatText(🎉 击退黄鼠狼与老鹰! +G, 0, 100, '#4ade80', 22);",
              "this.addFloatText(`🎉 击退黄鼠狼与老鹰! +${bonus}G`, 0, 100, '#4ade80', 22);")
s = s.replace("this.addFloatText(-, enemy.x + jx, enemy.y + 16 + jy, '#ef4444', 14);",
              "this.addFloatText(`-${dmg}`, enemy.x + jx, enemy.y + 16 + jy, '#ef4444', 14);")
s = s.replace("this.addFloatText(+G, enemy.x, enemy.y + 26, '#fbbf24', 16);",
              "this.addFloatText(`+${enemy.goldReward}G`, enemy.x, enemy.y + 26, '#fbbf24', 16);")
s = s.replace("this.addFloatText(鸡舍受创 -!, CONFIG.COOP_POS.x + jx, CONFIG.COOP_POS.y + 65 + jy, '#ef4444', 18);",
              "this.addFloatText(`鸡舍受创 -${amount}!`, CONFIG.COOP_POS.x + jx, CONFIG.COOP_POS.y + 65 + jy, '#ef4444', 18);")

with open("assets/scripts/Sim.ts", "w", encoding="utf-8") as f:
    f.write(s)
print("Sim.ts fixed")
