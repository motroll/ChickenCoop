import sys
sys.stdout.reconfigure(encoding='utf-8')
with open("assets/scripts/UIKit.ts", "r", encoding="utf-8") as f:
    lines = f.readlines()
for i in range(580, min(680, len(lines))):
    print(f"{i+1}: {lines[i].rstrip()}")
