from pathlib import Path
p=Path('assets/scripts/UIKit.ts'); s=p.read_text(encoding='utf-8')
start=s.index('export function uiNode('); end=s.index('\n}\n\n/** 文本组件', start)+2
new="""export function uiNode(name: string, parent: Node | null, w = 0, h = 0): Node {
    const n = PrefabUI.mount(parent, 'Node', w, h);
    n.name = name;
    return n;
}"""
s=s[:start]+new+s[end:]; p.write_text(s,encoding='utf-8')
