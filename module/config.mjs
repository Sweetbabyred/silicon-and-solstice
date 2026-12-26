/**
 * Static rules data for Silicon & Solstice.
 * Everything the sheet needs to know about the game that isn't stored on a document.
 */
export const SNS = {};

SNS.abilities = {
  str: "Strength",
  dex: "Dexterity",
  con: "Constitution",
  int: "Intelligence",
  wis: "Wisdom",
  cha: "Charisma"
};

SNS.abilityAbbr = {
  str: "Str", dex: "Dex", con: "Con", int: "Int", wis: "Wis", cha: "Cha"
};

/** Mental scores, for casting and practitioner ability pickers. */
/** Bonus spell points from general drawbacks not spent on boons, by levels in casting classes. */
SNS.leftoverDrawbacks = {
  0: "None", 1: "1: +1, +1 per 6 levels", 2: "2: +1, +1 per 3 levels", 3: "3: +1 per odd level",
  4: "4: +1, +1 per 1.5 levels", 5: "5: +1 per level"
};
SNS.drawbackPoints = [() => 0, n => 1 + Math.floor(n / 6), n => 1 + Math.floor(n / 3), n => Math.ceil(n / 2), n => 1 + Math.floor(n / 1.5), n => n];
SNS.mentalAbilities = { int: "Intelligence", wis: "Wisdom", cha: "Charisma" };

SNS.saves = {
  fort: { label: "Fortitude", abbr: "Fort", ability: "con" },
  ref: { label: "Reflex", abbr: "Ref", ability: "dex" },
  will: { label: "Will", abbr: "Will", ability: "wis" }
};

/**
 * Skills (Rules/Skills.md). `bg` marks background skills, `trained` trained-only,
 * `acp` the armor check penalty.
 */
SNS.skills = {
  acrobatics: { label: "Acrobatics", ability: "dex", acp: true },
  bluff: { label: "Bluff", ability: "cha" },
  climb: { label: "Climb", ability: "str", acp: true },
  computerUse: { label: "Computer Use", ability: "int", trained: true },
  diplomacy: { label: "Diplomacy", ability: "cha" },
  disableDevice: { label: "Disable Device", ability: "dex", trained: true, acp: true },
  disguise: { label: "Disguise", ability: "cha" },
  escapeArtist: { label: "Escape Artist", ability: "dex", acp: true },
  fly: { label: "Fly", ability: "dex", acp: true },
  heal: { label: "Heal", ability: "wis" },
  intimidate: { label: "Intimidate", ability: "cha" },
  knUrbex: { label: "Knowledge (urbex)", ability: "int", trained: true },
  knLocal: { label: "Knowledge (local)", ability: "int", trained: true },
  knNature: { label: "Knowledge (nature)", ability: "int", trained: true },
  knRadiation: { label: "Knowledge (radiation)", ability: "int", trained: true },
  knWeaving: { label: "Knowledge (weaving)", ability: "int", trained: true },
  perception: { label: "Perception", ability: "wis" },
  ride: { label: "Ride", ability: "dex", acp: true },
  senseMotive: { label: "Sense Motive", ability: "wis" },
  stealth: { label: "Stealth", ability: "dex", acp: true },
  survival: { label: "Survival", ability: "wis" },
  swim: { label: "Swim", ability: "str", acp: true },
  thaumatology: { label: "Thaumatology", ability: "int", trained: true },
  utilizeHypertech: { label: "Utilize Hypertech", ability: "cha", trained: true },

  appraise: { label: "Appraise", ability: "int", bg: true },
  artistry: { label: "Artistry", ability: "int", bg: true },
  craft: { label: "Craft", ability: "int", bg: true },
  handleAnimal: { label: "Handle Animal", ability: "cha", bg: true, trained: true },
  knEngineering: { label: "Knowledge (engineering)", ability: "int", bg: true, trained: true },
  knGeography: { label: "Knowledge (geography)", ability: "int", bg: true, trained: true },
  knHistory: { label: "Knowledge (history)", ability: "int", bg: true, trained: true },
  knPolitics: { label: "Knowledge (politics)", ability: "int", bg: true, trained: true },
  linguistics: { label: "Linguistics", ability: "int", bg: true, trained: true },
  lore: { label: "Lore", ability: "int", bg: true, trained: true },
  perform: { label: "Perform", ability: "cha", bg: true },
  profession: { label: "Profession", ability: "wis", bg: true, trained: true },
  sleightOfHand: { label: "Sleight of Hand", ability: "dex", bg: true, trained: true, acp: true }
};

/** Size modifiers (Pathfinder). */
SNS.sizes = {
  fine: { label: "Fine", ac: 8, cmb: -8, stealth: 16, fly: 8, carry: 0.125 },
  diminutive: { label: "Diminutive", ac: 4, cmb: -4, stealth: 12, fly: 6, carry: 0.25 },
  tiny: { label: "Tiny", ac: 2, cmb: -2, stealth: 8, fly: 4, carry: 0.5 },
  small: { label: "Small", ac: 1, cmb: -1, stealth: 4, fly: 2, carry: 0.75 },
  medium: { label: "Medium", ac: 0, cmb: 0, stealth: 0, fly: 0, carry: 1 },
  large: { label: "Large", ac: -1, cmb: 1, stealth: -4, fly: -2, carry: 2 },
  huge: { label: "Huge", ac: -2, cmb: 2, stealth: -8, fly: -4, carry: 4 },
  gargantuan: { label: "Gargantuan", ac: -4, cmb: 4, stealth: -12, fly: -6, carry: 8 },
  colossal: { label: "Colossal", ac: -8, cmb: 8, stealth: -16, fly: -8, carry: 16 }
};

SNS.babProgressions = { full: "Full", threeQuarter: "¾", half: "½" };
SNS.castingProgressions = { none: "None", high: "High (CL = Rank)", mid: "Mid (CL = ¾ Rank)", low: "Low (CL = ½ Rank)" };
SNS.combatTalentSchedules = {
  none: "None",
  expert: "Expert (every Rank)",
  adept: "Adept (skips 4, 8, 12, 16, 20)",
  proficient: "Proficient (odd Ranks)"
};

SNS.magicTypes = { none: "None", weaving: "SIN Weaving", radiation: "Radiation" };
SNS.networkStates = { saturated: "Saturated", corroded: "Corroded", dead: "Dead" };
SNS.fallout = {
  1: "1 · None", 2: "2 · Light", 3: "3 · Moderate", 4: "4 · Heavy",
  5: "5 · Very Heavy", 6: "6 · Withering", 7: "7 · Irradiating"
};
SNS.sickness = { none: "None", sickened: "Sickened", nauseated: "Nauseated" };

SNS.talentKinds = { magic: "Magic talent", combat: "Combat talent", origin: "Origin talent" };
/** What a talent entry is. Only spheres and talents are paid for with talents. */
SNS.talentRoles = {
  sphere: "Sphere", base: "Base ability", package: "Package", talent: "Talent", drawback: "Drawback (+1 talent)"
};
/** The one-time choice some classes make at Rank 1. */
SNS.classPaths = {
  Reactor: { label: "Reactor Core", options: ["Fission", "Fusion", "Decay", "Breeder"] },
  Heliotrope: { label: "Season", options: ["Spring", "Summer", "Autumn", "Winter"] },
  Echo: { label: "Persona", options: ["Upload", "Fragment", "Stray"] }
};
/** Options each class picks, and the Ranks it picks them at, or the points it spends on them. */
SNS.classPicks = {
  Ironclad: [{ group: "Frame mod", label: "Frame mods", one: "frame", points: r => r + 1 }],
  Dynamo: [{ group: "Discharge", label: "Discharges", one: "discharge", ranks: [2, 4, 6, 8, 10, 12, 14, 16, 18, 20] }],
  Outrider: [
    { group: "Known Ground", label: "Known Grounds", one: "Known Ground", ranks: [1, 5, 9, 13, 17] },
    { group: "Field Craft", label: "Field Craft", one: "Field Craft", ranks: [2, 6, 10, 14, 18] }
  ],
  Strategist: [
    { group: "Gambit", label: "Gambits", one: "gambit", ranks: [3, 6, 9, 12, 15, 18] },
    { group: "Scheme", label: "Schemes", one: "scheme", ranks: [4, 8, 12, 16] }
  ],
  Reactor: [{ group: "Vent", label: "Vents", one: "vent", ranks: [2, 4, 6, 8, 10, 12, 14, 16, 18] }],
  "Sys-Op": [{ group: "Command", label: "Commands", one: "command", ranks: [1, 2, 4, 6, 8, 10, 12, 14, 16, 18, 20] }],
  Heliotrope: [{ group: "Cultivar", label: "Cultivars", one: "cultivar", ranks: [2, 4, 6, 8, 10, 12, 14, 16, 18] }],
  Echo: [{ group: "Ghost mod", label: "Ghost mods", one: "ghost mod", ranks: [1, 4, 7, 10, 13, 16, 19] }],
  Auditor: [{ group: "Procedure", label: "Procedures", one: "procedure", ranks: [4, 8, 12, 16] }],
  Sinblade: [{ group: "Routine", label: "Routines", one: "routine", ranks: [4, 8, 12, 16] }],
  Bastion: [{ group: "Doctrine", label: "Doctrines", one: "doctrine", ranks: [4, 8, 12, 16] }],
  Chimera: [
    { group: "Genome trait", label: "Genome traits", one: "genome", points: r => 2 + Math.floor(r / 2) },
    { group: "Breakout trait", label: "Breakout traits", one: "Breakout", points: r => r + 2 }
  ]
};
/**
 * Class pools. `max(rank, mod, n)`: mod(key) is an ability modifier ("cam" for the casting ability), and n(name) counts a
 * feature or option by name. `rest` says what a night's rest does: "full", "empty", or nothing.
 */
const half = r => Math.floor(r / 2);
SNS.classPools = {
  frameCore: { class: "Ironclad", label: "Core charges", rest: "full", max: (r, mod, n) => Math.max(1, half(r) + mod("int")) + 2 * n("Overcharged Core") },
  frameBP: { class: "Ironclad", label: "Frame BP", rest: "full", max: (r, mod, n) => Math.max(10, (n("Junk Frame") ? 7 : 5) * r) + 5 * n("Matrix Capacitor") },
  flux: { class: "Dynamo", label: "Flux", rest: "empty", max: (r, mod) => Math.max(1, half(r) + mod("cha")) },
  read: { class: "Outrider", label: "Read", max: (r, mod, n) => 3 + Math.floor(r / 5) + 2 * n("Hunter's Patience") + 3 * n("Apex Hunter") },
  prep: { class: "Strategist", label: "Prep", max: (r, mod, n) => Math.max(2, half(r) + mod("int")) + 2 * n("Deep Prep") + 3 * n("Long Game") + 2 * n("According to Plan") },
  heat: { class: "Reactor", label: "Heat", max: (r, mod, n) => Math.max(1, half(r) + mod("cam")) + 2 * n("Thermal Mass") + 3 * n("Magnetic Bottle") },
  light: { class: "Heliotrope", label: "Light", max: (r, mod, n) => Math.max(2, half(r) + mod("cam")) + n("Reap") + 2 * n("Stockpile") + 2 * n("Lantern Bearer") },
  overlay: { class: "Echo", label: "Ghost Overlay rounds", rank: 3, needs: "Ghost Overlay", rest: "full", max: r => 3 + (r >= 17 ? 2 * r : r) },
  recall: { class: "Echo", label: "Recall", rank: 6, rest: "full", max: r => Math.floor((r - 2) / 4) },
  evidence: { class: "Auditor", label: "Evidence", rest: "empty", max: (r, mod, n) => Math.max(1, half(r) + mod("int")) + 2 * n("Asset Forfeiture") },
  holdFast: { class: "Bastion", label: "Hold Fast", rank: 5, rest: "full", max: (r, mod) => Math.max(0, 1 + mod("wis")) },
  breakout: { class: "Chimera", label: "Breakout rounds", rest: "full", max: (r, mod) => Math.max(0, 4 + mod("wis") + 2 * (r - 1)) }
};
SNS.poolMax = (pool, actor, rank) => {
  const sys = actor.system;
  const mod = k => sys.abilities?.[k === "cam" ? sys.magic?.ability : k]?.mod ?? 0;
  const n = name => actor.items.filter(i => i.type === "feat" && i.name === name && i.system.className === pool.class).length;
  return pool.max(rank, mod, n);
};

SNS.featCategories = {
  feat: "Feat", classFeature: "Class feature", archetype: "Archetype", racial: "Racial trait",
  tradition: "Tradition", other: "Other"
};

SNS.weaponFamilies = {
  crude: "Crude", mono: "Mono", chain: "Chain", power: "Power", kinetic: "Kinetic",
  hardlight: "Hardlight", ballistic: "Ballistic", bio: "Bio", sin: "SIN", heavy: "Heavy",
  natural: "Natural", other: "Other"
};
SNS.proficiencyGroups = { simple: "Simple", martial: "Martial", exotic: "Exotic", heavy: "Heavy", natural: "Natural" };
SNS.weaponHandedness = { light: "Light", one: "One-handed", two: "Two-handed" };
SNS.weaponRanges = { melee: "Melee", ranged: "Ranged" };
SNS.usagePer = { round: "per round", attack: "per attack", burst: "per burst" };
SNS.damageMults = { "1": "×1", "1.5": "×1½", "0.5": "×½", "0": "None" };
SNS.attackAbilities = { "": "Default (Str melee / Dex ranged)", ...SNS.abilities };
SNS.damageAbilities = { none: "None", ...SNS.abilities };

SNS.armorCategories = { light: "Light", medium: "Medium", heavy: "Heavy", shield: "Shield" };
SNS.armorMaterials = { standard: "Standard", impervium: "Impervium", aurumite: "Aurumite" };
/** Impervium reduces each attack's WP damage by this much, by category. */
SNS.impervium = { light: 1, medium: 2, heavy: 3, shield: 0 };

SNS.hypertechCategories = {
  constant: "Constant Gear", activated: "Activated Gear", charged: "Charged Device",
  consumable: "Consumable", focus: "Focus", tunedArms: "Tuned Arms", tunedArmor: "Tuned Armor",
  exoFrame: "Exo-Frame", other: "Other"
};
SNS.slots = {
  none: "Slotless", head: "Head", headband: "Headband", eyes: "Eyes", shoulders: "Shoulders",
  neck: "Neck", chest: "Chest", body: "Body", belt: "Belt", wrists: "Wrists", hands: "Hands",
  ring: "Ring", feet: "Feet", armor: "Armor", shield: "Shield", held: "Held", orbiter: "Orbiter"
};
SNS.cyberGrades = { trinket: "Trinket", minor: "Minor implant", major: "Major cybernetic", chip: "Talent chip" };

/** Pathfinder heavy load by Strength score, 1–29. */
SNS.heavyLoad = [0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100, 115, 130, 150, 175, 200, 230, 260, 300, 350, 400, 460, 520, 600, 700, 800, 920, 1040, 1200, 1400];

/** Names for the kinds of companion. The rules behind them are in creatures.mjs. */
SNS.companionKinds = { daemon: "DAEMON", progeny: "Progeny", ghost: "Ghost", crew: "Crew", animal: "Animal companion", custom: "Companion" };
