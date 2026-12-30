const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const dir = path.join('assets', 'resources', 'prefabs', 'ui');
const ref = __id__ => ({ __id__ });

function fileId(seed) {
  return crypto.createHash('sha1').update(seed).digest('base64').replace(/[/+=]/g, '').slice(0, 22);
}

function prefabPath(name) {
  const candidates = [path.join(dir, `${name}.prefab`), path.join(dir, 'modules', `${name}.prefab` )];
  const hit = candidates.find(file => fs.existsSync(file));
  if (!hit) throw new Error(`missing prefab ${name}`);
  return hit;
}
function read(name) { return JSON.parse(fs.readFileSync(prefabPath(name), 'utf8')); }
function write(name, data) { fs.writeFileSync(prefabPath(name), JSON.stringify(data, null, 2) + '\n'); }
function isRef(value) { return value && typeof value === 'object' && Number.isInteger(value.__id__) && Object.keys(value).length === 1; }

function embed(hostName, sourceName, targetPath, alias) {
  const host = read(hostName), source = read(sourceName);
  const hostRoot = host[0].data.__id__;
  const sourceRoot = source[0].data.__id__;
  const hostById = id => host[id];
  const sourceById = id => source[id];
  function find(rootId, parts) {
    let node = hostById(rootId);
    if (!parts) return node;
    for (const part of parts.split('/')) {
      const child = (node._children || []).map(r => hostById(r.__id__)).find(n => n?._name === part);
      if (!child) return null;
      node = child;
    }
    return node;
  }
  const target = find(hostRoot, targetPath);
  if (!target) throw new Error(`${hostName}: missing target ${targetPath}`);
  if ((target._children || []).some(r => hostById(r.__id__)?._name === alias)) return false;

  const reachable = new Set();
  function collect(id) {
    if (reachable.has(id)) return;
    const item = sourceById(id); if (!item) return;
    reachable.add(id);
    if (item.__type__ === 'cc.Node') {
      for (const child of item._children || []) collect(child.__id__);
      for (const comp of item._components || []) collect(comp.__id__);
      if (item._prefab) collect(item._prefab.__id__);
    } else if (item.node) {
      if (item.__prefab) collect(item.__prefab.__id__);
    }
  }
  collect(sourceRoot);
  const ids = [...reachable].sort((a, b) => a - b);
  const map = new Map(ids.map(id => [id, host.length + ids.indexOf(id)]));
  const cloned = ids.map(id => JSON.parse(JSON.stringify(sourceById(id))));
  const remap = value => {
    if (Array.isArray(value)) return value.map(remap);
    if (value && typeof value === 'object') {
      if (Number.isInteger(value.__id__) && map.has(value.__id__)) return ref(map.get(value.__id__));
      const out = {};
      for (const [key, child] of Object.entries(value)) out[key] = remap(child);
      return out;
    }
    return value;
  };
  const newRoot = map.get(sourceRoot);
  for (let i = 0; i < cloned.length; i++) {
    const item = remap(cloned[i]);
    if (item.__type__ === 'cc.Node') {
      if (i === ids.indexOf(sourceRoot)) {
        item._name = alias;
        item._parent = ref(host.indexOf(target));
        item._level = (target._level || 1) + 1;
      }
      if (item._prefab) item._prefab = ref(map.get(sourceById(ids[i])._prefab.__id__));
    }
    if (item.__type__ === 'cc.PrefabInfo') {
      item.root = ref(hostRoot);
      item.asset = ref(0);
      item.fileId = fileId(`${hostName}:prefab:${i}:${alias}`);
    }
    if (item.__type__ === 'cc.CompPrefabInfo') item.fileId = fileId(`${hostName}:component:${i}:${alias}`);
    host.push(item);
  }
  target._children = [...(target._children || []), ref(newRoot)];
  write(hostName, host);
  return true;
}

const jobs = [
  ['Album', 'AlbumFarmBook', 'NoticeBoard/AlbumFarmBookPage', 'FarmBook'],
  ['Album', 'AlbumFarmAccount', 'NoticeBoard/AlbumFarmAccountPage', 'FarmAccount'],
  ['Album', 'AlbumRaidVista', 'NoticeBoard/AlbumRaidPage', 'RaidVista'],
  ['Arena', 'ArenaRosterBook', 'ArenaRoster', 'RosterBook'],
  ['Arena', 'ArenaDuel', 'ArenaFilm', 'Duel'],
  ['Growth', 'GrowthPerkDraft', '', 'PerkDraft'],
  ['Growth', 'GrowthHomecoming', '', 'Homecoming'],
  ['Growth', 'EstateBoardPanel', '', 'EstateBoard'],
  ['Panels', 'PanelsQuote', 'ConfirmPurchase', 'Quote'],
  ['Adventure', 'AdventureBattleSkills', 'AdventureHUDLayer', 'BattleSkills'],
];
for (const job of jobs) if (embed(...job)) console.log(`embedded ${job[1]} -> ${job[0]}/${job[3]}`);
