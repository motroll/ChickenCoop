import glob, os

files = glob.glob("assets/scripts/*.ts")
for fpath in files:
    with open(fpath, "r", encoding="utf-8", errors="ignore") as f:
        lines = f.readlines()
    for idx, line in enumerate(lines):
        stripped = line.strip()
        if "addFloatText" in stripped and not any(q in stripped for q in ['"', "'", "`"]):
            print(f"{fpath}:{idx+1}: {stripped}")
        if "formatTime" in stripped or "return ${" in stripped:
            print(f"Format check {fpath}:{idx+1}: {stripped}")
