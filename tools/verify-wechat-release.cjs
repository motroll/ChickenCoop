const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(process.argv[2] || 'build/wechatgame-release');
const writeManifest = process.argv.includes('--write-manifest');
const LIMIT_MAIN = 4 * 1024 * 1024;
const LIMIT_SUB = 20 * 1024 * 1024;
function filesUnder(dir) {
  if (!fs.existsSync(dir)) return [];
  const out = [];
  const walk = (p) => { for (const entry of fs.readdirSync(p, { withFileTypes: true })) { const full = path.join(p, entry.name); if (entry.isDirectory()) walk(full); else out.push(full); } };
  walk(dir); return out;
}
function sizeOf(files) { return files.reduce((sum, file) => sum + fs.statSync(file).size, 0); }
function mib(bytes) { return (bytes / 1048576).toFixed(2); }
const gamePath = path.join(root, 'game.json');
const game = JSON.parse(fs.readFileSync(gamePath, 'utf8').replace(/^\uFEFF/, ''));
const expected = ['src', 'assets/main', 'assets/internal', 'assets/resources'];
if (!Array.isArray(game.subpackages)) throw new Error('game.json has no subpackages');
const roots = game.subpackages.map((p) => p.root);
for (const item of expected) if (!roots.includes(item)) throw new Error(`missing subpackage root: ${item}`);
const gameJs = fs.readFileSync(path.join(root, 'game.js'), 'utf8');
if (!gameJs.includes('__loadReleaseSubpackages(__initApp)')) throw new Error('game.js does not preload release subpackages');
const loaderMatch = gameJs.match(/var names = \[([^\]]+)\]/);
if (!loaderMatch) throw new Error('game.js has no release subpackage name list');
const loaderNames = loaderMatch[1].split(',').map((value) => value.trim().replace(/^['\"]|['\"]$/g, '')).filter(Boolean);
const packageNames = game.subpackages.map((p) => p.name);
if (loaderNames.length !== packageNames.length || loaderNames.some((name, i) => name !== packageNames[i])) {
  throw new Error(`game.js loader names ${JSON.stringify(loaderNames)} do not match game.json names ${JSON.stringify(packageNames)}`);
}
const all = filesUnder(root);
const subFiles = new Set();
const packages = [];
for (const pkg of game.subpackages) { const files = filesUnder(path.join(root, pkg.root)); files.forEach((f) => subFiles.add(f)); const bytes = sizeOf(files); packages.push({ name: pkg.name, root: pkg.root, bytes, mib: Number(mib(bytes)), files: files.length }); }
const mainFiles = all.filter((f) => !subFiles.has(f));
const mainBytes = sizeOf(mainFiles);
const subBytes = packages.reduce((s, p) => s + p.bytes, 0);
const manifest = { generatedAt: new Date().toISOString(), sourceBuild: 'build/wechatgame', releaseBuild: path.relative(process.cwd(), root).replaceAll('\\', '/'), limits: { mainBytes: LIMIT_MAIN, subpackageBytes: LIMIT_SUB }, main: { bytes: mainBytes, mib: Number(mib(mainBytes)), files: mainFiles.length }, subpackages: packages, total: { bytes: mainBytes + subBytes, mib: Number(mib(mainBytes + subBytes)) }, checks: { mainUnder4MiB: mainBytes <= LIMIT_MAIN, subpackagesUnder20MiB: subBytes <= LIMIT_SUB, preloadsBeforeInit: true } };
console.log(`main ${manifest.main.mib} MiB / 4.00 MiB`);
for (const pkg of packages) console.log(`  ${pkg.name.padEnd(16)} ${pkg.mib.toFixed(2)} MiB`);
console.log(`subpackages ${mib(subBytes)} MiB / 20.00 MiB`);
if (mainBytes > LIMIT_MAIN || subBytes > LIMIT_SUB) { console.error('Release size limits failed'); process.exitCode = 1; }
if (writeManifest) fs.writeFileSync(path.join(root, '..', 'wechatgame-release.manifest.json'), JSON.stringify(manifest, null, 2) + '\n');


