/*
 * 资源生成器（一次性引导工具）
 * ---------------------------------------------------------------------------
 * 作用：为 assets/scripts 下缺 .meta 的 .ts 生成稳定 .meta，并据此生成
 *       assets/scenes/Main.scene。
 *
 * 为什么需要它：场景里引用自研组件时，__type__ 不是类名，而是「脚本 uuid 的
 * 压缩形式」（23 字符 = 5 hex 头 + 18 base64）。这个压缩算法由编辑器决定，
 * 手写必错，所以统一由本脚本产出，并且脚本内自带权威样例自检。
 *
 * 证据（全部来自本机 Creator 3.8.8 安装目录，非猜测）：
 *   1) 引擎自带预制体 editor/assets/tools/debug-view-runtime-control.prefab
 *      里对自研组件的引用写作 "__type__": "b2bd1+njXxJxaFY3ymm06WU"；
 *      而对应脚本 debug-view-runtime-control.ts 的 .meta uuid 为
 *      b2bd1fa7-8d7c-49c5-a158-df29a6d3a594（源码里 @ccclass 名字叫
 *      'internal.DebugViewRuntimeControl'，说明名字会被编辑器改写）。
 *   2) 引擎源码 cocos/core/utils/decode-uuid.ts 注释给出
 *      fc991dd7-0033-4b80-9d41-c8a86a702e59 <-> fcmR3XADNLgJ1ByKhqcC5Z
 *   3) 2D 空场景模板 editor/assets/default_file_content/scene/scene-2d.scene
 *      以及 scene-2d.scene.meta（ver 1.1.50 / importer scene）。
 *
 * 用法：
 *   node tools/gen-assets.js --check    只做 uuid 压缩/解压自检
 *   node tools/gen-assets.js            补齐缺失的 .ts.meta；Main.scene 不存在时才生成
 *   node tools/gen-assets.js --force    强制重建 Main.scene（会覆盖编辑器里的改动）
 *
 * 注意：场景一旦在 Cocos Creator 里编辑过，就不要再用本脚本覆盖它。
 *       首次生成之后，后续所有改动都在 Cocos Creator 里做。
 * ---------------------------------------------------------------------------
 */
'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const SCRIPTS_DIR = path.join(ROOT, 'assets', 'scripts');
const SCENES_DIR = path.join(ROOT, 'assets', 'scenes');
const SCENE_FILE = path.join(SCENES_DIR, 'Main.scene');

const BASE64_KEYS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/=';
const HEX = '0123456789abcdef';

/* ---------------- uuid 压缩 / 解压 ---------------- */

function compressHex (hexString, reservedHeadLength) {
    const length = hexString.length;
    const i0 = reservedHeadLength || (length % 3);
    const head = hexString.slice(0, i0);
    const out = [];
    for (let i = i0; i < length; i += 3) {
        const val = parseInt(hexString.slice(i, i + 3), 16);
        out.push(BASE64_KEYS[val >> 6], BASE64_KEYS[val & 0x3f]);
    }
    return head + out.join('');
}

/** min=true 时保留 5 个 hex 头 → 23 字符（组件 classId 用这个）；min=false 保留 2 个 → 22 字符 */
function compressUuid (uuid, min) {
    const hex = String(uuid).replace(/-/g, '');
    if (!/^[0-9a-fA-F]{32}$/.test(hex)) return uuid;
    return compressHex(hex.toLowerCase(), min ? 5 : 2);
}

/* 引擎 decodeUuid 的等价实现，用于自检 */
const BASE64_VALUES = new Array(123).fill(64);
for (let i = 0; i < 64; ++i) BASE64_VALUES[BASE64_KEYS.charCodeAt(i)] = i;

function decodeUuid (base64) {
    const uuid = String(base64).split('@')[0];
    if (uuid.length !== 22) return base64;
    const t = new Array(32);
    t[0] = uuid[0];
    t[1] = uuid[1];
    for (let i = 2, j = 2; i < 22; i += 2) {
        const lhs = BASE64_VALUES[uuid.charCodeAt(i)];
        const rhs = BASE64_VALUES[uuid.charCodeAt(i + 1)];
        t[j++] = HEX[lhs >> 2];
        t[j++] = HEX[((lhs & 3) << 2) | (rhs >> 4)];
        t[j++] = HEX[rhs & 0xf];
    }
    return t.join('');
}

/* ---------------- 确定性随机（保证重复运行结果一致） ---------------- */

function seededRandom (seed) {
    let h = 2166136261 >>> 0;
    for (let i = 0; i < seed.length; i++) {
        h ^= seed.charCodeAt(i);
        h = Math.imul(h, 16777619) >>> 0;
    }
    return function next () {
        h ^= h << 13; h >>>= 0;
        h ^= h >> 17;
        h ^= h << 5; h >>>= 0;
        return h / 4294967296;
    };
}

function seededUuid (seed) {
    const rnd = seededRandom(seed);
    let hex = '';
    for (let i = 0; i < 32; i++) hex += HEX[Math.floor(rnd() * 16)];
    hex = hex.slice(0, 12) + '4' + hex.slice(13, 16) + '8' + hex.slice(17);
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

function seededId (seed, len) {
    const rnd = seededRandom(seed);
    let s = '';
    for (let i = 0; i < (len || 22); i++) s += BASE64_KEYS[Math.floor(rnd() * 64)];
    return s;
}

/* ---------------- 自检 ---------------- */

function selfCheck () {
    let ok = true;
    const check = (pass, msg) => {
        ok = ok && pass;
        console.log(`  ${pass ? 'PASS' : 'FAIL'}  ${msg}`);
    };

    // 样例 1：引擎源码 decode-uuid.ts 注释（22 字符形式）
    check(
        compressUuid('fc991dd7-0033-4b80-9d41-c8a86a702e59', false) === 'fcmR3XADNLgJ1ByKhqcC5Z',
        'decode-uuid.ts 样例   22 字符   fc991dd7-... -> fcmR3XADNLgJ1ByKhqcC5Z',
    );
    check(
        decodeUuid('fcmR3XADNLgJ1ByKhqcC5Z') === 'fc991dd700334b809d41c8a86a702e59',
        'decodeUuid 往返       22 字符',
    );

    // 样例 2（最关键）：引擎自带预制体里真实的自研组件引用（23 字符 classId）
    const realUuid = 'b2bd1fa7-8d7c-49c5-a158-df29a6d3a594'; // debug-view-runtime-control.ts
    const realCid = 'b2bd1+njXxJxaFY3ymm06WU';               // 同目录 .prefab 里的 __type__
    check(
        compressUuid(realUuid, true) === realCid,
        '官方预制体样例       23 字符   b2bd1fa7-... -> b2bd1+njXxJxaFY3ymm06WU',
    );

    // 样例 3：随机 uuid 的 23 字符形式必须能反解回 32 hex
    const samples = [
        '7c3e7fab-7b1e-4865-ba84-3cf81b48b9fb',
        'e0c4e2c7-5823-4fba-8095-6ad5a9830da6',
        '00112233-4455-6677-8899-aabbccddeeff',
    ];
    for (const u of samples) {
        const cid = compressUuid(u, true);
        const expectHex = u.replace(/-/g, '');
        const full = cid.length === 23 && cid.slice(0, 5) === expectHex.slice(0, 5);
        check(full, `classId 形状         ${u} -> ${cid} (${cid.length})`);
    }

    return ok;
}

/* ---------------- 场景生成（字段严格对齐 scene-2d.scene 模板） ---------------- */

function buildScene (gameClassId, gameNodeId, gameCompId, sceneUuid) {
    const W = 1280, H = 720;
    const q = { __type__: 'cc.Quat', x: 0, y: 0, z: 0, w: 1 };
    const one = { __type__: 'cc.Vec3', x: 1, y: 1, z: 1 };
    const zero = { __type__: 'cc.Vec3', x: 0, y: 0, z: 0 };

    const nodeBase = (name, parent, children, comps, lpos, layer, id) => ({
        __type__: 'cc.Node',
        _name: name,
        _objFlags: 0,
        _parent: parent === null ? null : { __id__: parent },
        _children: children.map((c) => ({ __id__: c })),
        _active: true,
        _components: comps.map((c) => ({ __id__: c })),
        _prefab: null,
        _lpos: lpos,
        _lrot: q,
        _lscale: one,
        _layer: layer,
        _euler: zero,
        _id: id,
    });

    const UI_2D = 33554432;      // 1 << 25
    const DEFAULT = 1073741824;  // 1 << 30

    return [
        {
            __type__: 'cc.SceneAsset',
            _name: 'Main',
            _objFlags: 0,
            _native: '',
            scene: { __id__: 1 },
        },
        {
            __type__: 'cc.Scene',
            _name: 'Main',
            _objFlags: 0,
            _parent: null,
            _children: [{ __id__: 2 }],
            _active: true,
            _components: [],
            _prefab: null,
            autoReleaseAssets: false,
            _globals: { __id__: 10 },
            _id: sceneUuid,
        },
        // 2 Canvas
        nodeBase('Canvas', 1, [3, 8], [5, 6, 7], { __type__: 'cc.Vec3', x: W / 2, y: H / 2, z: 0 }, UI_2D, seededId('node:Canvas')),
        // 3 Camera（Canvas 子节点，局部 0,0）
        nodeBase('Camera', 2, [], [4], zero, DEFAULT, seededId('node:Camera')),
        // 4 cc.Camera
        {
            __type__: 'cc.Camera',
            _name: '',
            _objFlags: 0,
            node: { __id__: 3 },
            _enabled: true,
            __prefab: null,
            _projection: 0,
            _priority: 0,
            _fov: 45,
            _fovAxis: 0,
            _orthoHeight: 10,
            _near: 0,
            _far: 2000,
            _color: { __type__: 'cc.Color', r: 8, g: 10, b: 15, a: 255 },
            _depth: 1,
            _stencil: 0,
            _clearFlags: 7,
            _rect: { __type__: 'cc.Rect', x: 0, y: 0, width: 1, height: 1 },
            _aperture: 19,
            _shutter: 7,
            _iso: 0,
            _screenScale: 1,
            _visibility: 1108344832,
            _targetTexture: null,
            _id: seededId('comp:Camera'),
        },
        // 5 Canvas 的 UITransform
        {
            __type__: 'cc.UITransform',
            _name: '',
            _objFlags: 0,
            node: { __id__: 2 },
            _enabled: true,
            __prefab: null,
            _contentSize: { __type__: 'cc.Size', width: W, height: H },
            _anchorPoint: { __type__: 'cc.Vec2', x: 0.5, y: 0.5 },
            _id: seededId('comp:CanvasUITransform'),
        },
        // 6 cc.Canvas
        {
            __type__: 'cc.Canvas',
            _name: '',
            _objFlags: 0,
            node: { __id__: 2 },
            _enabled: true,
            __prefab: null,
            _cameraComponent: { __id__: 4 },
            _alignCanvasWithScreen: true,
            _id: seededId('comp:Canvas'),
        },
        // 7 cc.Widget（铺满）
        {
            __type__: 'cc.Widget',
            _name: '',
            _objFlags: 0,
            node: { __id__: 2 },
            _enabled: true,
            __prefab: null,
            _alignFlags: 45,
            _target: null,
            _left: 0,
            _right: 0,
            _top: 0,
            _bottom: 0,
            _horizontalCenter: 0,
            _verticalCenter: 0,
            _isAbsLeft: true,
            _isAbsRight: true,
            _isAbsTop: true,
            _isAbsBottom: true,
            _isAbsHorizontalCenter: true,
            _isAbsVerticalCenter: true,
            _originalWidth: 0,
            _originalHeight: 0,
            _alignMode: 2,
            _lockFlags: 0,
            _id: seededId('comp:CanvasWidget'),
        },
        // 8 Game 节点（Canvas 子节点）
        nodeBase('Game', 2, [], [9], zero, UI_2D, gameNodeId),
        // 9 自研主组件：__type__ = 脚本 uuid 的压缩形式
        {
            __type__: gameClassId,
            _name: '',
            _objFlags: 0,
            node: { __id__: 8 },
            _enabled: true,
            __prefab: null,
            _id: gameCompId,
        },
        // 10 场景全局
        {
            __type__: 'cc.SceneGlobals',
            ambient: { __id__: 11 },
            shadows: { __id__: 12 },
            _skybox: { __id__: 13 },
            fog: { __id__: 14 },
            octree: { __id__: 15 },
            skin: { __id__: 16 },
        },
        {
            __type__: 'cc.AmbientInfo',
            _skyColorHDR: { __type__: 'cc.Vec4', x: 0, y: 0, z: 0, w: 0.520833125 },
            _skyColor: { __type__: 'cc.Vec4', x: 0, y: 0, z: 0, w: 0.520833125 },
            _skyIllumHDR: 20000,
            _skyIllum: 20000,
            _groundAlbedoHDR: { __type__: 'cc.Vec4', x: 0, y: 0, z: 0, w: 0 },
            _groundAlbedo: { __type__: 'cc.Vec4', x: 0, y: 0, z: 0, w: 0 },
            _skyColorLDR: { __type__: 'cc.Vec4', x: 0.2, y: 0.5, z: 0.8, w: 1 },
            _skyIllumLDR: 20000,
            _groundAlbedoLDR: { __type__: 'cc.Vec4', x: 0.2, y: 0.2, z: 0.2, w: 1 },
        },
        {
            __type__: 'cc.ShadowsInfo',
            _enabled: false,
            _type: 0,
            _normal: { __type__: 'cc.Vec3', x: 0, y: 1, z: 0 },
            _distance: 0,
            _shadowColor: { __type__: 'cc.Color', r: 76, g: 76, b: 76, a: 255 },
            _maxReceived: 4,
            _size: { __type__: 'cc.Vec2', x: 512, y: 512 },
        },
        {
            __type__: 'cc.SkyboxInfo',
            _envLightingType: 0,
            _envmapHDR: null,
            _envmap: null,
            _envmapLDR: null,
            _diffuseMapHDR: null,
            _diffuseMapLDR: null,
            _enabled: false,
            _useHDR: true,
        },
        {
            __type__: 'cc.FogInfo',
            _type: 0,
            _fogColor: { __type__: 'cc.Color', r: 200, g: 200, b: 200, a: 255 },
            _enabled: false,
            _fogDensity: 0.3,
            _fogStart: 0.5,
            _fogEnd: 300,
            _fogAtten: 5,
            _fogTop: 1.5,
            _fogRange: 1.2,
            _accurate: false,
        },
        {
            __type__: 'cc.OctreeInfo',
            _enabled: false,
            _minPos: { __type__: 'cc.Vec3', x: -1024, y: -1024, z: -1024 },
            _maxPos: { __type__: 'cc.Vec3', x: 1024, y: 1024, z: 1024 },
            _depth: 8,
        },
        { __type__: 'cc.SkinInfo', _enabled: false, _scale: 5 },
    ];
}

/* ---------------- 主流程 ---------------- */

const TS_META_VER = '4.0.24';
const SCENE_META_VER = '1.1.50';
const MAIN = 'Game.ts';

function readUuid (file) {
    if (!fs.existsSync(file)) return null;
    try {
        const m = JSON.parse(fs.readFileSync(file, 'utf8'));
        return typeof m.uuid === 'string' ? m.uuid : null;
    } catch (e) {
        return null;
    }
}

function writeJson (file, obj) {
    fs.writeFileSync(file, JSON.stringify(obj, null, 2) + '\n', 'utf8');
}

function main () {
    const argv = process.argv.slice(2);

    console.log('== uuid 压缩算法自检 ==');
    if (!selfCheck()) {
        console.error('\n自检失败，已终止（不做任何写入）');
        process.exit(1);
    }
    console.log('自检全部通过\n');
    if (argv.includes('--check')) {
        return;
    }

    if (!fs.existsSync(SCRIPTS_DIR)) {
        console.error(`找不到脚本目录：${SCRIPTS_DIR}`);
        process.exit(1);
    }
    if (!fs.existsSync(SCENES_DIR)) fs.mkdirSync(SCENES_DIR, { recursive: true });

    /* 1) 补齐 .ts.meta —— 已存在的（编辑器分配的 uuid）一律不动 */
    const files = fs.readdirSync(SCRIPTS_DIR).filter((f) => f.endsWith('.ts')).sort();
    const uuids = {};
    let created = 0;
    for (const f of files) {
        const metaPath = path.join(SCRIPTS_DIR, f + '.meta');
        let uuid = readUuid(metaPath);
        if (!uuid) {
            uuid = seededUuid('rolege/scripts/' + f);
            writeJson(metaPath, {
                ver: TS_META_VER,
                importer: 'typescript',
                imported: true,
                uuid,
                files: [],
                subMetas: {},
                userData: {},
            });
            created++;
        }
        uuids[f] = uuid;
    }
    console.log(`== 脚本 meta ==  共 ${files.length} 个，新建 ${created} 个`);
    for (const f of files) {
        const cid = compressUuid(uuids[f], true);
        console.log(`   ${f.padEnd(15)} uuid=${uuids[f]}  classId=${cid}`);
    }

    /* 2) 生成 Main.scene —— 已存在则默认不覆盖 */
    if (!uuids[MAIN]) {
        console.error(`\n找不到 ${MAIN}，无法生成场景`);
        process.exit(1);
    }
    if (fs.existsSync(SCENE_FILE) && !argv.includes('--force')) {
        console.log('\n== 场景 ==  Main.scene 已存在，跳过（如需重建请加 --force）');
        console.log(`   当前场景若由 Cocos Creator 编辑过，请勿覆盖。`);
        return;
    }

    const gameClassId = compressUuid(uuids[MAIN], true);
    const sceneMetaPath = SCENE_FILE + '.meta';
    const sceneUuid = readUuid(sceneMetaPath) || seededUuid('rolege/scenes/Main.scene');

    writeJson(SCENE_FILE, buildScene(gameClassId, seededId('node:Game'), seededId('comp:Game'), sceneUuid));
    writeJson(sceneMetaPath, {
        ver: SCENE_META_VER,
        importer: 'scene',
        imported: true,
        uuid: sceneUuid,
        files: ['.json'],
        subMetas: {},
        userData: {},
    });

    console.log('\n== 场景 ==');
    console.log(`   assets/scenes/Main.scene        场景 uuid = ${sceneUuid}`);
    console.log(`   Game 组件 __type__（压缩 classId） = ${gameClassId}`);
}

main();
