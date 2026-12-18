import sys
sys.stdout.reconfigure(encoding='utf-8')
with open("assets/scripts/UIKit.ts", "r", encoding="utf-8") as f:
    lines = f.readlines()
for i in range(510, 580):
    print(f"{i+1}: {lines[i].rstrip()}")
