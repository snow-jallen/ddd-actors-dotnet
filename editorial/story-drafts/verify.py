import sys,re,os,glob
base,new=sys.argv[1],sys.argv[2]
def parts(p):
    t=open(p,encoding="utf8").read(); L=t.split("\n")
    fences=[];heads=[];quotes=[];tables=[];links=set(re.findall(r"\]\((https?://[^)\s]+)\)",t))
    i=0
    while i<len(L):
        m=re.match(r"^(>\s?)?(```+)",L[i])
        if m:
            j=i+1
            while j<len(L) and not re.match(r"^(>\s?)?```+\s*$",L[j]): j+=1
            fences.append("\n".join(L[i:j+1])); i=j+1; continue
        if L[i].startswith("#"): heads.append(L[i])
        if L[i].startswith(">"): quotes.append(L[i])
        if L[i].startswith("|"): tables.append(L[i])
        i+=1
    tail=t[t.index("\n## Summary"):] if "\n## Summary" in t else ""
    return dict(fences=fences,heads=heads,quotes=quotes,tables=tables,links=links,tail=tail,words=len(t.split()),foot=re.findall(r"\[\^[^\]]+\]:?.*",t))
for f in sorted(glob.glob(os.path.join(base,"*.md"))):
    n=os.path.join(new,os.path.basename(f)); a=parts(f); b=parts(n)
    print(os.path.basename(f), "words %d -> %d (%+.0f%%)"%(a["words"],b["words"],100*(b["words"]-a["words"])/a["words"]))
    for k in("fences","heads","quotes","tables","tail","foot"):
        if a[k]!=b[k]:
            if isinstance(a[k],list):
                miss=[x for x in a[k] if x not in b[k]]; add=[x for x in b[k] if x not in a[k]]
                print("   DIFF",k,"missing",len(miss),"added",len(add)); [print("      -",x[:110].replace("\n"," / ")) for x in miss[:4]]; [print("      +",x[:110].replace("\n"," / ")) for x in add[:4]]
            else: print("   DIFF",k)
    if a["links"]-b["links"]: print("   LINKS lost",list(a["links"]-b["links"])[:5])
    if b["links"]-a["links"]: print("   LINKS added",list(b["links"]-a["links"])[:5])
    t=open(n,encoding="utf8").read()
    if "!" in re.sub(r"```.*?```","",t,flags=re.S).replace("![",""): print("   note: exclamation marks outside code:",len(re.findall(r"!(?!\[)",re.sub(r"```.*?```|`[^`]*`","",t,flags=re.S))))
