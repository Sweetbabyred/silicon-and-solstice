#!/usr/bin/env python3
"""Turn tools/content/* into Foundry documents in packs-src/*.json.

Edit the content files, run this, then commit both. The release Action
compiles packs-src into the LevelDB compendiums that Foundry loads.
"""
import hashlib, html, json, pathlib, re, sys
ROOT = pathlib.Path(__file__).resolve().parent.parent
C = ROOT / "tools/content"
sys.path.insert(0, str(C)); sys.dont_write_bytecode = True
from classes import CLASSES
from races import RACES

VERSION = json.loads((ROOT / "system.json").read_text())["version"]
A62 = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz"

def fid(*key):
    """A stable 16-character id, so links and re-imports survive every rebuild."""
    n = int(hashlib.sha256("/".join(key).encode()).hexdigest(), 16)
    out = ""
    for _ in range(16):
        n, r = divmod(n, 62); out += A62[r]
    return out

def md(t):
    """The small slice of Markdown the content uses."""
    inline = lambda s: re.sub(r"\*(.+?)\*", r"<em>\1</em>", re.sub(r"\*\*(.+?)\*\*", r"<strong>\1</strong>", html.escape(s, quote=False)))
    out = []
    for block in re.split(r"\n\s*\n|\n(?=### )", t.strip()):
        lines = block.strip().splitlines()
        if lines and lines[0].startswith("### "):
            out.append(f"<h3>{inline(lines.pop(0)[4:])}</h3>")
        if not lines: continue
        if lines[0].startswith("- "):
            out.append("<ul>" + "".join(f"<li>{inline(l[2:])}</li>" for l in lines) + "</ul>")
        else:
            out.append(f"<p>{inline(' '.join(lines))}</p>")
    return "".join(out)

def notes(file):
    d = {}
    for part in re.split(r"^## ", (C / file).read_text(), flags=re.M)[1:]:
        head, body = part.split("\n", 1)
        for name in head.split(";"): d[name.strip()] = body.strip()
    return d

def rows(file):
    section = None
    for line in (C / file).read_text().splitlines():
        if not line.strip() or line.startswith("#"): continue
        if line.startswith("@"): section = line[1:].strip(); continue
        yield section, [x.strip() for x in line.split("|")]

STATS = {"systemId": "silicon-and-solstice", "systemVersion": VERSION, "coreVersion": "13"}
FEAT = {"uses": {"value": 0, "max": 0}, "daily": False, "className": "", "rank": 0, "group": "", "action": "", "cost": "", "points": 0, "free": False}
class Pack:
    def __init__(s, name): s.name, s.docs, s.folders = name, [], {}
    def folder(s, name, color="#f2b043", parent=None):
        key = f"{parent}/{name}" if parent else name
        if key not in s.folders:
            up = s.folder(parent, color) if parent else None
            i = fid(s.name, "folder", key); s.folders[key] = i
            s.docs.append({"_id": i, "_key": f"!folders!{i}", "name": name, "type": "Item", "description": "", "folder": up,
                           "sorting": "m", "sort": len(s.folders) * 100000, "color": color, "flags": {}, "_stats": STATS})
        return s.folders[key]
    def item(s, folder, type, name, img, system):
        if type == "feat": system = {**FEAT, **system}
        i = fid(s.name, name)
        s.docs.append({"_id": i, "_key": f"!items!{i}", "name": name, "type": type, "img": f"icons/svg/{img}.svg", "system": system,
                       "effects": [], "folder": folder, "sort": len(s.docs) * 100000, "ownership": {"default": 0}, "flags": {}, "_stats": STATS})
    def save(s):
        ids = [d["_id"] for d in s.docs]; assert len(ids) == len(set(ids)), "duplicate id"
        (ROOT / "packs-src").mkdir(exist_ok=True)
        (ROOT / f"packs-src/{s.name}.json").write_text(json.dumps(s.docs, indent=1, ensure_ascii=False) + "\n")
        print(s.name, sum(d["_key"].startswith("!items") for d in s.docs), "items")

# ---------------------------------------------------------------- classes
SKILLS = {m[1]: m[0] for m in re.findall(r'^\s+(\w+): \{ label: "([^"]+)", ability', (ROOT / "module/config.mjs").read_text(), re.M)}
KINDS = {"Martial": ("#ff8f3f", "sword"), "Magic": ("#f474c9", "lightning"), "Champion": ("#5ccf6a", "mage-shield")}
ABIL = dict(str="Strength", dex="Dexterity", con="Constitution", int="Intelligence", wis="Wisdom", cha="Charisma")
TALENTS = {"expert": "Expert: a combat talent at every Rank, 20 in all.", "adept": "Adept: a combat talent at every Rank except 4, 8, 12, 16 and 20, 15 in all.",
           "proficient": "Proficient: a combat talent at every odd Rank, 10 in all."}
WIKI = {c["name"]: c for c in json.loads((C / "classes.json").read_text())}
# The one-time choice some classes make at Rank 1: the wiki section it is on, and what the choice is called.
PATHS = {"Reactor": (("Reactor Cores",), "Reactor Core"), "Heliotrope": (("Seasons",), "Season"), "Echo": (("Personas",), "Persona")}
p = Pack("classes")
for c in CLASSES:
    color, img = KINDS[c["kind"]]
    on = set()
    for s in c["cs"].split(", "):
        if s == "Knowledge (all)": on |= {v for k, v in SKILLS.items() if k.startswith("Knowledge")}
        else: on.add(SKILLS[s])
    t = [c["text"], "- **Proficiencies:** " + c["prof"]]
    if c.get("cast"): t.append("- **Casting:** " + c["cast"] + " You gain 2 bonus magic talents at Rank 1 and a magic talent each time your caster level rises.")
    if c["martial"]: t.append("- **Martial tradition:** " + c["martial"])
    if c["prac"]: t.append(f"- **Practitioner modifier:** {ABIL[c['prac']]}. Saves against your combat talents and your {c['name']} features use **DC 10 + half your base attack bonus + your {ABIL[c['prac']]} modifier**.")
    if c["talents"] != "none": t.append("- **Combat talents:** " + TALENTS[c["talents"]])
    if c.get("saves_dc"): t.append("- **Saves:** " + c["saves_dc"])
    if c["bonus"]: t.append("- **Bonus sphere:** " + c["bonus"])
    body = md(t[0]) + md("\n".join(t[1:]))
    body += "<h3>Features by Rank</h3><table><thead><tr><th>Rank</th><th>Features</th></tr></thead><tbody>" + "".join(
        f"<tr><td>{r}</td><td>{html.escape(f, quote=False)}</td></tr>" for r, f in c["feats"]) + "</tbody></table>"
    for s in WIKI[c["name"]]["sections"]:
        if s["title"] in PATHS.get(c["name"], ("",))[0]:
            body += f"<h3>{s['title']}</h3>" + "".join(f"<h4>{b['title']}</h4>{b['html']}" for b in s["blocks"] if b["title"])
    p.item(p.folder(c["kind"], color), "class", c["name"], img, {
        "description": body, "source": "Silicon & Solstice rules", "levels": 1, "role": c["role"], "hd": c["hd"], "bab": c["bab"],
        "saves": {k: k in c["saves"].split() for k in ("fort", "ref", "will")}, "skillsPerRank": c["skills"], "casting": c["casting"],
        "magicType": c["magic"], "combatTalents": c["talents"], "practitioner": c["prac"], "path": "", "bonusSphere": c["sphere"], "bpPerRank": c.get("bp", 0),
        "classSkills": {k: k in on for k in SKILLS.values()}})
    ask = []
    if c["name"] in PATHS:
        titles, label = PATHS[c["name"]]
        ask.append({"key": "path", "label": label, "options": [b["title"] for s in WIKI[c["name"]]["sections"] if s["title"] in titles for b in s["blocks"] if b["title"]]})
    if c["name"] == "Ironclad": ask.append({"key": "package", "label": "Bulwark post", "options": ["Call Out", "Guard", "Hold Ground"]})
    if ask: p.docs[-1]["flags"] = {"silicon-and-solstice": {"ask": ask}}
p.save()

# ---------------------------------------------------------------- races
RIMG = dict(Human="mystery-man", Abnormal="radiation", Beastkin="pawprint", Numen="aura", DEVIL="clockwork")
p = Pack("races")
for r in RACES:
    p.item(None, "race", r["name"], RIMG[r["name"]], {
        "description": md(r["text"]), "source": "Silicon & Solstice rules", "creatureType": r["type"], "size": "medium", "speed": 30,
        "abilityBonus": {k: r["ab"].get(k, 0) for k in ABIL}, "abilityChoice": r.get("choice", 0),
        "augmented": r.get("augmented", False), "construct": r.get("construct", False), "languages": r["langs"]})
p.save()

# ---------------------------------------------------------------- weapons
BALLISTIC = {"Sidearm", "Handgun", "Trench Gun", "Double-Barreled Trench Gun", "Rifle", "Light Automatic Sidearm", "Heavy Automatic Handgun",
             "Rondo-Class Revolver", "Autoloader", "Breach Pistol", "Automatic Rifle", "Carbine", "Combat Shotgun", "Marksman Rifle"}
FAMILY = {
 "crude": "Vast-made or pre-Collapse. Cheap, with no Modern tag.",
 "mono": "A monomolecular edge. It never runs dry, cannot be hacked, and power scans such as Scan's Tech Sweep do not find it.",
 "chain": "Bigger dice, always Deadly, and a maneuver that fits the shape. Loud and brutal.",
 "power": "A field-edged blade or spike that cuts through armor.",
 "kinetic": "A bludgeon that drives impact through armor.",
 "hardlight": "An energy weapon. It deals electricity or fire, whichever the target resists more, targets touch AC, and adds no Strength to damage.",
 "ballistic": "A modern gun. It has no electronics.",
 "bio": "A grown, living weapon that regenerates."}
RULES = {
 "Automatic": "Can fire a burst that attacks every creature in a line, using 10 charges or rounds. In a full attack, it fires one burst per attack it has, if it has the ammunition.",
 "Semi-automatic": "In a full attack, fires twice, as Rapid Shot, with −2 on both attacks.",
 "Unwieldy": "You can attack with it only once per round: never as part of a full attack or any other action that makes more than one attack, and never for an attack of opportunity. A burst or a line counts as one attack.",
 "Bio": "It has Regeneration 1 (acid or fire), cannot be hacked, and can be healed by Radiation but not repaired by Patch.",
 "Rare": "You cannot just walk into a shop for one. It takes a supplier, a license or a contact in the Vast, and the GM decides what is available."}
IMG = dict(crude="target", mono="sword", chain="sword", power="sword", kinetic="combat", hardlight="light", ballistic="target", bio="biohazard", sin="aura", heavy="explosion", other="target")
NO_ROLL = {"Flamer", "Screamer", "Cryo Cannon"}
def family(name, prof, sp):
    if prof == "Heavy": return "heavy"
    if "Crude" in sp: return "crude"
    if "SIN" in sp: return "sin"
    if "Bio" in sp: return "bio"
    if "Hardlight" in name: return "hardlight"
    if name in BALLISTIC: return "ballistic"
    if name.startswith("Mono"): return "mono"
    if "hain" in name or name == "Massacre Blade": return "chain"
    if name.startswith("Power"): return "power"
    if "Kinetic" in name or name == "Worldbreaker Greatsword": return "kinetic"
    return "other"
W = notes("weapon-notes.md"); used = set()
p = Pack("weapons")
for section, r in rows("weapons.txt"):
    prof, hand, kind = section.split(" / ")
    name, cost, dmg, crit, rng, cap, use, wt, dtype, special = r
    sp = special.split(", ")
    fam = family(name, prof, sp)
    num = lambda k: next((int(x.split()[-1]) for x in sp if x.startswith(k)), 0)
    main, _, off = dmg.partition("/")
    energy = "Energy" in sp or name == "Tangle Gun"   # both roll against touch AC
    props = [x for x in sp if x not in ("Modern", "Crude", "Energy") and not x.startswith(("Penetrating", "Burn-through"))]
    if off: props.append(f"second end {off}")
    if name in NO_ROLL: props.append("no attack roll")
    if name == "Tangle Gun": props.append("no damage")
    cr, cm = 20, 1
    if crit != "-":
        a, _, b = crit.rpartition("x"); cm = int(b); cr = int(a.strip("/")) if a else 20
    amount, per = 0, "round"
    if use != "-": amount, per = int(use.split("/")[0]), use.split("/")[1]
    elif cap != "-": amount, per = 1, "attack"        # ammunition: a round a shot
    text = md(W[name]) if name in W else f"<p>{html.escape(FAMILY[fam], quote=False)}</p>" if fam in FAMILY else ""
    used |= {name} & W.keys()
    text += "".join(f"<p><strong>{k}.</strong> {html.escape(v, quote=False)}</p>" for k, v in RULES.items() if k in sp)
    if name == "Compound Bow (+X)": text += "<p><strong>Strength Rating.</strong> Works as in Pathfinder. The price shown is the starting price; set the Strength bonus in Damage bonus.</p>"
    melee = kind == "melee"
    p.item(p.folder(prof + " Weapons"), "weapon", name, IMG[fam], {
        "description": text, "source": "Silicon & Solstice rules", "quantity": 1, "weight": float(wt) if "." in wt else int(wt), "cost": int(cost), "equipped": False,
        "family": fam, "proficiency": prof.lower(), "handedness": hand, "rangeType": kind, "range": "" if rng == "-" else rng,
        "damage": "0" if main == "-" else main, "damageType": "" if dtype == "-" else dtype, "critRange": cr, "critMult": cm,
        "charges": {"value": 0 if cap == "-" else int(cap), "max": 0 if cap == "-" else int(cap)}, "usage": amount, "usagePer": per,
        "modern": "Modern" in sp, "energy": energy, "penetrating": num("Penetrating"), "burnThrough": num("Burn-through"), "properties": ", ".join(props),
        "enhancement": 0, "attackAbility": "", "damageAbility": "str" if melee and not energy else "none",
        "damageMult": "1.5" if melee and hand == "two" and not energy and not off else "1", "attackBonus": 0, "damageBonus": 0, "proficient": True})
for _, (name, cost, ch, summ) in rows("ammo.txt"):
    used |= {name} & W.keys()
    cell = "Cell" in name
    p.item(p.folder("Ammunition and Cells"), "gear", name, "lightning" if cell else "item-bag", {
        "description": f"<p><em>{html.escape(summ, quote=False)}</em></p>" + (md(W[name]) if name in W else ""), "source": "Silicon & Solstice rules", "quantity": 1, "weight": 0,
        "cost": int(cost), "equipped": False, "category": "Energy cell" if cell else "Ammunition", "charges": {"value": int(ch), "max": int(ch)}})
assert used == W.keys(), W.keys() - used
p.save()

# ---------------------------------------------------------------- armor
N = notes("armor-notes.md"); used = set()
TITLES = {"Light": "Light Armor: Synsuits", "Medium": "Medium Armor: Outerwear", "Heavy": "Heavy Armor: Armorsuits", "Shield": "Shields", "Mod": "Tech Mods"}
p = Pack("armor")
for section, r in rows("armor.txt"):
    f, name = p.folder(TITLES[section]), r[0]; used.add(name)
    if section == "Mod":
        p.item(f, "gear", name, "upgrade", {"description": md(N[name]), "source": "Silicon & Solstice rules", "quantity": 1, "weight": 0, "cost": int(r[1]), "equipped": False,
               "category": f"Tech mod · {r[2]}", "charges": {"value": 0, "max": 0}}); continue
    _, cost, bonus, dex, acp, sf, wt, cap, special = r
    p.item(f, "armor", name, "mage-shield" if "Hardlight" in special else "shield" if section == "Shield" else "statue", {
        "description": md(N[name]), "source": "Silicon & Solstice rules", "quantity": 1, "weight": int(wt), "cost": int(cost), "equipped": False, "category": section.lower(),
        "armorBonus": int(bonus), "enhancement": 0, "maxDex": None if dex == "-" else int(dex), "acp": int(acp), "spellFailure": int(sf),
        "touch": "Hardlight" in special, "material": "standard", "charges": {"value": 0 if cap == "-" else int(cap), "max": 0 if cap == "-" else int(cap)},
        "mods": "", "properties": special, "proficient": True})
assert used == N.keys(), used ^ N.keys()
p.save()

# ---------------------------------------------------------------- talents (from tools/import_wiki.py)
D = json.loads((C / "talents.json").read_text())
PACK = {"magic": "magic-talents", "combat": "combat-talents"}
MAGIC = {"shared": ("Shared", "#f2b043"), "weave": ("Weaving", "#45d0b3"), "rad": ("Radiation", "#b9d84a"), "martial": ("", "#ff8f3f")}
ROLE_IMG = {"sphere": "aura", "base": "book", "package": "chest", "talent": "upgrade", "drawback": "hazard"}
sphere_id = {s["id"]: fid(PACK[s["kind"]], s["id"]) for s in D["spheres"]}
kind_of = {s["id"]: s["kind"] for s in D["spheres"]}
def link(h):
    def one(m):
        i, label = m[1], m[2]
        return f"@UUID[Compendium.silicon-and-solstice.{PACK[kind_of[i]]}.Item.{sphere_id[i]}]{{{re.sub('<[^>]+>', '', label)}}}" if i in sphere_id else label
    return re.sub(r"\{\{([\w-]+)\|(.*?)\}\}", one, h)
def specline(t, skip=("Action", "Cost")):
    bits = [f"<strong>{k}:</strong> {html.escape(v, quote=False)}" for k, v in t["spec"].items() if k not in skip]
    return f"<p>{' · '.join(bits)}</p>" if bits else ""
def tidy(tag, extra=""):
    for w in ("Legendary", "Base ability", "[advanced]", "Drawback", "Package · ", "Package"): tag = tag.replace(w, "")
    return " ".join(x for x in (extra, re.sub(r"\s+", " ", tag).strip()) if x)
def system(t, sphere, kind, role, desc, extra=""):
    return {"description": desc, "source": "Silicon & Solstice rules", "sphere": sphere, "kind": kind, "role": role, "tags": tidy(t["tags"], extra),
            "free": role in ("base", "package", "drawback"), "legendary": t["legendary"], "advanced": t["advanced"],
            "action": t["spec"].get("Action", ""), "cost": t["spec"].get("Cost", ""), "prerequisites": t["prereq"]}

for kind in ("magic", "combat"):
    p = Pack(PACK[kind])
    order = {"shared": 0, "weave": 1, "rad": 2, "martial": 0}
    for s in sorted((s for s in D["spheres"] if s["kind"] == kind), key=lambda s: (order[s["magic"]], s["name"])):
        label, color = MAGIC[s["magic"]]
        f = p.folder(f"{s['name']} ({label})" if label else s["name"], color)
        by = {t["name"]: t for t in s["talents"]}
        body = f"<p><em>{html.escape(s['lede'], quote=False)}</em></p>"
        if s["facts"]: body += "<ul>" + "".join(f"<li><strong>{k}:</strong> {html.escape(v, quote=False)}</li>" for k, v in s["facts"].items()) + "</ul>"
        for sec in s["sections"]:
            rules = re.sub(r"(<h3>[^<]*</h3>)+(?=<h3>|$)", "", sec["rules"])   # headings that only introduced talent cards
            rules = rules.replace("<h3>", "<h4>").replace("</h3>", "</h4>")
            cards = ""
            for t in (by[n] for n in sec["talents"] if by[n]["role"] in ("base", "package")):
                bits = [f"<strong>{k}:</strong> {html.escape(v, quote=False)}" for k, v in t["spec"].items()]
                note = tidy(t["tags"]) or ("Package" if t["role"] == "package" else "")
                cards += f"<h4>{html.escape(t['name'], quote=False)}{f' ({html.escape(note, quote=False)})' if note else ''}</h4>" + (f"<p>{' · '.join(bits)}</p>" if bits else "") + t["html"]
            if rules or cards: body += f"<h3>{html.escape(sec['title'], quote=False)}</h3>{rules}{cards}"
        blank = {"tags": "", "legendary": False, "advanced": False, "spec": {}, "prereq": ""}
        p.item(f, "talent", f"{s['name']} Sphere", ROLE_IMG["sphere"], system(blank, s["name"], kind, "sphere", link(body), label))
        p.docs[-1]["_id"] = sphere_id[s["id"]]; p.docs[-1]["_key"] = f"!items!{sphere_id[s['id']]}"
        for t in s["talents"]:
            only = "Weaving" if "SIN Weaving" in t["section"] else "Radiation" if t["section"].startswith("Radiation") else ""
            p.item(f, "talent", t["name"], "sun" if t["legendary"] else ROLE_IMG[t["role"]], system(t, s["name"], kind, t["role"], link(specline(t) + t["html"]), only if s["magic"] == "shared" else ""))
            i = fid(p.name, s["id"], t["name"]); p.docs[-1]["_id"] = i; p.docs[-1]["_key"] = f"!items!{i}"
    p.save()

p = Pack("origin-talents")
for o in D["origins"]:
    f = p.folder(o["race"])
    degen = o["tags"] == "Degeneration"
    p.item(f, "talent", o["name"], "hazard" if degen else "upgrade", dict(system(o, o["race"], "origin", "drawback" if degen else "talent", link(specline(o) + o["html"])), free=True))
    i = fid(p.name, o["race"], o["name"]); p.docs[-1]["_id"] = i; p.docs[-1]["_key"] = f"!items!{i}"
p.save()

# ================================================================ stage 3 (from tools/import_wiki.py)
X = json.loads((C / "items.json").read_text())
SRC = "Silicon & Solstice rules"
esc = lambda s: html.escape(s, quote=False)
bare = lambda h: html.unescape(re.sub(r"<[^>]+>", "", re.sub(r"\{\{[\w-]+\|(.*?)\}\}", r"\1", h)))
def spec(d): return f"<p>{' · '.join(f'<strong>{k}:</strong> {v}' for k, v in d.items() if v and v != '—')}</p>"
def price(s):
    """The lowest price in the text, or 0 when it is not for sale by the piece."""
    m = re.search(r"\d[\d,]*", s) if re.search(r"\d[\d,]* ℂ𝕣|\d (?:to|or|/) ", s) else None
    return int(m[0].replace(",", "")) if m else 0
def tiers(s):
    """'+2: 400,000 · +4: 1,600,000 ℂ𝕣' as a list, for items sold at several strengths."""
    t = [dict(label=re.sub(r"^Electricity ", "", a.strip()), cost=int(b.replace(",", ""))) for a, b in re.findall(r"([^·:]+): ([\d,]+)", s)]
    return t if len(t) > 1 else []
def pounds(s):
    s = s.replace("about ", ""); m = re.match(r"(\d+) (\d)/(\d)|(\d)/(\d)|(\d+)", s)
    if not m: return 0
    return int(m[1]) + int(m[2]) / int(m[3]) if m[1] else int(m[4]) / int(m[5]) if m[4] else int(m[6])
def put(p, folder, type, name, img, system, flags=None, key=None):
    """Like Pack.item, but with drop instructions, and an id that can tell two entries of one name apart."""
    p.item(p.folder(*folder) if isinstance(folder, tuple) else p.folder(folder), type, name, img, system)
    if flags: p.docs[-1]["flags"] = {"silicon-and-solstice": flags}
    if key: i = fid(p.name, key, name); p.docs[-1]["_id"] = i; p.docs[-1]["_key"] = f"!items!{i}"
nth = lambda s: int(re.match(r"\d+", s)[0])
WEAVE, RADC = "#45d0b3", "#b9d84a"

# ---------------------------------------------------------------- feats
p = Pack("feats")
FCOL = {"Combat": "#ff8f3f", "General": "#f2b043", "Casting": "#f474c9", "Metamagic": "#f474c9", "Hypertech": WEAVE}
for f in X["feats"]:
    put(p, (f"{f['page']}: {f['section']}", FCOL[f["page"]]), "feat", f["name"], "upgrade", {
        "description": link((specline(f, ()) if f["spec"] else "") + f["html"]), "source": SRC, "category": "feat", "tags": f["tags"], "prerequisites": f["prereq"], "uses": {"value": 0, "max": 0}})
p.save()

# ---------------------------------------------------------------- traditions
p = Pack("traditions")
MT = {"weaving": ("Weaving", WEAVE), "radiation": ("Radiation", RADC)}
def tradition(desc, tags, prereq=""):
    return {"description": link(desc), "source": SRC, "category": "tradition", "tags": tags, "prerequisites": prereq, "uses": {"value": 0, "max": 0}}
CONV = {"Draining Casting": "Draining Casting", "Deathful Magic": "Deathful Magic", "Center of Power": "Center of Power and crits", "Somatic Casting": "Spell failure"}
def option_text(o):
    flavor = f"<p><em>{esc(o['flavor'])}</em></p>" if o["flavor"] else ""
    return flavor + o["html"] + (f"<p>{X['conversions'][CONV[o['name']]]}</p>" if o["name"] in CONV else "")
OPT = {(o["kind"], o["name"]): o for o in X["drawbacks"] + X["boons"]}
SPB = {"6 levels": 1, "3 levels": 2, "1.5 levels": 4}   # which row of the leftover-drawback table a sample uses
for t in X["magic"]:
    label, color = MT[t["kind"]]
    body = t["html"] + f"<p><strong>Casting ability:</strong> {esc(t['cam'])}</p>"
    draws = [d.strip() for d in t["drawbacks"].split(",")]; boons, points = [], 0
    for bn in re.split(r"[;,] (?!\+1 per)", t["boons"]):
        m = re.search(r"per ([\d.]+ levels)", bn)
        if m: points = SPB[m[1]]
        else: boons.append(bn)
    assert len(draws) == 2 * len(boons) + points, t["name"]          # each boon costs two general drawbacks
    for title, group in (("Drawbacks", draws), ("Boons", boons)):
        if not group: continue
        body += f"<h3>{title}</h3>"
        for g in group:
            o = OPT[(t["kind"], re.sub(r" \(.*", "", g))]
            body += f"<h4>{esc(g)}</h4>" + (o["html"] if o.get("defining") else re.sub(r"^<p><em>.*?</em></p>", "", option_text(o)))
    if points: body += f"<p><strong>Bonus spell points:</strong> {esc(t['boons'].split('; ')[-1])}, from {points} leftover drawback{'s' * (points > 1)}.</p>"
    put(p, (f"{label} traditions", color), "feat", t["name"], "book", tradition(body, f"{label} · {t['cam'].split(' ')[0]}"),
        {"magic": {"type": t["kind"], "ability": {"Intelligence": "int", "Wisdom": "wis", "Charisma": "cha"}[t["cam"].split(" ")[0]], "fortified": "Fortified Casting" in boons,
                   "drawbacks": ", ".join(draws), "boons": ", ".join(boons), "leftover": points}})

COMBAT = {s["name"]: s for s in D["spheres"] if s["kind"] == "combat"}
def cid(sphere, talent=None):
    """A combat talent's id in its pack, or the sphere's own entry."""
    s = COMBAT[sphere]
    if talent is None: return sphere_id[s["id"]]
    assert any(t["name"] == talent for t in s["talents"]), (sphere, talent)
    return fid("combat-talents", s["id"], talent)
def one(label, ids): return {"label": label, "items": ids}
def loadout(s):
    if s.startswith("Any one (discipline)"): return [one(t["name"], [cid("Loadout", t["name"])]) for t in COMBAT["Loadout"]["talents"] if t["tags"] == "(discipline)"]
    return [one(n, [cid("Loadout", n)]) for n in s.split(" or ")]
def sphere_options(s):
    """'Freerun , with the Vault package' as choices, each a sphere and its package. An unnamed package becomes a choice."""
    out = []
    s = s.replace(" (choose one)", "")
    named = re.match(r"(.+?) ?,? with the (.+?) (?:package|post)", s)
    extra = ["Rad Flush"] if "Rad Flush as its mix" in s else []
    for sp in ([named[1].strip()] if named else re.split(r", | or ", s)):
        packs = named[2].split(" or ") if named else [t["name"] for t in COMBAT[sp]["talents"] if t["role"] == "package"] or [None]
        for k in packs: out.append(one(sp + (f" ({k})" if k else ""), [cid(sp)] + ([cid(sp, k)] if k else []) + [cid(sp, e) for e in extra]))
    return out
def bonus(s, spheres):
    n = re.sub(r" \([^)]*\)$|, for .*", "", s)
    home = [sp for sp in [*spheres, "Loadout"] if any(t["name"] == n for t in COMBAT[sp]["talents"])]
    assert len(home) == 1, (s, spheres, home)
    return [one(n, [cid(home[0], n)])]
for t in X["martial"]:
    sp = t["spec"]
    a, b = sp["Loadout"].split(", ")
    so = sphere_options(sp["Sphere"]); names = {o["label"].split(" (")[0] for o in so}
    grants = [one("Loadout", [one("Loadout", [cid("Loadout")])]), one("Loadout talent (from Kit)", loadout(a)), one("Second Loadout talent", loadout(b)), one("Sphere", so)]
    if "Variable" in sp: grants.append(one("Variable", [o for v in sp["Variable"].split(", or ") for o in sphere_options(v)]))
    else: grants.append(one("Bonus talent", bonus(sp["Bonus talent"], names)))
    put(p, (f"Martial: {t['section']}", "#ff8f3f"), "feat", t["name"], "combat", tradition(specline(t) + t["html"], "Martial", t["prereq"]),
        {"martial": True, "grants": [{"label": g["label"], "options": g["items"]} for g in grants]})
for group, key, img in (("drawbacks", "Drawback", "hazard"), ("boons", "Boon", "aura")):
    for o in X[group]:
        label, color = MT[o["kind"]]
        put(p, (f"{label} {group}", color), "feat", o["name"], img, tradition(option_text(o), f"{label} · {'Defining drawback' if o.get('defining') else key}"), key=o["kind"] + group)
p.save()

# ---------------------------------------------------------------- Hypertech
SLOT = {"None": "none", "Loaded": "none", "Neural": "none", "Orbiter": "orbiter", "Held": "held"}
def slot(s): w = s.split(" ")[0]; return SLOT.get(w, w.lower())
def hyper(category, desc, cost, tag="", s="", cl=0, uses=0, effect="", daily=False):
    return {"description": link(desc), "source": SRC, "quantity": 1, "weight": 0, "cost": cost, "equipped": False, "category": category, "slot": slot(s) if s else "none",
            "casterLevel": cl, "charges": {"value": uses, "max": uses}, "daily": daily, "keyed": "", "woven": "[Woven]" in tag, "irradiated": "[Irradiated]" in tag, "effect": effect}
p = Pack("hypertech")
for key, folder, img in (("constant", "Constant Gear", "aura"), ("activated", "Activated Gear", "lightning"), ("charged", "Charged Devices", "explosion"), ("focus", "Named Foci", "eye"), ("relics", "Relics", "sun")):
    for f in X[key]:
        sp = f["spec"]; n = sp.get("Uses", ""); uses = 0; daily = False; effect = ""
        if n.endswith("/day"): uses, daily, effect = int(n[0]), True, n
        elif n: effect = n
        m = re.search(r"(\d+) charges?$", sp.get("Holds", ""))
        if m: uses, effect = int(m[1]), sp["Holds"]
        if "Bonus" in sp:
            effect = sp["Bonus"]; m = re.search(r"Reservoir \((\d)\)", effect)
            if m: uses, daily = int(m[1]), True
        if sp.get("Action"): effect += f" · {sp['Action']} action"
        if "Tuned Armor" in f["tags"]: continue          # Warden's Aegis is a shield you wear; built with the samples below
        lead = spec({k: esc(v) for k, v in sp.items()})
        t = tiers(sp["Price"])
        put(p, folder, "hypertech", f["name"], img, hyper({"relics": "other"}.get(key, key), lead + f["html"], t[0]["cost"] if t else price(sp["Price"]), f["tags"], sp.get("Slot", "Held" if key == "charged" else ""), nth(sp["CL"]), uses, effect, daily), {"tiers": t} if t else None)
for f in X["foci"]:
    t = [dict(label=f"+{n}", cost=200000 * n * n, cl=3 * n) for n in range(1, 6)]
    put(p, "Standard Foci", "hypertech", f["Focus"], "eye", hyper("focus", spec({"Sphere": f["Sphere"], "Slot": f["Slot"], "Price": "+1 for 200,000 ℂ𝕣, up to +5 for 5,000,000 ℂ𝕣"}) +
        f"<p>Your caster level with {f['Sphere']} gains an enhancement bonus of +1 to +5. A standard Focus carries that bonus and nothing else, and its caster level is at least 3 × the bonus.</p>", 200000, f["Tag"], f["Slot"], 3, 0, f"{f['Sphere']} caster level"), {"tiers": t})
for f in X["focusMods"]:
    put(p, "Focus Properties", "hypertech", f["Property"], "upgrade", hyper("focus", spec({"Tag": f["Tag"], "Counts as": f["Counts as"]}) + f"<p>{f['Effect']}</p>", price(f["Counts as"]), f["Tag"], effect=f"Counts as {f['Counts as']}" if "ℂ" not in f["Counts as"] else bare(f["Counts as"])), key="property")
for f in X["consumables"]:
    name = re.sub(r" \[.*", "", f["Item"]); tag = f["Item"] + {"Code Chips": "[Woven]", "Isotope Capsules": "[Irradiated]"}.get(f["section"], "")
    put(p, f["section"], "hypertech", name, "pill" if f["section"] == "Injectors" else "item-bag", hyper("consumable", spec({"CL": f["CL"], "Complexity": f["Complexity"], "Price": f["Price"]}) + f"<p>{f['Effect']}</p>", price(f["Price"]), tag, "", nth(f["CL"]), 0, f["section"][:-1]))
for k, cat, folder in (("modsArms", "tunedArms", "Weapon Mods"), ("modsArmor", "tunedArmor", "Armor and Shield Mods")):
    for f in X[k]:
        flat = "ℂ" in f["Counts as"]
        put(p, folder, "hypertech", f["Mod"], "upgrade", hyper(cat, spec({"Tag": f["Tag"], "Price" if flat else "Counts as": f["Counts as"]}) + f"<p>{f['Effect']}</p>", price(f["Counts as"]) if flat else 0, f["Tag"], effect="" if flat else f"Counts as {bare(f['Counts as'])}"), key=k)
def base_item(pack, name):
    return next(json.loads(json.dumps(d)) for d in json.loads((ROOT / f"packs-src/{pack}.json").read_text()) if d["name"] == name and "Item" not in d.get("sorting", ""))
MODS = {k: {m["Mod"]: m["Effect"] for m in X[k]} for k in ("modsArms", "modsArmor")}
for k, pack, mods, folder in (("samplesArms", "weapons", "modsArms", "Sample Tuned Arms"), ("samplesArmor", "armor", "modsArmor", "Sample Tuned Armor")):
    for f in X[k]:
        built = bare(f["Built on"]); bn = re.sub(r" \([\d,]+ ℂ𝕣\)$", "", built).replace("SIN Weapon, Medium", "SIN Weapon (Medium)")
        d = base_item(pack, bn); s = d["system"]; tuning = bare(f["Tuning"]); s["enhancement"] = int(tuning[1])
        names = re.split(r", ", tuning[3:]); s["cost"] = price(f["Price"]); s["properties"] = ", ".join(x for x in (s["properties"], *names) if x)
        s["description"] = link(spec({"Built on": built, "Tuning": tuning, "Price": f["Price"]}) + "".join(f"<p><strong>{esc(n)}.</strong> {MODS[mods][re.sub(r' [(].*', '', n)]}</p>" for n in names)) + s["description"]
        put(p, folder, d["type"], f["Item"], d["img"].split("/")[-1][:-4], s)
wa = next(f for f in X["focus"] if "Tuned Armor" in f["tags"]); d = base_item("armor", "Large Aegis"); s = d["system"]
s.update(enhancement=1, cost=price(wa["spec"]["Price"]), description=link(spec({k: esc(v) for k, v in wa["spec"].items()}) + wa["html"]) + s["description"], properties=", ".join(x for x in (s["properties"], "+1 Lattice Focus") if x))
put(p, "Sample Tuned Armor", "armor", wa["name"], d["img"].split("/")[-1][:-4], s)
p.save()

# ---------------------------------------------------------------- cybernetics
p = Pack("cybernetics")
GRADE = {"Trinket": ("trinket", "Trinkets"), "Minor implant": ("minor", "Minor Implants"), "Major cybernetic": ("major", "Major Cybernetics"), "Neural port": ("chip", "Talent Chips")}
for g in GRADE:
    for f in X["cybernetics"]:
        tag, kind = f["tags"].split(" · ")
        if kind != g: continue
        sp = f["spec"]; t = tiers(sp["Price"]); grade, folder = GRADE[g]
        put(p, folder, "cybernetic", f["name"], "radiation" if "Irr" in tag else "clockwork" if grade == "trinket" else "upgrade", {
            "description": link(spec({k: esc(v) for k, v in sp.items()}) + f["html"]), "source": SRC, "grade": grade, "slot": slot(sp["Slot"]), "installed": True, "woven": "[Woven]" in tag, "irradiated": "[Irradiated]" in tag,
            "cost": t[0]["cost"] if t else price(sp["Price"]), "effect": sp["Slot"] if "(" in sp["Slot"] else ""}, {"tiers": t} if t else None)
p.save()

# ---------------------------------------------------------------- gear
p = Pack("gear")
GIMG = {"Medicine": "pill", "Chemical Tools": "acid", "Chemical Weapons": "explosion", "Clothing": "item-bag", "Entertainment": "dice-target", "Food and Drink": "tankard", "Reclaiming Gear": "item-bag", "Tools": "anchor", "Kits": "chest", "Insurance": "heal"}
for f in X["gear"]:
    raw = f.get("Item") or f["Drug"]; m = re.search(r" \((Restricted|Illegal)\)$", raw); status = m[1] if m else ""
    name = raw[:m.start()] if m else raw
    n = re.search(r" \((\d+)\)$", name); n = int(n[1]) if n else 0
    lead = {"Price": f["Price"], "Weight": f.get("Weight", ""), "Craft DC": f.get("Craft DC", ""), "Form": f.get("Form", ""), "Status": f.get("Status") or status, "Addiction": f.get("Addiction", "")}
    put(p, f["page"], "gear", name, GIMG[f["page"]], {"description": link(spec(lead) + f"<p>{f['Effect']}</p>"), "source": SRC, "quantity": 1, "weight": pounds(f.get("Weight", "")), "cost": price(f["Price"]), "equipped": False,
        "category": f["section"].replace("Reclaimer Insurance", "Insurance") + (f" · {status}" if status else ""), "charges": {"value": n, "max": n}})
for f in X["vehicles"]:
    lead = {k: v for k, v in f.items() if k not in ("section", "Vehicle", "Notes")}
    put(p, "Vehicles", "gear", f["Vehicle"], "wing", {"description": link("<ul>" + "".join(f"<li><strong>{k}:</strong> {v}</li>" for k, v in lead.items() if v != "—") + f"</ul><p>{f['Notes']}</p>"), "source": SRC, "quantity": 1, "weight": 0,
        "cost": price(f["Price"]), "equipped": False, "category": f"Vehicle · {bare(f['Package'])}", "charges": {"value": 0, "max": 0}})
for f in X["vehicleMods"]:
    m = re.search(r" \((Restricted|Illegal)\)$", f["Mod"]); status = m[1] if m else ""
    put(p, "Vehicle Mods", "gear", f["Mod"][:m.start()] if m else f["Mod"], "upgrade", {"description": link(spec({"Price": f["Price"], "Status": status}) + f"<p>{f['Effect']}</p>"), "source": SRC, "quantity": 1, "weight": 0,
        "cost": price(f["Price"]), "equipped": False, "category": "Vehicle mod" + (f" · {status}" if status else ""), "charges": {"value": 0, "max": 0}})
p.save()

# ================================================================ stage 4: class features and archetypes
CF, AR = Pack("class-features"), Pack("archetypes")
KIND = {c["name"]: KINDS[c["kind"]] for c in CLASSES}
# Rules tables sit on the feature that uses them: (class, section, block) -> feature.
TABLES = {("Reactor", "Heat", ""): "Heat", ("Heliotrope", "Light", ""): "Stored Light", ("Bastion", "Barrier Grid", ""): "Barrier Grid", ("Sinblade", "Living Edge and Iterate", ""): "Iterate",
          ("Chimera", "Breakout, Genome and Overgrowth", ""): "Overgrowth", ("Sys-Op", "Root and Console", ""): "Root", ("Strategist", "Legwork, Intel and Suspicion", "Security DC"): "Legwork",
          ("Strategist", "Legwork, Intel and Suspicion", "Intel"): "Intel", ("Strategist", "Legwork, Intel and Suspicion", "Suspicion"): "Suspicion"}
PICKS = {"Frame mod", "Discharge", "Known Ground", "Field Craft", "Gambit", "Scheme", "Vent", "Command", "Major command", "Root command", "Cultivar", "Ghost mod", "Procedure", "Routine", "Doctrine", "Genome trait", "Breakout trait"}
AUTO = {"Opening", "Call", "Ghost ability"}
# What an archetype does beyond trading features, read off its feature text.
EFFECTS = {
    "Gun Platform": {"move": {"Hardpoints": 1}},
    "Scrap Knight": {"points": {"Frame mod": [7, 7, 12, 17]}},
    "Skyjack": {"grants": [["Jump-Jets", 1, True], ["Thrusters", 5, True]]},
    "Caravan Warden": {"move": {"Known Ground": 5}, "skip": {"Known Ground": 1}},
    "Ruin Runner": {"grants": [["Ruins", 1, False]], "classChanges": {"classSkills": {"disableDevice": True}}},
    "Architect of Ruin": {"classChanges": {"magicType": "weaving"}},
    "Scrubber": {"grants": [["Take the Dose", 2, False], ["Bleed-Off", 11, True]]},
    "Daemon Admin": {"skip": {"Command": 1}, "talents": [["magic-talents", "Daemonology Sphere"], ["magic-talents", "DAEMON Companion"]]},
    "Dawnbringer": {"skip": {"Cultivar": 2}},
    "Agronomist": {"grants": [["Hydroponics", 2, True]]},
    "Gravetender": {"sphere": "Necrosis"},
    "Lamplighter": {"sphere": "Radiance"},
    "Nullifier": {"classChanges": {"casting": "none", "magicType": "none", "combatTalents": "adept"}},
    "Lab-Grown": {"points": {"Genome trait": [1, 4, 8, 12, 16, 20]}},
}
def feature(cls, t, rank, group, tags, desc, category="classFeature", cost=None):
    sp = t["spec"]; daily = sp.get("Uses") == "Once per day"
    m = re.match(r"(\d+) points?$", cost or "")
    return {"description": link(desc), "source": SRC, "category": category, "className": cls, "rank": rank, "group": group, "tags": " · ".join(tags), "prerequisites": t["prereq"],
            "action": sp.get("Action", ""), "cost": cost if cost is not None else sp.get("Cost", ""), "points": int(m[1]) if m else 0, "free": False, "daily": daily, "uses": {"value": int(daily), "max": int(daily)}}
def add(p, folder, name, img, system, cls, flags, key):
    p.item(folder, "feat", name, img, system); d = p.docs[-1]
    d["flags"] = {"silicon-and-solstice": flags}; i = fid(p.name, cls, key, name); d["_id"] = i; d["_key"] = f"!items!{i}"
def text_of(t): return specline(t) + t["html"]
FID = {}
for c in WIKI.values():
    cls = c["name"]; color, img = KIND[cls]; ranks = {}; top = CF.folder(cls, color)
    tables = {TABLES[(cls, s["title"], b["title"])]: "".join(re.findall(r"<table>.*?</table>", b["html"], re.S)) for s in c["sections"] for b in s["blocks"] if (cls, s["title"], b["title"]) in TABLES}
    used = set()
    for s in c["sections"]:
        ghost = [t for b in s["blocks"] for t in b["cards"] if t["tags"] == "Ghost rules"]
        if ghost:   # thirteen short rules cards and two tables read better as one feature
            stats = next(b for b in s["blocks"] if b["title"] == "Ghost Statistics"); pers = next(b for x in c["sections"] if x["title"] == "Personas" for b in x["blocks"] if not b["title"])
            body = s["blocks"][0]["html"] + "".join(f"<h4>{t['name']}</h4>{text_of(t)}" for t in ghost) + f"<h3>Ghost Statistics</h3>{stats['html']}<h3>Personas</h3>{pers['html']}"
            blank = {"spec": {}, "prereq": ""}
            add(CF, top, "The Ghost", "aura", feature(cls, blank, 1, "", [], body), cls, {"class": cls, "kind": "feature", "rank": 1}, "")
            ranks["The Ghost"] = 1
        for b in s["blocks"]:
            for t in b["cards"]:
                if t["tags"] == "Ghost rules": continue
                parts = tag_list = [x.strip() for x in t["tags"].split(" · ") if x.strip()]
                rank = next((int(x[5:]) for x in parts if re.fullmatch(r"Rank \d+", x)), 0); rest = [x for x in parts if not re.fullmatch(r"Rank \d+", x)]
                head = rest[0] if rest else ""; cost = None
                if head in PICKS and not rank:   # Flare and Arc Strike carry a Rank: everyone gets those
                    kind, group = "option", head; rest = rest[1:]; need = re.search(r"Rank (\d+)", t["prereq"]); need = int(need[1]) if need else 0
                    if group in ("Major command", "Root command"): rest, group = [group], "Command"
                    if group == "Frame mod": cost, rest = rest[0], []
                    if group in ("Genome trait", "Breakout trait"): cost = t["spec"]["Cost"]
                    folder = CF.folder(s["title"] if cls != "Strategist" or group != "Call" else "Calls", color, cls)
                    flags = {"class": cls, "kind": "option", "group": group, "needs": need}; rk = 0
                elif cls in PATHS and s["title"] in PATHS[cls][0]:
                    kind, group, rk = "path", head, rank or 1; rest = rest[1:]; folder = CF.folder(head, color, cls); flags = {"class": cls, "kind": "path", "path": head, "rank": rk}
                else:
                    kind, group, rk = "feature", head if head in AUTO else "", rank or 1; rest = rest[1:] if group else rest; folder = top; flags = {"class": cls, "kind": "feature", "rank": rk}
                    ranks[t["name"]] = rk
                body = text_of(t)
                if kind == "feature" and t["name"] in tables: body += tables[t["name"]]; used.add(t["name"])
                pic = "sun" if "Capstone" in parts else "hazard" if t["role"] == "drawback" else "upgrade" if kind == "option" else img
                add(CF, folder, t["name"], pic, feature(cls, t, rk, group, rest, body, cost=cost), cls, flags, group)
                FID[(cls, t["name"])] = CF.docs[-1]["_id"]
    assert used == set(tables), (cls, set(tables) - used)
    base = lambda n: re.sub(r" \(.*", "", n)
    for a in c["archetypes"]:
        eff = json.loads(json.dumps(EFFECTS.get(a["name"], {}))); changes, gone, feats = [], [], []
        for t in a["features"]:
            parts = [x.strip() for x in t["tags"].split(" · ")]
            hits = [m for m in (re.match(r"(Replaces|Alters) (.+)", x) for x in parts) if m]
            assert hits, (a["name"], t["name"])
            changes += [base(m[2]) for m in hits]
            gone += [m[2] for m in hits if m[1] == "Replaces" and m[2] in ranks]
            rank = next((int(x[5:]) for x in parts if re.fullmatch(r"Rank \d+", x)), 0) or min([ranks[base(m[2])] for m in hits if base(m[2]) in ranks] or [1])
            feats.append((t, rank, [m[0] for m in hits]))
        grants = [{"id": FID[(cls, n)], "rank": r, "free": free} for n, r, free in eff.pop("grants", [])]
        talents = []
        for pack, n in eff.pop("talents", []):
            d = next(d for d in json.loads((ROOT / f"packs-src/{pack}.json").read_text()) if d["name"] == n and d.get("type") == "talent" and d["system"]["sphere"] == "Daemonology"); talents.append({"pack": pack, "id": d["_id"]})
        flags = {"class": cls, "kind": "archetype", "changes": sorted(set(changes)), "gone": sorted(set(gone)), **eff}
        if grants: flags["gives"] = grants
        if talents: flags["talents"] = talents
        body = f"<p><em>{esc(a['line'])}</em></p><p><strong>{esc(a['changes'])}</strong></p>{a['html']}" + "".join(f"<h4>{esc(t['name'])} (Rank {r} · {esc(' · '.join(h))})</h4>{text_of(t)}" for t, r, h in feats)
        blank = {"spec": {}, "prereq": f"{cls}"}
        add(AR, AR.folder(cls, color), a["name"], "book", feature(cls, blank, 1, "", [], body, "archetype"), cls, flags, "archetype")
        for t, r, h in feats:
            add(AR, AR.folder(a["name"], color, cls), t["name"], "sun" if r == 20 else "up", feature(cls, t, r, a["name"], h, text_of(t)), cls, {"class": cls, "kind": "archetypeFeature", "archetype": a["name"], "rank": r}, a["name"])
CF.save(); AR.save()
