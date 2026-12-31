const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');

function files(dir, extension) {
    const result = [];
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const file = path.join(dir, entry.name);
        if (entry.isDirectory()) result.push(...files(file, extension));
        else if (entry.name.endsWith(extension)) result.push(file);
    }
    return result;
}

const spriteFrames = new Map();
for (const file of files(path.join(root, 'assets'), '.meta')) {
    let meta;
    try { meta = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (_) { continue; }
    for (const [id, sub] of Object.entries(meta.subMetas || {})) {
        if (sub.importer !== 'sprite-frame') continue;
        const data = sub.userData || {};
        spriteFrames.set(sub.uuid || `${meta.uuid}@${id}`, {
            left: data.borderLeft || 0,
            right: data.borderRight || 0,
            top: data.borderTop || 0,
            bottom: data.borderBottom || 0,
            name: sub.displayName || path.basename(file),
        });
    }
}

const problems = [];
const tight = [];
for (const file of files(path.join(root, 'assets/resources/prefabs/ui'), '.prefab')) {
    let prefab;
    try { prefab = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (error) {
        problems.push({ file, path: '<invalid prefab>', reason: error.message });
        continue;
    }

    const nodes = new Map();
    const transforms = new Map();
    prefab.forEach((item, index) => {
        if (item?.__type__ === 'cc.Node') nodes.set(index, item);
        if (item?.__type__ === 'cc.UITransform') transforms.set(item.node?.__id__, item);
    });

    for (const sprite of prefab) {
        if (sprite?.__type__ !== 'cc.Sprite' || sprite._type !== 1 || sprite._enabled === false) continue;
        const node = nodes.get(sprite.node?.__id__);
        const transform = transforms.get(sprite.node?.__id__);
        const frame = spriteFrames.get(sprite._spriteFrame?.__uuid__ || '');
        if (!node || !transform || !frame) continue;

        const names = [];
        let current = node;
        while (current) {
            names.unshift(current._name || '<unnamed>');
            current = nodes.get(current._parent?.__id__);
        }
        const width = transform._contentSize?.width || 0;
        const height = transform._contentSize?.height || 0;
        const minWidth = frame.left + frame.right;
        const minHeight = frame.top + frame.bottom;
        const row = {
            file: path.relative(root, file).replaceAll('\\', '/'),
            path: names.join('/'),
            size: `${width}x${height}`,
            minimum: `${minWidth}x${minHeight}`,
            frame: frame.name,
        };
        if (width < minWidth || height < minHeight) problems.push(row);
        else if (width - minWidth < 4 || height - minHeight < 4) tight.push(row);
    }
}

console.log(`nine-slice audit: ${problems.length ? 'FAIL' : 'PASS'}; tight=${tight.length}`);
for (const row of problems) console.log(`ERROR ${JSON.stringify(row)}`);
for (const row of tight) console.log(`WARN ${JSON.stringify(row)}`);
process.exitCode = problems.length ? 1 : 0;
