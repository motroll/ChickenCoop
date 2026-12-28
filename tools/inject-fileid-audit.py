from pathlib import Path
p=Path('tools/audit-ui-layout.cjs'); s=p.read_text(encoding='utf-8'); marker="expect(fs.readFileSync('assets/scripts/UIKit.ts'"; idx=s.index(marker); ins="""for (const file of prefabs) {
  const data = JSON.parse(fs.readFileSync(path.join('assets/resources/prefabs/ui', file), 'utf8'));
  const root = data.find(item => item.__type__ === 'cc.PrefabInfo');
  pass(`Prefab fileId ${file}`, !!root && typeof root.fileId === 'string' && root.fileId.length >= 22 && root.fileId.length <= 23);
}
"""; s=s[:idx]+ins+s[idx:]; p.write_text(s,encoding='utf-8')
