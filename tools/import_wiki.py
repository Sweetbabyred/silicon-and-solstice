#!/usr/bin/env python3
"""Read talents, feats, traditions, gear, Hypertech and cybernetics out of an exported wiki page.

    python3 -I tools/import_wiki.py path/to/index.html

Writes tools/content/talents.json and tools/content/items.json. GM notes, chassis
lines and open questions are never copied, nor is any page marked GM only
(Exo-Frames): only cards, player-facing section text and tables are.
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

# ---------------------------------------------------------------- stage 3: items.json
page = lambda i: soup.select_one(f"article#{i}")
def sections(i):
    for sec in page(i).select("details.sec"): yield text(sec.find("h2")), sec.select_one(".sec-body")
def cards(i):
    return [dict(talent(t), section=title) for title, body in sections(i) for t in body.select("div.talent")]
def table(i, want=None):
    """Every body row as {column: html}, with the section it came from. The first column is plain text."""
    out = []
    for title, body in sections(i):
        for t in body.select("table"):
            head = [text(x) for x in t.select("thead th")]
            if want and not want(head): continue
            for r in t.select("tbody tr"):
                c = r.find_all("td")
                out.append({"section": title, **{h: (text(x) if n == 0 or h in ("Price", "Weight") else clean(x).strip()) for n, (h, x) in enumerate(zip(head, c))}})
    return out
def after(body, start):
    """The blocks under one h3, up to the next."""
    out, on = "", False
    for c in body.find_all(recursive=False):
        if c.name == "h3": on = text(c).startswith(start)
        elif on and "grid" not in (c.get("class") or []): out += block(c)
    return out

x = {}
x["feats"] = [dict(f, page=label) for i, label in (("feats-combat", "Combat"), ("feats-general", "General"), ("feats-casting", "Casting"), ("feats-metamagic", "Metamagic")) for f in cards(i)]
x["feats"] += [dict(f, page="Hypertech") for f in cards("hypertech") if f["tags"] == "Item creation feat"]
x["relics"] = [f for f in cards("hypertech") if f["tags"] != "Item creation feat"]
x["martial"] = cards("martial-traditions")

x["magic"], x["drawbacks"], x["boons"], x["conversions"] = [], [], [], {}
for title, body in sections("traditions"):
    kind = {"SIN Weaving": "weaving", "Radiation": "radiation"}.get(title)
    if title == "Rules Conversions":
        for li in body.select("li"): x["conversions"][text(li.find("strong")).rstrip(":")] = clean(li).strip()
    if not kind: continue
    h = next(text(e) for e in body.find_all("h3") if text(e).startswith("Defining Drawback"))
    x["drawbacks"].append(dict(name=re.sub(r"^Defining Drawback: |\s*\(.*", "", h), kind=kind, flavor="", html=after(body, "Defining Drawback"), defining=True))
    for t in body.select("table"):
        head = [text(e) for e in t.select("thead th")]
        if head[0] not in ("Drawback", "Boon"): continue
        for r in t.select("tbody tr"):
            c = r.find_all("td")
            x[head[0].lower() + "s"].append(dict(name=text(c[0]), kind=kind, flavor=text(c[1]), html=f"<p>{clean(c[2]).strip()}</p>", defining=False))
    for c in body.select(".card"):
        if not text(c.select_one(".k") or c).startswith("CAM"): continue
        ps = c.find_all("p")
        line = lambda label: next(re.sub(rf"^{label}:\s*", "", text(p)) for p in ps if text(p).startswith(label))
        x["magic"].append(dict(name=text(c.find("h3")), kind=kind, cam=text(c.select_one(".k")).split(": ")[1], html=block(ps[0]), drawbacks=line("Drawbacks"), boons=line("Boons")))

for k, i in (("constant", "constant-gear"), ("activated", "activated-gear"), ("charged", "charged-devices"), ("focus", "foci")): x[k] = cards(i)
x["cybernetics"] = cards("cybernetics")
x["foci"] = table("foci", lambda h: h[0] == "Focus")
x["focusMods"] = table("foci", lambda h: h[0] == "Property")
x["consumables"] = table("consumables", lambda h: h[0] == "Item")
for k, i in (("Arms", "tuned-arms"), ("Armor", "tuned-armor")):
    x["mods" + k] = table(i, lambda h: h[0] == "Mod"); x["samples" + k] = table(i, lambda h: h[0] == "Item")
x["gear"] = [dict(r, page=text(page(i).find("h1"))) for i in ("eq-medicine", "eq-chemtools", "eq-chemweapons", "eq-clothing", "eq-entertainment", "eq-food", "eq-gear", "eq-tools", "eq-kits") for r in table(i, lambda h: h[0] in ("Item", "Drug"))]
# Lodging, fares, services and hirelings are paid for, not carried, so only insurance comes from that page.
x["gear"] += [dict(r, page="Insurance") for r in table("eq-services") if r["section"] == "Reclaimer Insurance"]
x["vehicles"], x["vehicleMods"] = table("eq-vehicles", lambda h: h[0] == "Vehicle"), table("eq-vehicles", lambda h: h[0] == "Mod")
(OUT.parent / "items.json").write_text(json.dumps(x, indent=1, ensure_ascii=False) + "\n", encoding="utf8")
print({k: len(v) for k, v in x.items()})

# ---------------------------------------------------------------- stage 4: classes.json
def tag_parts(t): return [p.strip() for p in t["tags"].split(" · ") if p.strip()]
out4 = []
for a in soup.select('article[id^="class-"]'):
    c = dict(name=text(a.find("h1")), sections=[], archetypes=[])
    for sec in a.select("details.sec"):
        title, body = text(sec.find("h2")), sec.select_one(".sec-body")
        if title in ("Class Details", "Progression", "In the Setting"): continue
        if title == "Archetypes":
            for d in body.select("details.arch"):
                inner = d.select_one(".arch-body")
                c["archetypes"].append(dict(name=text(d.select_one(".arch-name")), line=text(d.select_one(".arch-line")), changes=text(d.select_one(".arch-changes")),
                    html="".join(block(p) for p in inner.find_all("p", recursive=False)), features=[talent(t) for t in inner.select("div.talent")]))
            continue
        blocks = [dict(title="", html="", cards=[])]
        for e in body.find_all(recursive=False):
            if e.name == "h3": blocks.append(dict(title=text(e), html="", cards=[]))
            elif "talents" in (e.get("class") or []): blocks[-1]["cards"] += [talent(t) for t in e.select("div.talent")]
            elif "xref" not in (e.get("class") or []): blocks[-1]["html"] += block(e)
        c["sections"].append(dict(title=title, blocks=blocks))
    out4.append(c)
(OUT.parent / "classes.json").write_text(json.dumps(out4, indent=1, ensure_ascii=False) + "\n", encoding="utf8")
print(len(out4), "classes,", sum(len(b["cards"]) for c in out4 for s in c["sections"] for b in s["blocks"]), "features and options,", sum(len(c["archetypes"]) for c in out4), "archetypes with", sum(len(x["features"]) for c in out4 for x in c["archetypes"]), "features")
