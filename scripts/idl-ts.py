# Writes idl/foreverink.ts from idl/foreverink.json, the way `anchor idl type` does it:
# the same JSON, with names in camelCase. Run from the repo root. --check compares only.
import json, re, sys
def camel(s):
    if s.isupper() or (s.upper() == s and "_" in s):
        s = s.lower()
    s = re.sub(r'_([a-z0-9])', lambda m: m.group(1).upper(), s)
    return s[:1].lower() + s[1:]
KEYS = {"name", "account"}
def conv(node, key=None):
    if isinstance(node, dict):
        out = {}
        for k, v in node.items():
            if k in KEYS and isinstance(v, str):
                out[k] = camel(v) if not (k == "name" and key == "metadata") else v
            elif k == "relations" and isinstance(v, list):
                out[k] = [camel(x) for x in v]
            else:
                out[k] = conv(v, k)
        return out
    if isinstance(node, list):
        return [conv(x, key) for x in node]
    return node
j = json.load(open("idl/foreverink.json"))
c = conv(j)
ts_old = open("idl/foreverink.ts").read()
header = ts_old[: ts_old.index("export type")]
text = header + "export type Foreverink = " + json.dumps(c, indent=2, ensure_ascii=False) + ";\n"
if "--check" in sys.argv:
    print("same as current:", text == ts_old)
    if text != ts_old:
        import difflib
        print("".join(list(difflib.unified_diff(ts_old.splitlines(1), text.splitlines(1)))[:60]))
else:
    open("idl/foreverink.ts", "w").write(text)
