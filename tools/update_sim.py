import sys

with open('assets/scripts/Sim.ts', 'r', encoding='utf-8') as f:
    text = f.read()

text = text.replace(
    "this.addFloatText('🎁 开局大礼包: 60G + 6鲜蛋 + 2门防守装备已就位!', 0, 85, '#4ade80', 20);",
    "this.addFloatText('🎁 开局大礼包: 80G + 6鲜蛋 + 3门防守装备已就位!', 0, 85, '#4ade80', 20);"
)

old_add_float = """    public addFloatText(text: string, x: number, y: number, color = '#ffffff', size = 16): void {
        // 限制最大飘字数量，防止堆积
        if (this.floatingTexts.length > 18) {
            this.floatingTexts.shift();
        }
        this.floatingTexts.push({
            id: this.nextId++,
            text,
            x,
            y,
            color,
            size,
            life: 1.2,
            maxLife: 1.2,
        });
    }"""

new_add_float = """    public addFloatText(text: string, x: number, y: number, color = '#ffffff', size = 16): void {
        let targetX = x;
        let targetY = y;

        // 防叠处理：如果已有飘字位置过近，自动将新飘字垂直往上推开并随机横向微抖，避免文字重叠成暗红块
        for (const ft of this.floatingTexts) {
            if (Math.abs(ft.x - targetX) < 80 && Math.abs(ft.y - targetY) < 22) {
                targetY = Math.max(targetY, ft.y + 24);
                targetX += rnd(-12, 12);
            }
        }

        // 限制最大飘字数量，防止堆积
        if (this.floatingTexts.length > 16) {
            this.floatingTexts.shift();
        }
        this.floatingTexts.push({
            id: this.nextId++,
            text,
            x: targetX,
            y: targetY,
            color,
            size,
            life: 1.3,
            maxLife: 1.3,
        });
    }"""

if old_add_float in text:
    text = text.replace(old_add_float, new_add_float)
    print("Replaced addFloatText successfully!")
else:
    print("old_add_float not found directly, checking...")

with open('assets/scripts/Sim.ts', 'w', encoding='utf-8') as f:
    f.write(text)

print("Updated Sim.ts successfully!")
