# Silicon & Solstice for Foundry VTT

A from-scratch game system for Foundry VTT V13: sheets for Reclaimers (PCs), enemies, companions and exo-frames that do the math and roll to chat. Built for theater of the mind, so nothing needs targeted tokens.

## Installing on Molten Hosting

1. Start your server, and open your server's details on Molten to find the File Manager connection details.
2. Unzip `silicon-and-solstice.zip` and upload the `silicon-and-solstice` folder into `Data/systems/`, so you have `Data/systems/silicon-and-solstice/system.json`.
3. Restart Foundry (or return to Setup). The system appears under **Game Systems**.
4. Create a new world with the Silicon & Solstice system.

To update later, replace the folder's contents and restart.

## The RIN interface

The whole of Foundry is restyled to match the Silicon & Solstice Wiki: the underground dark, Banded Star gold, signal pink, Chakra Petch and IBM Plex type, RIN log labels on every chat card, and the Banded Star on the pause screen.

- Each player can turn it off under **Game Settings → Configure Settings → Silicon & Solstice → RIN interface theme**, if a module clashes with it. The sheets keep their own style either way.
- The fonts load from Google Fonts, so players need an internet connection to see them; otherwise similar system fonts stand in.
- Click the **Uplink** indicator in a sheet's header to cycle the network state there (Saturated, Corroded, Dead).

## Compendiums

Open the **Compendium Packs** tab in the sidebar and look in the **Silicon & Solstice** folder. Drag any entry onto a character sheet.

- **Classes:** the twelve classes, with a table of features by Rank. Raise the Rank on the Features tab.
- **Class Features** and **Archetypes:** mostly you won't need to open these. Add a class and its features, bonus sphere and pools (Heat, Flux, Read...) arrive with it; raise its Rank on the Features tab and the new ones are added. Reactors, Heliotropes and Echoes choose a core, Season or persona as they join. Drag your **picks** (vents, doctrines, frame mods...) from the class's folder: the sheet counts them against what your Rank allows. Drag an **archetype** on and it swaps the features it replaces, and swaps them back if you remove it.
- **Races:** the five races. Dropping one adds its origin talents too, and removing or replacing it takes them away. A Human asks which ability score to raise.
- **Weapons & Ammunition** and **Armor & Shields:** ready to roll or wear. Tick *Worn* for armor on the Combat tab.
- **Magic Spheres & Talents** and **Combat Spheres & Talents:** one folder per sphere. Drag the **sphere** first: it costs one talent and holds the full text of its base abilities and packages. Then add talents. Base abilities and packages are also there as free entries, for a quick button on the sheet. Each sphere drawback adds a talent to your budget.
- **Origin Talents:** by race, including the Abnormal's Degenerations, which you add yourself.

After adding a class, press **Rest** once to fill BP and spell points.

- **Casting & Martial Traditions:** drop a **casting tradition** and it fills in the Casting panel: magic type, casting ability, drawbacks, boons and bonus spell points. Drop a **martial tradition** and it asks for any choices, then adds its spheres and talents for free. Replacing or removing one takes back what it gave. Single drawbacks and boons are there too, for homemade traditions.
- **Feats:** by page and section, with prerequisites. Item creation feats are under Hypertech.
- **Hypertech** and **Cybernetics:** items sold at several strengths ask which one you want, then name and price it. Daily uses refill when you press **Rest**. Finished Tuned Arms and Armor are there as ready-to-use weapons and armor.
- **Gear, Kits & Vehicles:** everything you can carry or drive, with prices and weights. When the rules give a price range, the entry uses the lowest.

Open Game Content notices and the full license are in `OGL-NOTICE.md`.

To change an entry, edit the files in `tools/content/`, run `python3 tools/generate.py`, and commit the result. Talents and everything after them come from the wiki: `python3 -I tools/import_wiki.py path/to/index.html` refreshes `talents.json`, `items.json` and `classes.json` first (it skips GM notes and Exo-Frames). The release Action compiles and checks the compendiums.

## Building a Reclaimer

1. Create an Actor (type **Reclaimer**).
2. **Features tab:** add a **Race** (set its ability bonuses and size) and a **Class** (set Hit Die, BAB, good saves, skills per Rank, casting, combat talent schedule, practitioner ability and class skills). Set the class's Rank on the sheet.
3. **Main tab:** type the base ability scores. WP, threshold, BP, saves, AC and so on fill in.
4. **Skills:** type ranks. The counters show normal and background ranks spent.
5. **Spheres:** set your casting tradition, magic type and casting ability; your martial tradition. Add talents (mark tradition-granted ones as *free*).
6. **Combat / Gear:** add weapons, armor (tick *Worn*), gear, Hypertech and cybernetics.

Tip: build each class, race, weapon and talent once in the **Items** sidebar, then drag it onto any sheet.

## What the sheet works out

- **Rank** from class levels; **BAB**, iteratives and **saves** per class (multiclass adds up).
- **WP** = 2 × Con score; **threshold** = Con score; Con damage and burn cost 2 WP a point, drain 1.
- **BP** from Hit Dice (max first die, then average; or a rolled total), plus per-Rank and bonus BP. **Regen** is 3, or Rank from Rank 4.
- **Wounded**, **Dead** and **Disrupted** states, shown in the header.
- **AC / touch / flat-footed** from worn armor and shields (max Dex, hardlight shields on touch, Aurumite); **ACP** on skills; medium and heavy armor slow you.
- **CMB / CMD**, initiative, size modifiers, speed.
- **Skills**: class skills (+3 with a rank; Lore always; Artistry with Craft or Perform), trained-only, ACP, normal and background rank budgets.
- **Casting**: caster level by High/Mid/Low progression, Hot Zone bonus, MSB, MSD, save DC, concentration, spell points, magic talent budget.
- **Martial**: practitioner modifier and DC, combat talent budget (Expert/Adept/Proficient), martial focus.
- **Augmented**: major cybernetics past your Cha modifier (Numen always; DEVILs never).
- **Carrying load** (by Strength score) and Credits.

## Buttons

- **Take damage:** walks the damage order (temp BP → BP → temp VP → VP → WP), adds crit WP, handles nonlethal, Impervium and "straight to WP", sets Disrupted and posts a summary.
- **Heal:** restores BP, WP, VP or temporary points.
- **Regen:** one round of Barrier Regeneration (blocked while Disrupted).
- **Reboot:** refills BP, ends Disrupted, adds Con burn and takes the WP.
- **Rest:** full night or a day of bed rest.
- **Spend** spell points: Radiation casters roll the Radiation Sickness Fortitude save, unless they bank it as Heat.
- **Weapons:** attack (auto-confirms threats, spends per-attack charges), damage, and critical damage with the WP reminder.
- Click any ability, save, skill, initiative, CMB, MSB or concentration to roll it.

## Enemies

Create an Actor of type **Enemy**. The **Stat Block** tab is what you run it from; the **Build** tab is where you set it up.

- Pick what it is **built as** (Trooper, Operator, Weaver, DAEMON, Aberration, Husk or Custom) and its **Hit Dice**. BAB, saves, BP or VP, WP and Threat Level follow. Aberrations choose two good saves under Saving Throws.
- Choose its **Barrier**: none, a Barrier Matrix, or a bootleg one (3 BP a round, 3 burn a Reboot). DAEMONs pay for a Reboot in WP.
- **Veteran** and **Green** move it one step up or down without touching the numbers you typed.
- Anything can be typed over: set a pool or a regeneration rate outright, or add to any line under Bonus or Misc.
- Drag in weapons, armor, feats and talents. Skills, tactics and special abilities have their own places, and a special ability's name posts it to chat.
- **Reset** puts every pool back to full. An enemy's damage, healing and Reboot cards go to the GM alone.

## Companions

Create an Actor of type **Companion**, choose its kind, and set its **Owner**. It grows as its owner does, or you can type its Hit Dice.

- **DAEMON** and **Progeny creature:** choose a frame or body and a class or strain. Its scores, natural armor, pools and natural weapons fill in. Drag its (frame) or (body) talents onto it: the ones that change its size, scores, armor, speed or weapons are counted.
- **Echo's ghost:** choose its persona and form. The table by Rank is built in, and ghost mods on the Echo's own sheet count. It has only BP: at 0 it collapses into Ride, and past that it can scatter.
- **Crew member** and **animal companion:** type their scores. The rest follows their profession, or their owner.
- When the owner **rests**, their companions and frames recover too. The owner's Combat tab lists them.

## Exo-frames

Create an Actor of type **Exo-Frame** and link its **pilot**. With an Ironclad pilot, the frame grows with their Rank and reads their mods and archetypes; for anyone else, set its rating.

- **Damage** strikes the frame's BP first, crits included, then carries on to the pilot's sheet. Tick **Brace** to spend a charge and stop it there.
- **Reboot** rolls Craft (mechanical) against DC 10 + Rank. **Servo Surge**, **Spend**, **Battery** and **Service** run the power core.
- Attacks, saves and AC are the pilot's numbers inside the frame. Pin a weapon to count it against the hardpoints and add bonuses for mounted weapons.
- The Ironclad's own trackers for Frame BP and Core charges stay in step with the frame.

## Not yet (planned)

- Vehicle sheets.
- Skill-specific armor check penalties, and class spheres that use full Rank as caster level.
- Hypertech and feat bonuses applied automatically (type them into the Bonus/Misc fields for now).

## Updating

Install from the manifest URL once:
`https://github.com/Sweetbabyred/silicon-and-solstice/releases/latest/download/system.json`

After that, each new version shows an **Update** button on Foundry's Setup screen under Game Systems. (Maintainers: raise `version` and the `download` link in `system.json` and push to `main`; GitHub builds and publishes the release.)
