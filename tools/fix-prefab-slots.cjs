const fs = require('node:fs');
const file = 'E:/AIGame/ChickenCoop/assets/resources/prefabs/ui/Adventure.prefab';
const hide = new Set([
    '5khU+8ZmNinrliLz3GWwza',
    'kh8aGTm1aCWQM96CNctpSX',
    'Dr61FWwsKNNnlPXLqwCewi',
    'VPFpA4gdBJ0IuOYunaD1pn',
    'nBGmK8VSU8EMaMVDVI/G6v',
    'mGasd3B0jZRaiT77lk7JFX',
    'XK1lm8HqiQVdROsmMoXlXr',
]);
let text = fs.readFileSync(file, 'utf8');
let changed = 0;
for (const id of hide) {
    const marker = `"fileId": ${JSON.stringify(id)}`;
    const at = text.indexOf(marker);
    if (at < 0) throw new Error(`Missing prefab node ${id}`);
    const activeAt = text.lastIndexOf('"_active": true', at);
    if (activeAt < 0 || at - activeAt > 2000) throw new Error(`Missing active flag for ${id}`);
    const flag = '"_active": true';
    if (text.slice(activeAt, activeAt + flag.length) !== flag) continue;
    text = text.slice(0, activeAt) + '"_active": false' + text.slice(activeAt + flag.length);
    changed++;
}
if (changed) fs.writeFileSync(file, text, 'utf8');
console.log(`Adventure unused label slots hidden: ${changed}`);
