"""The twelve classes: the chassis the sheet uses, plus player-facing text."""
SIMPLE_L = "simple weapons and light armor"
MART = " Your martial tradition and Loadout add the rest."

def F(text):
    return [tuple(x.strip() for x in l.split(":", 1)) for l in text.strip().splitlines()]

CLASSES = [
 dict(name="Ironclad", kind="Martial", role="Defender, heavy weapons", hd=10, bab="full", saves="fort", skills=4, casting="none", magic="none", talents="expert", prac="int", sphere="Bulwark",
  cs="Climb, Computer Use, Craft, Disable Device, Intimidate, Knowledge (engineering), Knowledge (urbex), Perception, Profession, Ride, Survival, Utilize Hypertech",
  text="Reclaimers who build and wear their own exo-frame: powered armor that grows with them, from a salvaged load-lifter at Rank 1 to a walking fortress at Rank 20.",
  prof="Simple weapons, heavy weapons, and all armor."+MART,
  martial="You start with a martial tradition at Rank 1. Heavy Freight, Breaching Team, Riot Line and Banded Star Crew suit an Ironclad.",
  bonus="You gain the Bulwark sphere as a bonus combat talent at Rank 1. If you already have it, you gain a Bulwark talent instead.",
  feats=F("""1: Martial tradition, Bulwark, frame, Barrier Matrix, frame mods, power core, Brace
2: Hardpoint
3: Sealed Switch
4: Servo Surge
5: Eject
6: Shelter
7: Quick Mount
8: Hardpoint
9: Stabilizers
10: Cover for Them
11: Bulk Up, Sealed Switch (+4)
13: Full Matrix
14: Hardpoint
15: Servo Surge (longer)
17: Servo Surge (1 charge)
19: Hold Together
20: Titan""")),
 dict(name="Dynamo", kind="Martial", role="Melee striker", hd=12, bab="full", saves="fort ref", skills=4, casting="none", magic="none", talents="expert", prac="cha", sphere="",
  cs="Acrobatics, Bluff, Climb, Craft, Intimidate, Knowledge (engineering), Perception, Perform, Profession, Ride, Survival, Swim",
  text="Fighters who hot-wired their own Barrier switch. They spend BP like ammunition, bank the overload as Flux, and Reboot on purpose, because that is when they hit hardest.",
  prof="Simple weapons, and light and medium armor."+MART,
  martial="You start with a martial tradition at Rank 1. Circuit Brawling and Breaching Team suit a Dynamo.", bonus="",
  feats=F("""1: Martial tradition, Overdraw, Flux, Arc Strike (1d6)
2: Discharge
3: Hot Reboot
4: Discharge, Arc Strike (2d6)
5: Burn Tolerance
6: Discharge
7: Quick Reboot (standard action)
8: Discharge, Arc Strike (3d6)
9: Overcapacity
10: Discharge
11: Open Circuit, Burn Tolerance (improved)
12: Discharge, Arc Strike (4d6)
13: Backfeed
14: Discharge
15: Quick Reboot (move action)
16: Discharge, Arc Strike (5d6)
17: Burn Tolerance (greater)
18: Discharge
19: Unbroken Circuit
20: Critical Mass, discharge, Arc Strike (6d6)""")),
 dict(name="Outrider", kind="Martial", role="Ranged skirmisher, scout", hd=10, bab="full", saves="fort ref", skills=6, casting="none", magic="none", talents="expert", prac="wis", sphere="Recon",
  cs="Acrobatics, Climb, Craft, Handle Animal, Heal, Intimidate, Knowledge (geography), Knowledge (nature), Knowledge (urbex), Linguistics, Perception, Profession, Ride, Stealth, Survival, Swim",
  text="The people who go out past the network and come back. They read the Vast by eye, hunt what lives in it for days at a time, and bring everyone home.",
  prof="Simple weapons, and light and medium armor."+MART,
  martial="You start with a martial tradition at Rank 1. Vast Walker, Caravan Guard, Drifter and Jungle Warden suit an Outrider.",
  bonus="You gain the Recon sphere as a bonus combat talent at Rank 1. If you already have it, you gain a Recon talent instead.",
  feats=F("""1: Martial tradition, Recon, Quarry (+1/+2), Read (max 3), Lead the Shot, Warn, Known Ground
2: Field Craft
3: Weathered, Cut Off
4: Lead the Way
5: Known Ground, Quarry (+2/+4), Read (max 4)
6: Field Craft
7: Weak Spot, quarry as a swift action
8: Shared Quarry
9: Known Ground
10: Field Craft, Quarry (+3/+6), Read (max 5)
11: Drive, No One Left Behind
12: Second Quarry
13: Known Ground
14: Field Craft
15: Pin, quarry when you roll initiative, Quarry (+4/+8), Read (max 6)
16: Off the Map
17: Known Ground
18: Field Craft
19: Nothing Escapes
20: Apex Hunter, Quarry (+5/+10), Read (max 7)""")),
 dict(name="Strategist", kind="Martial", role="Skills, face, planner", hd=8, bab="threeQuarter", saves="ref will", skills=8, casting="none", magic="none", talents="adept", prac="int", sphere="",
  cs="Acrobatics, Appraise, Bluff, Climb, Computer Use, Craft, Diplomacy, Disable Device, Disguise, Escape Artist, Intimidate, Knowledge (all), Linguistics, Perception, Perform, Profession, Sense Motive, Sleight of Hand, Stealth, Utilize Hypertech",
  text="Every crew needs the one who did the legwork: who knows the floor plan, paid off the guard last week, and packed the thing everyone else forgot.",
  prof="Simple weapons and light armor."+MART,
  martial="You start with a martial tradition at Rank 1. Backstreet Hustle, Close Protection and Lodge Basics suit a Strategist.", bonus="",
  feats=F("""1: Martial tradition, legwork, Intel, Prep, Called It, Prepared (1d6), Angles (+1)
2: Cover Identity
3: Pressure Point (1d6), gambit
4: Scheme
5: Improvise
6: Angles (+2), gambit, Pressure Point (2d6)
7: Contingency, Prepared (1d8)
8: Scheme
9: Contact List, gambit, Pressure Point (3d6)
10: Deep Prep
11: Whole Picture
12: Scheme, Angles (+3), gambit, Pressure Point (4d6)
13: Backup Plan, Prepared (1d10)
15: Ahead of You, gambit, Pressure Point (5d6)
16: Scheme
17: Long Game
18: Angles (+4), gambit, Pressure Point (6d6)
19: Contingency Plans, Prepared (1d12)
20: According to Plan""")),
 dict(name="Reactor", kind="Magic", role="Blaster", hd=6, bab="half", saves="fort will", skills=4, casting="high", magic="radiation", talents="none", prac="", sphere="Ruin",
  cs="Craft, Heal, Intimidate, Knowledge (engineering), Knowledge (radiation), Knowledge (urbex), Perception, Profession, Survival, Thaumatology, Utilize Hypertech",
  text="Every Radiation Mage pays for power with their body. A Reactor stopped fighting the bill: they bank the dose as Heat, run hot, and go critical when it counts.",
  prof="Simple weapons and light armor.",
  cast="You start with a Radiation casting tradition at Rank 1, such as Geiger, Curie or Gray. It sets your casting ability modifier. You have no martial tradition. You are a high caster: your caster level equals your Rank.",
  martial="", saves_dc="Saves against your Reactor features use **DC 10 + half your caster level + your casting ability modifier**, unless a feature says otherwise.",
  bonus="You gain the Ruin sphere as a bonus magic talent at Rank 1. If you already have it, you gain a Ruin talent instead.",
  feats=F("""1: Radiation tradition, Ruin, Heat, Core Temperature, Flare, Reactor Core
2: Vent
3: Heat Sink
4: Vent
5: Go Critical, core feature
6: Vent
7: Thermal Mass
8: Vent
9: Core feature
10: Vent
11: Twin Vent
12: Vent
13: Core feature
14: Vent
15: Meltdown Control
16: Vent
17: Core feature
18: Vent
19: Hot Start
20: Daystar""")),
 dict(name="Sys-Op", kind="Magic", role="Controller", hd=6, bab="half", saves="will", skills=6, casting="high", magic="weaving", talents="none", prac="", sphere="Scan",
  cs="Bluff, Computer Use, Craft, Diplomacy, Disable Device, Intimidate, Knowledge (engineering), Knowledge (local), Knowledge (urbex), Knowledge (weaving), Linguistics, Perception, Profession, Sense Motive, Thaumatology, Utilize Hypertech",
  text="The network answers everyone. It obeys the Sys-Op.\n\nSys-Ops are Weavers with root access. They carry a network of their own in their implants, rewrite the one around them as they walk through it, and run the fight from a console only they can see.",
  prof="Simple weapons and light armor.",
  cast="You start with a SIN Weaving casting tradition at Rank 1, such as Rigger, Wired or Nanoborn. It sets your casting ability modifier. You have no martial tradition. You are a high caster: your caster level equals your Rank.",
  martial="", saves_dc="Saves against your commands and Sys-Op features use **DC 10 + half your caster level + your casting ability modifier**.",
  bonus="You gain the Scan sphere as a bonus magic talent at Rank 1. If you already have it, you gain a Scan talent instead.",
  feats=F("""1: SIN Weaving tradition, Scan, root (20 ft.), console, command
2: Command
3: Admin Rights
4: Command
5: Root (30 ft.)
6: Command
7: Process Manager
8: Command
9: Clean Room
10: Command (major), root (40 ft.)
11: Batch
12: Command
13: Hardened Root
14: Command
15: Root (50 ft.)
16: Command
17: Full Bars
18: Command (root)
19: Cron Job
20: Superuser, command, root (60 ft.)""")),
 dict(name="Heliotrope", kind="Magic", role="Healer, support", hd=8, bab="half", saves="fort will", skills=4, casting="mid", magic="radiation", talents="none", prac="", sphere="Regenesis",
  cs="Craft, Diplomacy, Handle Animal, Heal, Knowledge (nature), Knowledge (radiation), Perception, Profession, Sense Motive, Survival, Thaumatology",
  text="A sun is a radiation source. Heliotropes remember that: they turn toward the light, bank it, and spend it clean, on healing that does not make the healer sick.",
  prof="Simple weapons and light armor.",
  cast="You start with a Radiation casting tradition at Rank 1, such as Geiger, Curie or Gray. It sets your casting ability modifier. You have no martial tradition. You are a mid caster, except with the Regenesis sphere, which uses your Rank as its caster level.",
  martial="", saves_dc="Saves against your Heliotrope features use **DC 10 + half your Rank + your casting ability modifier**.",
  bonus="You gain the Regenesis sphere as a bonus magic talent at Rank 1 (Lifebringer).",
  feats=F("""1: Radiation tradition, Lifebringer, stored light, Photosynthesis, Sunlamp, gardens (10 ft.), Season
2: Cultivar
3: Burn the Dead
4: Cultivar
5: Season feature
6: Cultivar, gardens grow (15 ft.)
7: Turn to the Light
8: Cultivar
9: Season feature, Second Garden
10: Cultivar
11: Daybreak
12: Cultivar, gardens grow (20 ft.)
13: Season feature, Grow-Lamp
14: Cultivar
15: Solar Flare
16: Cultivar
17: Season feature, Inner Light
18: Cultivar, gardens grow (25 ft.)
19: Perennial
20: Solstice""")),
 dict(name="Echo", kind="Magic", role="Companion, utility", hd=8, bab="half", saves="ref will", skills=4, casting="low", magic="weaving", talents="none", prac="", sphere="",
  cs="Bluff, Computer Use, Craft, Diplomacy, Disable Device, Knowledge (engineering), Knowledge (history), Knowledge (weaving), Linguistics, Perception, Profession, Sense Motive, Thaumatology, Utilize Hypertech",
  text="Weavers who share their head with someone else: a whole mind with nowhere else to live, a fragment of a stranger's backup, or something out of a Silicon Age ruin that the RIN has never logged.\n\nEvery Echo has a **ghost**: a mind that lives in their implants, has no body of its own, and weaves better than they do.",
  prof="Simple weapons and light armor.",
  cast="You start with a SIN Weaving casting tradition at Rank 1, such as Rigger, Wired or Nanoborn. It sets your casting ability modifier. You have no martial tradition. You are a low caster: your caster level is half your Rank (minimum 1). You and your ghost share one pool of spell points (see Shared Pool).",
  martial="", saves_dc="Saves against your Echo features use **DC 10 + half your Rank + your casting ability modifier**. Your ghost's sphere abilities use its own caster level and casting ability modifier.",
  bonus="",
  feats=F("""1: SIN Weaving tradition, ghost, Shared Pool, Ride, Manifest, ghost mod
2: Jump, Live Feed
3: Ghost Overlay
4: Interference, ghost mod
5: Background Process
6: Recall 1/day
7: Ghost mod
8: Ghost Overlay improves
9: Proxy
10: Fused, Recall 2/day, ghost mod
11: Clean Signal
12: Greater Interference
13: Ghost Overlay improves, ghost mod
14: Backup, Recall 3/day
15: Quick Manifest
16: Two Minds, ghost mod
17: Ghost Overlay doubles
18: Ghost Overlay improves, Recall 4/day
19: Persistent, ghost mod
20: Ghost Protocol""")),
 dict(name="Sinblade", kind="Champion", role="Melee striker, caster", hd=8, bab="threeQuarter", saves="fort will", skills=4, casting="mid", magic="weaving", talents="proficient", prac="cha", sphere="Augment",
  cs="Acrobatics, Bluff, Climb, Computer Use, Intimidate, Knowledge (engineering), Knowledge (weaving), Perception, Perform, Sense Motive, Swim, Thaumatology, Utilize Hypertech",
  text="SIN Weapons are Rare and cost a fortune. Sinblades grow theirs from their own SINs, then teach it the fight: it reforms mid-swing, learns the creature in front of it, and carries their code into the wound.",
  prof="Simple weapons, light armor, and your Living Edge in every form."+MART,
  cast="You start with a SIN Weaving casting tradition at Rank 1. It sets your casting ability modifier. You are a mid caster, except with the Augment sphere, which uses your Rank as its caster level.",
  martial="You also start with a martial tradition at Rank 1. Weave Blade is where the art began, and Circuit Fencing and Spire Running suit a Sinblade too.",
  bonus="You gain the Augment sphere as a bonus magic talent at Rank 1 (Tuned Edge).",
  feats=F("""1: Traditions, Tuned Edge, Living Edge, Iterate (max 1), Execute
2: Mid-Swing
3: Weave and Cut
4: Routine
5: Iterate (max 2)
6: Known Exploit
7: Split Edge
8: Routine
9: Unfold, Iterate (max 3)
11: Shared Build
12: Routine
13: Persistent Builds, Iterate (max 4)
15: Twin Execute
16: Routine
17: Pattern Memory, Iterate (max 5)
20: Final Build""")),
 dict(name="Bastion", kind="Champion", role="Defender, support", hd=10, bab="threeQuarter", saves="fort will", skills=4, casting="low", magic="weaving", talents="adept", prac="wis", sphere="Lattice", bp=2,
  cs="Climb, Computer Use, Craft, Diplomacy, Heal, Intimidate, Knowledge (engineering), Knowledge (local), Knowledge (weaving), Perception, Profession, Ride, Sense Motive, Thaumatology",
  text="A Barrier holds one person. A Bastion holds the line: they tie their squad's Barriers into one grid, take the hits meant for others, and keep a friend's Barrier from going down at all.",
  prof="Simple weapons and all armor."+MART,
  cast="You start with a SIN Weaving casting tradition at Rank 1. It sets your casting ability modifier. You are a low caster: your caster level is half your Rank (minimum 1), except with the Lattice sphere, which uses your Rank.",
  martial="You also start with a martial tradition at Rank 1. Close Protection and Riot Line suit a Bastion, and Caravan Guard suits one who rides with a convoy.",
  bonus="You gain the Lattice sphere as a bonus magic talent at Rank 1 (Lattice Keeper).",
  feats=F("""1: Traditions, Lattice Keeper, Barrier Grid (30 ft.), Carry the Load, Take the Fault, Heavy Barrier
2: Dampening (1)
3: Stalwart
4: Doctrine, Barrier Grid (35 ft.)
5: Hold Fast
6: Quick Wall, Dampening (2)
7: Spread the Load, Barrier Grid (40 ft.)
8: Doctrine
9: Crumple Zone
10: Trickle Charge, Dampening (3), Barrier Grid (45 ft.)
11: Standard
12: Doctrine
13: Network Restart, Barrier Grid (50 ft.)
14: Quick Wall (swift), Dampening (4)
15: Fault Tolerance
16: Doctrine, Barrier Grid (55 ft.)
17: Last Line
18: Dampening (5)
19: Barrier Grid (60 ft.)
20: Citadel""")),
 dict(name="Chimera", kind="Champion", role="Melee striker, shapeshifter", hd=10, bab="threeQuarter", saves="fort ref", skills=4, casting="low", magic="radiation", talents="adept", prac="wis", sphere="Mutation",
  cs="Acrobatics, Climb, Craft, Escape Artist, Handle Animal, Heal, Intimidate, Knowledge (nature), Knowledge (radiation), Perception, Stealth, Survival, Swim",
  text="Most Radiation Mages rewrite other people. A Chimera rewrites itself: small changes it carries every day, and the Breakout, a predator's body it tears loose into when the fight starts.",
  prof="Simple weapons and light armor, and every natural weapon your genome, Breakout, mutations and overgrowths give you."+MART,
  cast="You start with a Radiation casting tradition at Rank 1. Most Chimeras are Geigers. It sets your casting ability modifier. You are a low caster: your caster level is half your Rank (minimum 1), except with the Mutation sphere, which uses your Rank.",
  martial="You also start with a martial tradition at Rank 1. Circuit Brawling and Outlander Brawl suit a Chimera, and Wild Heritage suits a Beastkin one.",
  bonus="You gain the Mutation sphere as a bonus magic talent at Rank 1.",
  feats=F("""1: Traditions, Mutable Flesh, Breakout, Genome, Overgrowth
2: Adapt (max 1)
3: Recode
4: Sample
5: Ferocity, Adapt (max 2)
6: Mutagenic Strike
7: Knit Flesh
8: Outgrow
9: Anticipate, Adapt (max 3)
10: Selective Pressure, Recode (swift)
11: Greater Breakout, Chimeric Form
12: Deep Adaptation
13: Gene Bank, Adapt (max 4)
15: Hot Blood
16: Relapse
17: Perfect Adaptation, Adapt (max 5)
20: Apex Form""")),
 dict(name="Auditor", kind="Champion", role="Anti-caster, investigator", hd=8, bab="threeQuarter", saves="ref will", skills=6, casting="mid", magic="none", talents="proficient", prac="int", sphere="",
  cs="Bluff, Computer Use, Diplomacy, Disable Device, Disguise, Intimidate, Knowledge (local), Knowledge (radiation), Knowledge (weaving), Linguistics, Perception, Profession, Sense Motive, Stealth, Thaumatology, Utilize Hypertech",
  text="Every working leaves a trail. Auditors follow it home: casters who hunt other casters, and who turn what they take away from them into evidence.",
  prof="Simple weapons, and light and medium armor."+MART,
  cast="You start with a SIN Weaving or Radiation casting tradition at Rank 1. It sets your casting ability modifier. You are a mid caster.",
  martial="You also start with a martial tradition at Rank 1. Interdiction Corps, Dominion Inquest and Tower Compliance train Auditors, and Close Protection, Riot Line and Backstreet Hustle suit one too.",
  bonus="",
  feats=F("""1: Traditions, Warrant (+2), Countermeasure (+1), Evidence, Exhibit
2: Forensics
3: Null Strike
4: Procedure
5: Countermeasure (+2)
6: Objection
7: Unimpeachable
8: Procedure, Warrant (+3)
9: Chilling Effect
10: Countermeasure (+3)
11: Joint Warrant
12: Procedure
13: Standing Objection
15: Asset Forfeiture, Countermeasure (+4), Warrant (+4)
16: Procedure
17: Lockdown
20: Revocation, Countermeasure (+5)""")),
]
