import base64
from pathlib import Path


root = Path(__file__).resolve().parents[1]
source = root / "art-archive" / "farm_game_bg.jpg"
target = root / "art-archive" / "BgData.ts"
encoded = base64.b64encode(source.read_bytes()).decode("ascii")
target.write_text(
    "// Game-adapted realistic farm background with flat lawn and stone enemy routes.\n"
    f"export const FARM_REAL_BG = 'data:image/jpeg;base64,{encoded}';\n",
    encoding="utf-8",
)
print(target)
