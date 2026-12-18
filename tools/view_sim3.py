import sys
sys.stdout.reconfigure(encoding='utf-8')
with open("assets/scripts/Sim.ts", "r", encoding="utf-8") as f:
    lines = f.readlines()
print("--- 560 - 590 ---")
for i in range(560, min(590, len(lines))):
    print(f"{i+1}: {lines[i].rstrip()}")
print("--- 800 - 850 ---")
for i in range(800, min(850, len(lines))):
    print(f"{i+1}: {lines[i].rstrip()}")
