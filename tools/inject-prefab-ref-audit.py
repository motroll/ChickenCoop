from pathlib import Path
p=Path('tools/audit-ui-layout.cjs'); s=p.read_text(encoding='utf-8'); marker="for (const file of prefabs) {\n  const data = JSON.parse(fs.readFileSync(path.join('assets/resources/prefabs/ui', file), 'utf8'));\n  const root = data.find(item => item.__type__ === 'cc.PrefabInfo');"; # insert after existing fileId loop block before UIKit expect
idx=s.index("expect(fs.readFileSync('assets/scripts/UIKit.ts'")
ins="""for (const file of prefabs) {
  const data = JSON.parse(fs.readFileSync(path.join('assets/resources/prefabs/ui', file), 'utf8'));
  const ids = new Set(data.map((_, index) => index));
  let refsOk = true;
  for (const item of data) {
    for (const key of ['_prefab', '__prefab', '_parent', 'node', 'root', 'asset']) {
      const ref = item[key];
      if (ref && typeof ref.__id__ === 'number' && !ids.has(ref.__id__)) refsOk = false;
    }
    for (const refs of [item._children, item._components]) {
      for (const ref of refs || []) if (typeof ref.__id__ === 'number' && !ids.has(ref.__id__)) refsOk = false;
    }
  }
  pass(`Prefab refs ${file}`, refsOk);
}
"""
s=s[:idx]+ins+s[idx:]
p.write_text(s,encoding='utf-8')
