from pathlib import Path
p=Path('tools/audit-ui-layout.cjs'); s=p.read_text(encoding='utf-8'); bad="expect(fs.readFileSync('assets/scripts/UIKit.ts', 'utf8'), /PrefabUI\\\\.mount\\\\(parent, 'Node'/, 'UIKit 基础节点使用 Node.prefab');\\n\\nconst rootSources ="; 
# robust replace from expect line to const rootSources
start=s.index("expect(fs.readFileSync('assets/scripts/UIKit.ts'")
end=s.index("const rootSources =", start)
s=s[:start]+"expect(fs.readFileSync('assets/scripts/UIKit.ts', 'utf8'), /PrefabUI\\.mount\\(parent, 'Node'/, 'UIKit 基础节点使用 Node.prefab');\n\n"+s[end:]
p.write_text(s,encoding='utf-8')
