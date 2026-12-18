import glob, re

for p in glob.glob("assets/scripts/*.ts"):
    with open(p, "r", encoding="utf-8") as f:
        text = f.read()
    c = re.sub(r"//.*", "", text)
    c = re.sub(r"/\*.*?\*/", "", c, flags=re.DOTALL)
    c = re.sub(r'(".*?"|\x27.*?\x27|`.*?`)', "", c, flags=re.DOTALL)
    b1 = c.count("{") - c.count("}")
    b2 = c.count("(") - c.count(")")
    b3 = c.count("[") - c.count("]")
    if b1 != 0 or b2 != 0 or b3 != 0:
        print(f"{p} MISMATCH: braces={b1}, parens={b2}, brackets={b3}")
    else:
        print(f"{p} PERFECT")
