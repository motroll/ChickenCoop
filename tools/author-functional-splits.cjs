const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

// Functional sub-prefabs live under modules/ so the editor's top level stays
// focused on complete screens.  Keep the generated assets in that folder too.
const dir = path.join('assets', 'resources', 'prefabs', 'ui', 'modules');
fs.mkdirSync(dir, { recursive: true });
const boardFrames = {
  oak: '85e94aba-171f-4fa8-87fb-e1808feb264f@f9941',
  encounter: '85e94aba-171f-4fa8-87fb-e1808feb264f@f9941',
  battle: '7416886c-5a26-471d-84b6-75af4f388699@f9941',
};
const buttonFrame = '1626acac-00d7-464b-92fd-2064fd8442c0@f9941';
const skillButtonFrame = '4ff7ca62-db95-433c-a83d-5432e5954494@f9941';
const ref = __id__ => ({ __id__ });

class Builder {
  constructor(name, width, height) {
    this.name = name;
    this.d = [{ __type__: 'cc.Prefab', _name: name, _objFlags: 0, _native: '', data: ref(1), optimizationPolicy: 0, asyncLoadAssets: false, persistent: false }];
    this.node(name, null, 0, 0, width, height, { graphics: false });
  }
  id() { return this.d.length; }
  fileId() { return crypto.createHash('sha1').update(`${this.name}:${this.d.length}`).digest('base64').replace(/[/+=]/g, '').slice(0, 22); }
  prefabInfo() { const i = this.id(); this.d.push({ __type__: 'cc.PrefabInfo', root: ref(1), asset: ref(0), fileId: this.fileId() }); return ref(i); }
  compInfo() { const i = this.id(); this.d.push({ __type__: 'cc.CompPrefabInfo', fileId: this.fileId() }); return ref(i); }
  add(node, type, extra = {}) { const i = this.id(); this.d.push({ __type__: type, _name: '', _objFlags: 0, node: ref(node), _enabled: true, ...extra }); this.d[i].__prefab = this.compInfo(); this.d[node]._components.push(ref(i)); return i; }
  node(name, parent, x, y, w, h, opt = {}) {
    const i = this.id();
    this.d.push({ __type__: 'cc.Node', _name: name, _objFlags: 0, _parent: parent == null ? null : ref(parent), _children: [], _components: [], _active: opt.active !== false, _level: parent == null ? 1 : (this.d[parent]._level || 1) + 1, _lpos: { __type__: 'cc.Vec3', x, y, z: 0 }, _lrot: { __type__: 'cc.Quat', x: 0, y: 0, z: 0, w: 1 }, _lscale: { __type__: 'cc.Vec3', x: 1, y: 1, z: 1 }, _layer: 33554432, _euler: { __type__: 'cc.Vec3', x: 0, y: 0, z: 0 }, _id: '' });
    this.d[i]._prefab = this.prefabInfo(i);
    this.add(i, 'cc.UITransform', { _contentSize: { __type__: 'cc.Size', width: w, height: h }, _anchorPoint: { __type__: 'cc.Vec2', x: .5, y: .5 }, _id: '' });
    if (parent != null) this.d[parent]._children.push(ref(i));
    if (opt.graphics) this.add(i, 'cc.Graphics', { _id: '' });
    if (opt.sprite) this.sprite(i, opt.frame || null);
    if (opt.button) this.button(i);
    return i;
  }
  sprite(node, frame) { this.add(node, 'cc.Sprite', { _spriteFrame: frame ? { __uuid__: frame, __expectedType__: 'cc.SpriteFrame' } : null, _sizeMode: 1, _trim: true, _useGrayscale: false, _color: { __type__: 'cc.Color', r: 255, g: 255, b: 255, a: 255 }, _id: '' }); }
  button(node) { this.add(node, 'cc.Button', { clickEvents: [], _interactable: true, _transition: 3, _normalColor: { __type__: 'cc.Color', r: 214, g: 214, b: 214, a: 255 }, _hoverColor: { __type__: 'cc.Color', r: 211, g: 211, b: 211, a: 255 }, _pressedColor: { __type__: 'cc.Color', r: 255, g: 255, b: 255, a: 255 }, _disabledColor: { __type__: 'cc.Color', r: 124, g: 124, b: 124, a: 255 }, _normalSprite: null, _hoverSprite: null, _pressedSprite: null, _disabledSprite: null, _duration: .08, _zoomScale: .96, _target: ref(node), _id: '' }); }
  label(parent, name, x, y, w = 260, h = 34, size = 16, text = '') { const n = this.node(name, parent, x, y, w, h); this.add(n, 'cc.Label', { _visFlags: 0, _customMaterial: null, _srcBlendFactor: 2, _dstBlendFactor: 4, _color: { __type__: 'cc.Color', r: 255, g: 248, b: 225, a: 255 }, _string: text, _horizontalAlign: 1, _verticalAlign: 1, _actualFontSize: size, _fontSize: size, _fontFamily: 'Microsoft YaHei', _lineHeight: size + 6, _overflow: 2, _enableWrapText: true, _font: null, _isSystemFontUsed: true, _isItalic: false, _isBold: true, _isUnderline: false, _underlineHeight: 2, _cacheMode: 0, _id: '' }); return n; }
  move(node, x, y) { this.d[node]._lpos.x = x; this.d[node]._lpos.y = y; }
  size(node, width, height) { const tr = (this.d[node]._components || []).map(r => this.d[r.__id__]).find(c => c?.__type__ === 'cc.UITransform'); if (tr) { tr._contentSize.width = width; tr._contentSize.height = height; } }
  buttonNode(parent, name, x, y, w, h, labels = 1) { const n = this.node(name, parent, x, y, w, h, { sprite: true, frame: buttonFrame, button: true }); for (let i = 0; i < labels; i++) this.label(n, i ? `${name}Result_${i}` : `${name}Text`, 0, i ? -12 : 8, w - 16, 24, i ? 14 : 16); return n; }
  board(name, frame, width, height) { const p = 1; this.d[p]._name = name; this.d[p]._components = this.d[p]._components.filter(c => this.d[c.__id__].__type__ !== 'cc.Graphics'); this.add(p, 'cc.Graphics', { _id: '' }); this.node('Illustration', p, 0, 0, width, height, { sprite: true, frame }); this.node('PanelTopGlow', p, 0, height / 2 - 35, width - 8, 70, { graphics: true }); return p; }
  save() { fs.writeFileSync(path.join(dir, `${this.name}.prefab`), JSON.stringify(this.d, null, 2) + '\n'); }
}

function estate() {
  const b = new Builder('EstateBoardPanel', 936, 640), p = b.board('EstateBoardPanel', boardFrames.oak, 936, 640);
  b.label(p, 'EstateTitle', 0, 258, 820, 34, 23);
  b.node('Dividers', p, 0, 0, 784, 440, { graphics: true });
  const rows = [176, 88, -4, -99];
  rows.forEach((y, i) => { b.node(`EstateIcon_${i}`, p, -322, y, 68, 68, { sprite: true, frame: boardFrames.oak }); b.label(p, `EstateName_${i}`, -161, y, 300, 42, 17); b.label(p, `EstateDetail_${i}`, 68, y, 360, 60, 15); });
  b.buttonNode(p, 'Build_nursery', 311, rows[0], 199, 54); b.buttonNode(p, 'Build_pasture', 311, rows[1], 199, 54);
  for (const i of [2, 3]) for (const d of [-1, 1]) b.buttonNode(p, `Cycle_${i}_${d}`, -322 + 62 * d, rows[i], 42, 45);
  b.buttonNode(p, 'Train_vanguard', 260, rows[2], 98, 50); b.buttonNode(p, 'Train_warden', 363, rows[2], 98, 50);
  b.buttonNode(p, 'HatchRare', 311, rows[3], 199, 54); b.label(p, 'EstateNote', 0, -189, 820, 50, 15); b.buttonNode(p, 'EstateBack', 0, -236, 208, 44); b.save();
}

function encounter() {
  const b = new Builder('PanelsEncounterBoard', 820, 432), p = b.board('PanelsEncounterBoard', boardFrames.encounter, 820, 432);
  b.label(p, 'EncounterTitle', 0, 181, 700, 34, 26); b.node('StoryIcon', p, -160, 60, 144, 144, { sprite: true, frame: boardFrames.oak });
  b.label(p, 'StoryTitle', 167, 95, 330, 38, 25); b.label(p, 'StoryBody', 167, 48, 330, 76, 17); b.label(p, 'EncounterBalance', -202, -157, 260, 30, 16); b.label(p, 'EncounterHint', 167, -157, 330, 30, 15);
  for (const [name, y] of [['AcceptEvent', -13], ['LeaveEvent', -79]]) { const n = b.buttonNode(p, name, 167, y, 352, 55, 2); const labels = b.d[n]._children.map(r => r.__id__); b.move(labels[0], -45, 0); b.move(labels[1], 90, 0); } b.save();
}

function skills() {
  const b = new Builder('AdventureBattleSkills', 622, 98), p = b.board('AdventureBattleSkills', boardFrames.battle, 622, 98);
  const guide = b.node('SkillGuide', p, -234, -2, 108, 66, { button: true });
  b.label(guide, 'SkillGuideText', 0, 8, 92, 24, 16);
  b.label(guide, 'EnergyText', 0, 17, 90, 20, 16);
  b.node('BattleEnergy', guide, 0, 0, 96, 10, { graphics: true });
  b.label(guide, 'SkillHintText', 0, -18, 96, 20, 12);
  for (let i = 0; i < 5; i++) {
    const n = b.node(`QuickCast_${i}`, p, -118 + i * 90, 5, 86, 86, { button: true });
    b.label(n, `QuickCast_${i}Text`, 0, 8, 70, 24, 16);
    b.node('SkillShade', n, 0, 10, 64, 64, { graphics: true });
    b.label(n, `QuickCast_${i}Result_1`, 0, 10, 70, 24, 18);
    b.node('EnergyCost', n, 0, 0, 40, 22, { graphics: true });
    b.label(n, `QuickCast_${i}Result_2`, 25, -9, 32, 22, 14);
    b.label(n, `QuickCast_${i}Result_3`, 0, -30, 82, 22, 14);
  }
  b.save();
}
estate(); encounter(); skills();
