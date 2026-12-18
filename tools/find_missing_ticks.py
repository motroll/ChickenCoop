import sys, glob, re
sys.stdout.reconfigure(encoding='utf-8')

for fpath in sorted(glob.glob("assets/scripts/*.ts")):
    with open(fpath, "r", encoding="utf-8", errors="ignore") as f:
        lines = f.readlines()
    for idx, line in enumerate(lines):
        # Check for unquoted Chinese characters outside comments
        stripped = line.strip()
        if stripped.startswith("//") or stripped.startswith("/*") or stripped.startswith("*"):
            continue
        # Check if line contains Chinese characters and not in quotes
        # Or check for ${ without backticks
        if "${" in line and "`" not in line:
            print(f"{fpath}:{idx+1} [missing backtick]: {stripped}")
