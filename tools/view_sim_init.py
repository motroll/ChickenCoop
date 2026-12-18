import sys
sys.stdout.reconfigure(encoding='utf-8')
with open("assets/scripts/Sim.ts", "r", encoding="utf-8") as f:
    lines = f.readlines()
for i in range(73, 140):
    print(f"{i+1}: {lines[i].rstrip()}")
