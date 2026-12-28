from pathlib import Path
p=Path('tools/generate-ui-prefabs.cjs'); s=p.read_text()
s=s.replace("const path = require('path');", "const path = require('path');\nconst crypto = require('crypto');")
s=s.replace("const hex=(name+'a1b2c3d4e5f67890abcdef0123456789').replace(/[^a-f0-9]/gi,'a').toLowerCase();", "const hex=crypto.createHash('md5').update(`ChickenCoop:UI:${name}`).digest('hex');")
p.write_text(s)
