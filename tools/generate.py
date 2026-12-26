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
class Pack:
    def __init__(s, name): s.name, s.docs, s.folders = name, [], {}
    def folder(s, name, color="#f2b043"):
        if name not in s.folders:
            i = fid(s.name, "folder", name); s.folders[name] = i
            s.docs.append({"_id": i, "_key": f"!folders!{i}", "name": name, "type": "Item", "description": "", "folder": None,
                           "sorting": "m", "sort": len(s.folders) * 100000, "color": color, "flags": {}, "_stats": STATS})
        return s.folders[name]
    def item(s, folder, type, name, img, system):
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
    p.item(p.folder(c["kind"], color), "class", c["name"], img, {
        "description": body, "source": "Silicon & Solstice rules", "levels": 1, "role": c["role"], "hd": c["hd"], "bab": c["bab"],
        "saves": {k: k in c["saves"].split() for k in ("fort", "ref", "will")}, "skillsPerRank": c["skills"], "casting": c["casting"],
        "magicType": c["magic"], "combatTalents": c["talents"], "practitioner": c["prac"], "bonusSphere": c["sphere"], "bpPerRank": c.get("bp", 0),
        "classSkills": {k: k in on for k in SKILLS.values()}})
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
