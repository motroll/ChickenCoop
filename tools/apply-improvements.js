const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');

// 1. Update Config.ts
const configPath = path.join(root, 'assets', 'scripts', 'Config.ts');
let configCode = fs.readFileSync(configPath, 'utf8');

// Replace TOWER_SLOTS
const newSlots =     // 防御塔建造槽位坐标（围绕鸡舍外围布防）
    TOWER_SLOTS: [
        { id: 1, x: -210, y: 150 },
        { id: 2, x: 210, y: 150 },
        { id: 3, x: -250, y: 40 },
        { id: 4, x: 250, y: 40 },
        { id: 5, x: -190, y: -65 },
        { id: 6, x: 190, y: -65 },
        { id: 7, x: -80, y: -105 },
        { id: 8, x: 80, y: -105 },
    ],;

configCode = configCode.replace(/\/\/\s*防御塔建造槽位坐标[\s\S]*?TOWER_SLOTS:\s*\[[\s\S]*?\],/, newSlots);
fs.writeFileSync(configPath, configCode, 'utf8');
console.log('Config.ts updated');
