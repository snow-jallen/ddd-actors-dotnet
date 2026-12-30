#!/usr/bin/env python3
"""Weekly reading load for the spring 2027 course (required sections only; "opt" sections excluded).
    python3 -I editorial/story-drafts/weekly.py <dir-with-chapter-files> [<dir2> ...]
The course tells students the reading is about 12,000 words a week and never over 13,000
(decided 2026-12-30, when the story became a short novel). A week over CEILING is marked OVER."""
import glob, os, re, sys
CEILING = 13000
def rng(ch, a, b): return ["%s.%d" % (ch, i) for i in range(a, b + 1)]
ALL = "all"
W = {  # week: [(chapter stem, sections or ALL, [opt sections])]
 1: [("ch01", ALL, []), ("inta", ALL, [])],
 2: [("ch02", rng(2,1,7), []), ("intb", ALL, [])],
 3: [("ch02", rng(2,8,10), []), ("ch03", rng(3,1,5), []), ("ch21", rng(21,4,5), [])],
 4: [("ch03", rng(3,6,9), ["3.6","3.7","3.8"]), ("ch04", ALL, ["4.6"]), ("ch19", ["19.4"], []), ("intc", ALL, ["C.4"])],
 5: [("ch05", ALL, ["5.7","5.8","5.9"]), ("ch19", rng(19,1,2), []), ("intd", ALL, ["D.3","D.4","D.8"])],
 6: [("ch06", ALL, ["6.6","6.7"]), ("ch07", rng(7,1,4), []), ("ch19", ["19.5"], [])],
 7: [("ch07", rng(7,5,9), []), ("ch08", ALL, ["8.2","8.7"]), ("intb", ["B.5"], [])],
 8: [("ch09", ALL, []), ("ch10", rng(10,1,5), [])],
 9: [("ch10", rng(10,6,10), []), ("ch11", ALL, ["11.3","11.7"])],
 10: [("ch12", ALL, ["12.3","12.4","12.7","12.8","12.10"]), ("ch18", ["18.5"], []), ("ch19", ["19.3"], []), ("ch21", ["21.6"], []), ("inte", ["E.1","E.2","E.3"], [])],
 11: [("ch13", ALL, ["13.1","13.2","13.6","13.8"]), ("ch14", rng(14,1,3), []), ("ch19", ["19.6"], []), ("inte", ["E.4","E.5","E.6"], ["E.6"])],
 12: [("ch14", rng(14,4,8), ["14.7","14.8"]), ("ch19", ["19.7"], []), ("ch15", ALL, ["15.4","15.8"])],
 13: [("ch16", ALL, ["16.5","16.6","16.7","16.8","16.9"]), ("ch17", ALL, ["17.1","17.2","17.6","17.8","17.9"]), ("ch19", ["19.8"], [])],
 14: [("ch18", ["18.1","18.2","18.3","18.4","18.6","18.7","18.8","18.9"], ["18.3","18.6","18.8"]), ("ch19", rng(19,9,10), []), ("ch20", rng(20,1,5), [])],
 15: [("ch20", rng(20,6,10), ["20.8","20.9","20.10"]), ("ch21", ["21.1","21.2","21.3","21.7","21.8","21.9","21.10"], ["21.3","21.10"]), ("intf", ALL, ["F.2","F.6"])],
}
def split(path):
    """{section id: (all words, words outside code fences)}; 'head' = before first section, 'tail' = Summary on.
    A story div directly before a section counts with that section."""
    t = open(path, encoding="utf8").read()
    tail = ""
    if "\n## Summary" in t:
        i = t.index("\n## Summary"); t, tail = t[:i], t[i:]
    pieces = re.split(r"^(?=## [A-F0-9]+\.\d+ )", t, flags=re.M)
    out = {}; st = {}; carry = ""
    for k, p in enumerate(pieces):
        m = re.match(r"## ([A-F0-9]+\.\d+) ", p)
        key = m.group(1) if m else "head"
        j = p.rfind("\n::: story")
        nxt = ""
        if j >= 0 and p.rstrip().endswith(":::"):
            p, nxt = p[:j], p[j:]
        out[key] = carry + p; st[key] = len(carry.split()); carry = nxt
    out["tail"] = tail
    ex = re.search(r"\n## Exercises.*?(?=\n## |\Z)", tail, flags=re.S)
    exw = len(ex.group(0).split()) if ex else 0
    def cnt(s): return (len(s.split()), len(re.sub(r"```.*?```", "", s, flags=re.S).split()))
    r = {k: cnt(v) + (0, st.get(k, 0)) for k, v in out.items()}
    r["tail"] = cnt(tail) + (exw, 0)
    return r
def load(d):
    r = {}
    for p in glob.glob(os.path.join(d, "ch??-*.md")) + glob.glob(os.path.join(d, "int?-*.md")):
        r[os.path.basename(p).split("-")[0]] = split(p)
    return r
dirs = sys.argv[1:]
data = [load(d) for d in dirs]
print("wk  " + "   ".join("%-22s" % os.path.basename(os.path.abspath(d))[:22] for d in dirs) + "  (all words / without the exercise lists / words outside listings)")
for w, items in W.items():
    row = []; over = False
    for D in data:
        a = b = e = 0
        for stem, secs, opt in items:
            S = D[stem]
            if secs == ALL:
                keys = [k for k in S if k not in opt]
            else:
                keys = [k for k in secs if k not in opt]
                nums = sorted((k for k in S if k not in ("head", "tail")), key=lambda x: int(x.split(".")[1]))
                if nums[0] in secs: keys.append("head")
                if nums[-1] in secs: keys.append("tail")
            for k in S:  # a story scene before an opt section is still read
                if k not in keys and (secs == ALL or k in secs) and S[k][3]:
                    a += S[k][3]; b += S[k][3]
            for k in keys:
                a += S[k][0]; b += S[k][1]; e += S[k][2]
        row.append("%6d / %6d / %6d" % (a, a - e, b)); over = over or a > CEILING
    print("%2d  " % w + "   ".join(row) + ("   OVER %d" % CEILING if over else ""))
