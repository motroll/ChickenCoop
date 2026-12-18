import sys, glob, os
sys.stdout.reconfigure(encoding='utf-8')

for fpath in sorted(glob.glob("assets/scripts/*.ts")):
    with open(fpath, "r", encoding="utf-8", errors="ignore") as f:
        content = f.read()
    lines = content.splitlines()
    for idx, line in enumerate(lines):
        # Check if line contains unquoted addFloatText or similar
        if "addFloatText" in line:
            start = line.find("addFloatText(")
            if start != -1:
                arg_part = line[start+13:].strip()
                if arg_part and not arg_part.startswith(("'", '"', "`")):
                    print(f"{fpath}:{idx+1}: {line}")
