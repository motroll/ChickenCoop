from pathlib import Path
p=Path('tools/generate-ui-prefabs.cjs'); s=p.read_text()
s=s.replace("  arr.push({__type__:'cc.PrefabInfo',root:{__id__:1},asset:{__id__:0},fileId:`${name}Root/`});", "  const fileId=crypto.createHash('md5').update(`ChickenCoop:UI:${name}:root`).digest('base64').replace(/=+$/,'');\n  arr.push({__type__:'cc.PrefabInfo',root:{__id__:1},asset:{__id__:0},fileId});")
p.write_text(s)
