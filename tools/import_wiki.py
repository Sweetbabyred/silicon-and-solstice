#!/usr/bin/env python3
"""Read sphere and origin talents out of an exported wiki page.

    python3 -I tools/import_wiki.py path/to/index.html

Writes tools/content/talents.json. GM notes, chassis lines and open questions
are never copied: only talent cards, player-facing section text and tables are.
"""
import json, pathlib, re, sys
from bs4 import BeautifulSoup, NavigableString

OUT = pathlib.Path(__file__).resolve().parent / "content/talents.json"
soup = BeautifulSoup(pathlib.Path(sys.argv[1]).read_text(encoding="utf8"), "lxml")
for x in soup.select(".gm, .sec-tools, nav, .sec-n, button, script, style"): x.decompose()

KEEP = {"p", "strong", "em", "ul", "ol", "li", "table", "thead", "tbody", "tr", "th", "td", "h3", "h4", "br", "sup", "sub"}
SWAP = {"b": "strong", "i": "em"}

def esc(s): return re.sub(r"\s+", " ", s).replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")
def clean(node):
    """The node's content as plain HTML: no classes, no wiki-only wrappers. Sphere links become {{sphere-id|text}}."""
    out = ""
    for c in node.children:
        if isinstance(c, NavigableString):
            if type(c) is NavigableString: out += esc(str(c))
            continue
        name = SWAP.get(c.name, c.name); inner = clean(c)
        if name == "a" and re.fullmatch(r"#(sphere|combat)-(?!index|enigma)[\w-]+", c.get("href", "")):
            out += "{{" + c["href"][1:] + "|" + inner + "}}"
        elif name in KEEP: out += f"<{name}>{inner.strip() if name != 'td' else inner}</{name}>"
        else: out += inner
    return out
def block(node):
    name = SWAP.get(node.name, node.name)
    return f"<{name}>{clean(node).strip()}</{name}>" if name in KEEP else clean(node).strip()
text = lambda n: re.sub(r"\s+", " ", n.get_text(" ", strip=True)).strip()

FREE_TAGS = ("Base ", "Reference", "Husk build", "Package", "Post")
def talent(t):
    head = t.find("header"); tag = head.select_one(".tags"); tag = text(tag) if tag else ""
    cls = t["class"]
    d = dict(name=text(head.find("h3")), tags=tag, role="talent", spec={}, prereq="", html="")
    if "drawback" in cls: d["role"] = "drawback"
    elif tag.startswith(("Package", "Post")): d["role"] = "package"
    elif "base" in cls or tag.startswith(FREE_TAGS): d["role"] = "base"
    d["legendary"], d["advanced"] = "Legendary" in tag, "[advanced]" in tag
    for c in t.find_all(recursive=False):
        k = c.get("class") or []
        if c.name == "header": continue
        if "spec" in k:
            for row in c.select("div"): d["spec"][text(row.find("dt"))] = text(row.find("dd"))
        elif "prereq" in k: d["prereq"] = re.sub(r"^Prerequisites?:\s*", "", text(c))
        else: d["html"] += block(c)
    return d

out = {"spheres": [], "origins": []}
for a in soup.select("article"):
    i = a["id"]
    if not i.startswith(("sphere-", "combat-", "race-")) or not a.select("div.talent"): continue
    title = text(a.find("h1"))
    if i.startswith("race-"):
        for t in a.select("div.talent"):
            sec = t.find_previous("h3", string=re.compile("^(Potent|Auxiliary|Utility)$"))
            out["origins"].append(dict(talent(t), race={"DEVILs": "DEVIL", "Humans": "Human", "Abnormals": "Abnormal"}.get(title, title)))
        continue
    s = dict(id=i, name=title, kind="combat" if i.startswith("combat-") else "magic", magic=a.get("data-tag", ""), lede=text(a.select_one(".lede")), facts={}, sections=[], talents=[])
    for box in a.select("aside.infobox"):
        for dt in box.select("dt"):
            if text(dt) != "Chassis": s["facts"][text(dt)] = text(dt.find_next_sibling("dd"))
    for sec in a.select("details.sec"):
        rules, names = "", []
        for c in sec.select_one(".sec-body").find_all(recursive=False):
            if "talents" in (c.get("class") or []):
                for t in c.select("div.talent"):
                    d = talent(t); d["section"] = text(sec.find("h2")); s["talents"].append(d); names.append(d["name"])
            elif "xref" in (c.get("class") or []): continue
            else: rules += block(c)
        s["sections"].append(dict(title=text(sec.find("h2")), rules=rules, talents=names))
    out["spheres"].append(s)
OUT.write_text(json.dumps(out, indent=1, ensure_ascii=False) + "\n", encoding="utf8")
n = sum(len(s["talents"]) for s in out["spheres"])
print(len(out["spheres"]), "spheres,", n, "sphere entries,", len(out["origins"]), "origin entries,", n + len(out["origins"]), "in all")
