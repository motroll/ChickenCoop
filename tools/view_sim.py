with open("assets/scripts/Sim.ts", "r", encoding="utf-8") as f:
    lines = f.readlines()
for i in range(270, 360):
    if i < len(lines):
        print(f"{i+1}: {lines[i].strip()}")
