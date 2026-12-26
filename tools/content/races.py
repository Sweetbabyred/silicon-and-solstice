"""The five races: numbers the sheet uses, plus traits and origin talents."""
RACES = [
 dict(name="Human", type="Humanoid (human)", ab={}, choice=2, langs="Nu-Seattlese, plus one of your choice", text="""
Most of the Citadel. The genetic shielding that carried humanity through the nuclear winter is still in every Human, and so is the habit of making do.

- **Ability scores:** +2 to any one ability score of your choice.
- **Languages:** Nu-Seattlese, plus one more of your choice.

### Potent
**Citadel-Trained.** You gain a bonus feat at Rank 1. You must meet its prerequisites.

**Adaptable.** Each time you gain a Rank in your favored class, you gain both +1 BP and +1 skill rank, instead of choosing one.

### Auxiliary
**Shielded Genome.** You gain a +2 origin bonus on saving throws against Radiation Sickness, Fallout, and effects that would mutate your body, such as Mutation's.

**Survivor's Nerve.** When you make a saving throw against a fear effect, you roll twice and take the better result. A fear effect that works on you lasts 1 round less, to a minimum of 1 round.

**Crowd-Born.** While you are adjacent to at least two allies, you gain a +1 origin bonus on Reflex saves and a +1 dodge bonus to AC. Crowds do not count as difficult terrain for you.

### Utility
**Citizen's Know-How.** Choose two skills. You gain a +2 origin bonus on checks with them.

**Generalist.** You gain a +2 origin bonus on checks with skills in which you have no ranks.
"""),
 dict(name="Abnormal", type="Humanoid (abnormal, human)", ab=dict(con=2, wis=2), langs="Nu-Seattlese, plus Cordillero or one of your choice", text="""
Humans with a mutation in the Radiation Resilience Gene. The fallout changed them, and it cannot touch them now.

- **Ability scores:** +2 Constitution, +2 Wisdom.
- **Type:** In lore an Abnormal is a Mutated Aberration; in the rules it is a person with WP and BP, and no VP.
- **Languages:** Nu-Seattlese, plus Cordillero or one other language of your choice.

### Potent
**Resilience Gene.** You are immune to the harmful effects of Fallout and to Radiation Sickness caused by others. Your own casting still causes Radiation Sickness, and radiation that deals damage, such as a Ruin blast, still harms you.

**Unbreakable.** While you are wounded, you are not staggered by your wounds, and you do not need Constitution checks to stay conscious. You still lose 1 WP each time you take a standard or move action.

### Auxiliary
**Visible Mutation.** Choose one at Rank 1. Each Degeneration you take grants one more, to a maximum of three. You cannot choose the same one twice. Natural attack damage is for a Medium creature.

- **Claws or fangs:** two claws (1d4 each, primary) or a bite (1d6, primary).
- **Horns:** a gore (1d6, primary).
- **Stinger:** a sting (1d4, primary).
- **Pincer:** a pincer (1d6, primary).
- **Heavy tail:** a tail slap (1d6, secondary).
- **Tentacle:** a tentacle (1d4, secondary), and a +2 origin bonus on combat maneuver checks to grapple.
- **Quills:** a creature that grapples you, or hits you with an unarmed strike or natural weapon, takes 1d4 piercing damage, once per round.
- **A prehensile tongue, tail or tendril:** it can hold an object, and it retrieves a stowed item as a swift action.
- **Vestigial wings:** with a DC 15 Fly check you fall safely, and with a second DC 15 check you glide 5 ft. sideways for every 20 ft. you fall.
- **Altered eyes:** darkvision 60 ft.
- **Extra eyes:** a +2 origin bonus on Perception checks, and low-light vision.
- **Gills:** you breathe water as well as air, and you gain a swim speed of 20 ft.
- **Clinging pads:** a climb speed of 20 ft.
- **Chameleon skin:** a +4 origin bonus on Stealth checks if you have not moved since the start of your last turn.
- **Hardened hide:** a +1 natural armor bonus to AC.

**Inured to Sickness.** You gain a +2 origin bonus on saving throws against poison and disease.

**Winter Blood.** You gain resistance 5 to cold and resistance 5 to fire.

### Utility
**Mutant Glow.** As a move action, you make your mutation shed light like a torch. Suppressing or resuming it is a move or swift action.

**Vast-Hardened.** You gain a +4 origin bonus on Constitution checks and Fortitude saves against fatigue, exhaustion and nonlethal damage from forced marches, starvation, thirst and extreme heat or cold.

### Degenerations
At Rank 1, you can take up to two Degenerations. Each one grants you an additional Visible Mutation.

- **Constant Glow:** your mutation never stops glowing. You always shed light like a torch and cannot suppress it, and you take a −4 penalty on Stealth checks.
- **Disfigured Appearance:** you take a −2 penalty on Bluff and Diplomacy checks.
- **Fevered Metabolism:** you need twice as much food and water as others your size, and you take a −4 penalty on checks and saves against starvation and thirst.
- **Glass Bones:** when a critical hit deals extra WP to you, it deals 1 more.
- **Light-Sensitive:** you are dazzled in bright light: the Vast's sun, the Banded Star's glare, or within the bright radius of a strong light source.
- **Running Hot:** anything that senses radiation, such as Radiance's sensing abilities or a dosimeter, notices you within 60 ft., and you cannot hide from it.
- **Shallow Breath:** you can hold your breath for half as long as normal, and you take a −2 penalty on saving throws against inhaled poisons, gases and smoke.
- **Twisted Gait:** your base speed is reduced by 5 ft.
"""),
 dict(name="Beastkin", type="Humanoid (beastkin)", ab=dict(dex=2, wis=2), langs="Nu-Seattlese, plus one of your choice", text="""
Genetically modified humans with an animal's heritage built in: claws, a nose, ears that turn toward trouble. So common now that no one thinks them exceptional.

- **Ability scores:** +2 Dexterity, +2 Wisdom.
- **Type:** In lore a Beastkin is an Engineered Aberration; in the rules it is a person with WP and BP, and no VP.
- **Languages:** Nu-Seattlese, plus one more of your choice.

### Potent
**Claws and Fangs.** Choose at Rank 1: two claws or a bite. Your claws are primary natural attacks that deal 1d6 damage each, or your bite is a primary natural attack that deals 1d8 damage, one size larger than normal.

**The Nose Knows.** You gain the scent special quality.

### Auxiliary
**Hunting Burst.** Your speeds increase by 10 ft. when you charge, run or withdraw.

**Heritage.** Choose one at Rank 1, by your animal heritage:

- **Climber** (felines, primates): a climb speed of 20 ft.
- **Swimmer** (otters, seals): a swim speed of 30 ft., a +8 origin bonus on Swim checks, and you hold your breath ten times as long.
- **Glider** (bats, flying squirrels): with a DC 15 Fly check you fall safely, and with a second DC 15 check you glide 5 ft. sideways for every 20 ft. you fall.
- **Runner** (canines, hoofed heritages): your base speed increases by 5 ft.
- **Hide** (bears, pangolins): a +1 natural armor bonus to AC.

**Eyeshine.** You gain darkvision 60 ft.

### Utility
**Keen Ears.** You gain a +2 origin bonus on Perception checks, and low-light vision.

**Wild Heart.** You gain a +2 origin bonus on Acrobatics and Survival checks.
"""),
 dict(name="Numen", type="Humanoid (human, Augmented)", ab=dict(int=2, cha=2), augmented=True, langs="Nu-Seattlese, Archival", text="""
A rare offshoot of humanity, born into the Citadel's oldest fortunes: SINs in the blood, advanced augments before they can walk, and a life planned before it began.

- **Ability scores:** +2 Intelligence, +2 Charisma.
- **Type:** A Numen has the Augmented subtype from birth, so a Weaving effect that can target a construct can reach them through their augments. That includes Augment's Weaving augments and Intrusion.
- **Filigree:** at Rank 1, choose whether your filigree carries the network (SIN Weaving) or radiation, and choose its color.
- **Languages:** Nu-Seattlese and Archival, taught by family tutors. Most speak High Nu-Seattlese at home.

### Potent
**Native Signal.** You gain a +2 origin bonus on saving throws against Weaving and Radiation effects.

**Birthright.** Choose one sphere of your filigree's magic: a Weaving sphere if your filigree carries the network, a Radiation sphere if it carries radiation, or a Shared sphere for either. You gain a +2 origin bonus to your caster level with it, to a maximum of your Hit Dice.

A Numen with no casting class can take Specialized Training, a bonus feat, in place of this talent.

### Auxiliary
**Mended by Either.** Weaving repair, such as Patch's, can restore your WP. Radiation healing and medicine work on you as they do on any living creature.

**Nanite Sense.** You feel the SINs around you move, giving you blindsense 10 ft. In a Corroded zone its range is 5 ft., and in a Dead zone it does not work.

**Grounded.** You gain resistance 5 to electricity and resistance 5 to fire.

### Utility
**Filigree Glow.** As a move action, you make your filigree shed light like a torch, in its own color. Suppressing or resuming it is a move or swift action.

**Whisper Channel.** You can communicate telepathically with any creature within 30 ft. that shares a language with you. In a Corroded zone the range is 15 ft., and in a Dead zone it does not work.
"""),
 dict(name="DEVIL", type="Construct (DEVIL)", ab=dict(str=2, int=2), construct=True, langs="Nu-Seattlese, SINspeak", text="""
DEVIL-Pattern DAEMONs: people built around a DAEMON Core, with the same rights as anyone in the Citadel. You may even be one yourself.

- **Ability scores:** +2 Strength, +2 Intelligence.
- **Type:** A DEVIL is a DAEMON, so any rule that names DAEMONs or constructs includes it, but it has none of the construct type's immunities: poison, disease, drugs, fear and mind-affecting effects work on it normally.
- **Simulated life:** a DEVIL has a Constitution score. It is simulated, but it works exactly as anyone's does: WP, wound threshold, Constitution damage and Barrier Strain.
- **Repair:** Weaving repair and Engineering restore a DEVIL's WP. Medicine and Radiation healing do not.
- **The Core:** a DEVIL destroyed with its DAEMON Core intact can be rebuilt around it with Patch's Core Recovery or Engineering's Cold Restart, and returns with 2 permanent negative levels.
- **Languages:** Nu-Seattlese and SINspeak.

### Potent
**Skill Package.** Choose one skill. Your ranks in it equal your Hit Dice, and they rise with each Rank.

With 8 hours at a terminal, you can uninstall the package and install another, choosing a new skill. You can do this once per week.

**Distributed Core.** Your Core's functions are spread through the frame. When you are hit by a critical hit or sneak attack, there is a 20% chance that it is negated and deals normal damage instead. A negated critical hit deals no extra WP and does not make you Disrupted.

### Auxiliary
**Data Tail.** Your cable tail can hold an object, and it retrieves a stowed item as a swift action. Plugging it into a terminal, vehicle or DAEMON is a move action; while plugged in, you gain a +2 origin bonus on Computer Use and Disable Device checks against what it is plugged into.

**Hardened Firmware.** You gain a +2 origin bonus on saving throws against Intrusion programs and other effects that target a synthetic mind.

**Optics.** You gain darkvision 60 ft.

### Utility
**Capsule-Fed.** An hour plugged into the Citadel's power, which comes free with every citizen's daily allotment, or one Capsule Battery in the Vast, can replace a day of food and water for you.

**Sleep Mode.** Once per day, 2 hours in sleep mode count as 8 hours of sleep.
"""),
]
