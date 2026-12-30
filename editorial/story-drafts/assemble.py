#!/usr/bin/env python3
"""Story edition: check one chapter's two drafts and merge them into book/.

    python3 -I editorial/story-drafts/assemble.py ch06        # check and merge one file
    python3 -I editorial/story-drafts/assemble.py all         # every file that has both drafts
    python3 -I editorial/story-drafts/assemble.py --check ch06  # check only, write nothing
    python3 -I editorial/story-drafts/assemble.py --build-only ch06  # check the build track alone

Inputs, all in editorial/story-drafts/:
  base/<file>.md      the standard-edition chapter (never edited)
  <stem>-build.md     the build track: base minus opening hook, prose cut
  <stem>-story.md     story parts, each "<!-- PART n: before section X.y -->" then
                      "## The story: <title>" then plain paragraphs
Output: book/<file>.md. Exit status 1 if any check fails (nothing is written for that file).
"""
import glob, os, re, sys

BUILD_ONLY = False
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))


def parts(text):
    L = text.split("\n")
    fences, heads, quotes, tables = [], [], [], []
    links = set(re.findall(r"\]\((https?://[^)\s]+)\)", text))
    i = 0
    while i < len(L):
        if re.match(r"^(>\s?)?(```+)", L[i]):
            j = i + 1
            while j < len(L) and not re.match(r"^(>\s?)?```+\s*$", L[j]):
                j += 1
            fences.append("\n".join(L[i:j + 1]))
            i = j + 1
            continue
        if L[i].startswith("#"):
            heads.append(L[i])
        if L[i].startswith(">"):
            quotes.append(L[i])
        if L[i].startswith("|"):
            tables.append(L[i])
        i += 1
    tail = text[text.index("\n## Summary"):] if "\n## Summary" in text else ""
    foot = re.findall(r"\[\^[^\]]+\]:?.*", text)
    return dict(fences=fences, heads=heads, quotes=quotes, tables=tables, links=links,
                tail=tail, foot=foot, words=len(text.split()))


def check_build(base, build):
    errs = []
    a, b = parts(base), parts(build)
    for k in ("fences", "heads", "quotes", "tables", "foot"):
        if a[k] != b[k]:
            miss = [x for x in a[k] if x not in b[k]]
            add = [x for x in b[k] if x not in a[k]]
            errs.append("build: %s differ (missing %d, added %d, or reordered)%s%s" % (
                k, len(miss), len(add),
                "".join("\n      - " + x[:120].replace("\n", " / ") for x in miss[:5]),
                "".join("\n      + " + x[:120].replace("\n", " / ") for x in add[:5])))
    if a["tail"] != b["tail"]:
        errs.append("build: text from '## Summary' to the end is not identical to base")
    if a["links"] - b["links"]:
        errs.append("build: links lost: %s" % sorted(a["links"] - b["links"])[:6])
    if b["links"] - a["links"]:
        errs.append("build: links added: %s" % sorted(b["links"] - a["links"])[:6])
    if ":::" in re.sub(r"```.*?```", "", build, flags=re.S).replace(":::person", "").replace(":::external", "").replace(":::event", "").replace(":::command", ""):
        pass
    return errs, a["words"], b["words"]


def read_story(story):
    """Return [(section_id, title, body)] and a list of errors."""
    errs, out = [], []
    chunks = re.split(r"^<!-- PART (\d+): before section ([A-F0-9]+\.\d+) -->\s*$", story, flags=re.M)
    if chunks[0].strip():
        errs.append("story: text before the first PART marker")
    for k in range(1, len(chunks), 3):
        n, sec, body = chunks[k], chunks[k + 1], chunks[k + 2].strip()
        lines = body.split("\n")
        m = re.match(r"^## The story: (.+)$", lines[0])
        if not m:
            errs.append("story part %s: first line must be '## The story: <title>'" % n)
            continue
        rest = "\n".join(lines[1:])
        for pat, what in ((r"^#", "a heading"), (r"^```", "a code fence"), (r"^\s*[-*+] ", "a list"),
                          (r"^\s*\d+\. ", "a numbered list"), (r"^\|", "a table"), (r"^>", "a blockquote"),
                          (r"^:::", "a div fence"), (r"^<!--", "a comment")):
            if re.search(pat, rest, flags=re.M):
                errs.append("story part %s: contains %s" % (n, what))
        if re.search(r"\]\(", rest):
            errs.append("story part %s: contains a link" % n)
        if re.search(r"\[\^", rest):
            errs.append("story part %s: contains a footnote marker" % n)
        if "!" in re.sub(r"`[^`]*`", "", rest):
            errs.append("story part %s: contains an exclamation mark" % n)
        if "\u2014" in rest:
            errs.append("story part %s: contains an em dash" % n)
        out.append((sec, m.group(1), body, len(rest.split())))
    if not out:
        errs.append("story: no parts found")
    return out, errs


def assemble(stem, write=True):
    basef = glob.glob(os.path.join(HERE, "base", stem + "-*.md"))
    if len(basef) != 1:
        return ["no single base file for " + stem], ""
    name = os.path.basename(basef[0])
    bp, sp = os.path.join(HERE, stem + "-build.md"), os.path.join(HERE, stem + "-story.md")
    if BUILD_ONLY:
        if not os.path.exists(bp):
            return ["missing " + os.path.basename(bp)], ""
        base, build = open(basef[0], encoding="utf8").read(), open(bp, encoding="utf8").read()
        errs, bw, cw = check_build(base, build)
        fs = re.search(r"^## ([A-F0-9]+\.\d+) ", build, flags=re.M)
        loose = [l for l in (build[:fs.start()] if fs else "").split("\n")[1:] if l.strip() and not l.startswith(">")]
        if loose:
            errs.append("build: %d lines of opening prose remain before the first section (the hook belongs to the story): %r" % (len(loose), loose[0][:80]))
        return errs, "%s: base %d words, build %d (%+.0f%%)" % (stem, bw, cw, 100.0 * (cw - bw) / bw)
    for p in (bp, sp):
        if not os.path.exists(p):
            return ["missing " + os.path.basename(p)], ""
    base, build, story = (open(p, encoding="utf8").read() for p in (basef[0], bp, sp))
    errs, bw, cw = check_build(base, build)
    sparts, serrs = read_story(story)
    errs += serrs
    is_int = stem.startswith("int")
    lo, hi, total_hi = (180, 1300, 1500) if is_int else (280, 1700, 3800 if stem == 'ch21' else 3400)
    total = sum(p[3] for p in sparts)
    for i, (sec, title, body, w) in enumerate(sparts, 1):
        if not lo <= w <= hi:
            errs.append("story part %d (%s): %d words, wanted %d to %d" % (i, title, w, lo, hi))
    if total > total_hi:
        errs.append("story: %d words in all, limit %d" % (total, total_hi))
    merged = build
    first_sec = re.search(r"^## ([A-F0-9]+\.\d+) ", build, flags=re.M)
    for i, (sec, title, body, w) in enumerate(sparts):
        m = re.search(r"^## %s " % re.escape(sec), merged, flags=re.M)
        if not m:
            errs.append("story: no section '## %s' in the build track" % sec)
            continue
        if i == 0 and first_sec and sec != first_sec.group(1):
            errs.append("story: part 1 must sit before the first numbered section (%s)" % first_sec.group(1))
        merged = merged[:m.start()] + "::: story\n\n" + body + "\n\n:::\n\n" + merged[m.start():]
    secs = [p[0] for p in sparts]
    if len(set(secs)) != len(secs):
        errs.append("story: two parts sit before the same section")
    # The hook must be gone: between the starting-point block and the first story div only blockquotes.
    head = build[:first_sec.start()] if first_sec else ""
    loose = [l for l in head.split("\n")[1:] if l.strip() and not l.startswith(">")]
    if loose:
        errs.append("build: %d lines of opening prose remain before the first section (the hook belongs to the story): %r" % (len(loose), loose[0][:80]))
    info = "%s: base %d words, build %d (%+.0f%%), story %d in %d parts, merged %d (%+.0f%% vs base)" % (
        stem, bw, cw, 100.0 * (cw - bw) / bw, total, len(sparts), len(merged.split()),
        100.0 * (len(merged.split()) - bw) / bw)
    if len(merged.split()) > 1.35 * bw:
        errs.append("size: merged file is %d words, more than 35%% over the base's %d" % (len(merged.split()), bw))
    if re.search(r"\b(Maya|Kofi|Lena|Ingrid|Dez|Rosa|Priya|Arturo|Jun|Noor|Sione|Yuki|Carter|Sullivan|Hayes|Mitchell|Parker|Turner|Reed|Whitlock|Vance|Harris|Tucker|Tanner)\b", story):
        errs.append("story: an old name or a surname appears (first names only; see bible section 0)")
    if not errs and write:
        # Story edition: each chapter's "Further reading" list moves to one back-of-book section
        # (book/97-further-reading.md, written by main), so it is not part of the weekly reading.
        fr = ""
        k = merged.find("\n## Further reading")
        if k >= 0:
            merged, fr = merged[:k].rstrip() + "\n", merged[k:]
            if re.search(r"^## (?!Further reading)|^\[\^", fr, flags=re.M):
                return ["further reading is not the last section"], info
        title = re.search(r"^# (.+)$", merged, flags=re.M).group(1)
        os.makedirs(os.path.join(HERE, "fr"), exist_ok=True)
        with open(os.path.join(HERE, "fr", stem + ".md"), "w", encoding="utf8") as f:
            f.write("## " + title + "\n\n" + fr.replace("\n## Further reading", "", 1).strip() + "\n")
        with open(os.path.join(ROOT, "book", name), "w", encoding="utf8") as f:
            f.write(merged)
    return errs, info


ORDER = ("ch01 inta ch02 intb ch03 ch04 intc ch05 intd ch06 ch07 ch08 ch09 ch10 ch11 ch12 inte "
         "ch13 ch14 ch15 ch16 ch17 ch18 ch19 ch20 ch21 intf").split()


def write_further_reading():
    out = ["# Further reading", "",
           "The sources each chapter and interlude recommends, in the order of the book.", ""]
    for stem in ORDER:
        fp = os.path.join(HERE, "fr", stem + ".md")
        if os.path.exists(fp):
            body = open(fp, encoding="utf8").read().strip()
            if body.count("\n") > 0:
                out += [body, ""]
    with open(os.path.join(ROOT, "book", "97-further-reading.md"), "w", encoding="utf8") as f:
        f.write("\n".join(out))


def main(argv):
    global BUILD_ONLY
    BUILD_ONLY = "--build-only" in argv
    write = "--check" not in argv and not BUILD_ONLY
    stems = [a for a in argv if not a.startswith("--")]
    if stems == ["all"]:
        stems = sorted(os.path.basename(p)[:-len("-story.md")] for p in glob.glob(os.path.join(HERE, "*-story.md")))
    bad = 0
    for s in stems:
        errs, info = assemble(s, write)
        print(info or s)
        for e in errs:
            print("   FAIL " + e)
        if errs:
            bad += 1
        elif write and not BUILD_ONLY:
            print("   ok, wrote book file")
    if write and not BUILD_ONLY:
        write_further_reading()
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
