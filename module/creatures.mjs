/**
 * Rules tables for the Enemy, Companion and Exo-Frame sheets.
 */

/** One step up or down the damage ladder, for bigger bodies and "one step" talents. */
const LADDER = ["1", "1d2", "1d3", "1d4", "1d6", "1d8", "2d6", "2d8", "4d6", "4d8", "8d6"];
/** The ghost's slam has its own ladder (its table includes 1d10). */
const SLAM = ["1d4", "1d6", "1d8", "1d10", "2d6", "2d8", "3d8"];
const step = (ladder, die, n) => {
  const i = ladder.indexOf(die);
  return i < 0 ? die : ladder[Math.clamp(i + n, 0, ladder.length - 1)];
};
export const stepDie = (die, n) => step(LADDER, die, n);
export const stepSlam = (die, n) => step(SLAM, die, n);

/** Smallest to largest. */
export const SIZE_ORDER = ["fine", "diminutive", "tiny", "small", "medium", "large", "huge", "gargantuan", "colossal"];
export const shiftSize = (key, n) => SIZE_ORDER[Math.clamp(SIZE_ORDER.indexOf(key) + n, 0, SIZE_ORDER.length - 1)] ?? key;

/** A DAEMON's body: Wound Points by size, and the WP each Reboot sacrifices (null: it cannot Reboot). */
export const DAEMON_WP = { fine: 1, diminutive: 2, tiny: 5, small: 10, medium: 20, large: 30, huge: 40, gargantuan: 60, colossal: 80 };
export const DAEMON_REBOOT = { fine: null, diminutive: 1, tiny: 1, small: 1, medium: 1, large: 1, huge: 2, gargantuan: 3, colossal: 4 };

/** Damage of the ranged weapon mounted on a DAEMON or grown by a creature, by size. */
export const MOUNT_DAMAGE = { fine: "1d2", diminutive: "1d3", tiny: "1d4", small: "1d6", medium: "1d8", large: "2d6", huge: "3d6", gargantuan: "4d6", colossal: "6d6" };

/* -------------------------------------------- */
/*  Enemies                                     */
/* -------------------------------------------- */

/**
 * How each kind of opposition turns Hit Dice into numbers.
 * pool: "hd" is the average of its Hit Dice; "body" is 10, +6 per Hit Die after the first; a number is a flat amount per Hit Die.
 */
export const ENEMY_BUILDS = {
  trooper: { label: "Trooper", hd: 10, bab: "full", saves: ["fort"], pool: "bp", per: "hd", combat: true, hint: "d10, full BAB, good Fortitude, a combat talent at each odd HD" },
  operator: { label: "Operator", hd: 8, bab: "threeQuarter", saves: ["ref", "will"], pool: "bp", per: "hd", hint: "d8, ¾ BAB, good Reflex and Will" },
  weaver: { label: "Weaver", hd: 6, bab: "half", saves: ["will"], pool: "bp", per: "hd", casting: "high", hint: "d6, ½ BAB, good Will, caster level = HD" },
  daemon: { label: "DAEMON", hd: 10, bab: "full", saves: ["fort", "ref"], pool: "bp", per: "body", construct: true, hint: "BAB = HD, good Fortitude and Reflex, WP by size, 10 BP +6 per HD" },
  aberration: { label: "Aberration", hd: 10, bab: "full", saves: [], pool: "vp", per: "body", hint: "BAB = HD, choose two good saves, 10 VP +6 per HD" },
  husk: { label: "Husk", hd: 8, bab: "threeQuarter", saves: ["will"], pool: "vp", per: 5, undead: true, hint: "Undead: WP from Charisma, 5 VP per HD" },
  custom: { label: "Custom", hd: 8, bab: "threeQuarter", saves: [], pool: "none", per: "hd", hint: "Set the pools, saves and bonuses by hand" }
};
export const BARRIERS = { none: "None", matrix: "Barrier Matrix", bootleg: "Bootleg (regen 3, strain 3)" };
export const ADJUSTMENTS = { green: "Green (one step weaker)", none: "As written", veteran: "Veteran (one step tougher)" };

/* -------------------------------------------- */
/*  Companions                                  */
/* -------------------------------------------- */

const slam = (die, count = 1) => ({ name: "Slam", die, type: "B", count });
const bite = (die, name = "Bite") => ({ name, die, type: "P/S", count: 1 });
const claws = die => ({ name: "Claw", die, type: "S", count: 2 });
const mind = (int, wis, cha) => ({ int, wis, cha });

export const COMPANION_KINDS = {
  daemon: { label: "DAEMON", form: "Frame", cls: "Class", proc: "Compiled construct", from: "Follows the owner's caster level" },
  progeny: { label: "Progeny creature", form: "Body", cls: "Strain", proc: "Engineered Aberration", from: "Follows the owner's caster level" },
  ghost: { label: "Echo's ghost", form: "Persona", cls: "Form", proc: "Resident process", from: "Follows the owner's Echo Rank" },
  crew: { label: "Crew member", form: "Profession", proc: "Crew file", from: null },
  animal: { label: "Animal companion", form: "Kind", proc: "Field companion", from: "Follows the owner's best of BAB, Handle Animal or Ride, −3 (minimum 1)" },
  custom: { label: "Other", proc: "Companion file", from: "Follows the owner's Rank" }
};

export const COMPANION_FORMS = {
  daemon: {
    orb: { label: "Orb", size: "tiny", speed: 5, moves: "fly 30 ft. (perfect)", str: 4, dex: 18, ...mind(2, 10, 2), attacks: [slam("1d2")] },
    drone: { label: "Drone", size: "small", speed: 10, moves: "fly 40 ft. (good)", str: 8, dex: 16, ...mind(2, 10, 2), attacks: [slam("1d3")] },
    crawler: { label: "Crawler", size: "small", speed: 30, moves: "climb 30 ft.", str: 10, dex: 16, ...mind(2, 10, 2), attacks: [bite("1d4", "Cutter")], trip: 4 },
    walkerBiped: { label: "Walker (biped)", size: "medium", speed: 30, str: 14, dex: 12, ...mind(2, 10, 2), attacks: [slam("1d4", 2)] },
    walkerQuad: { label: "Walker (quadruped)", size: "medium", speed: 40, str: 14, dex: 12, ...mind(2, 10, 2), attacks: [slam("1d6")], trip: 4 },
    turret: { label: "Turret", size: "medium", speed: 5, str: 12, dex: 10, ...mind(2, 10, 2), attacks: [slam("1d6")], mounts: 1, natural: 2 }
  },
  progeny: {
    mite: { label: "Mite", size: "tiny", speed: 20, moves: "climb 20 ft.", str: 4, dex: 18, con: 4, ...mind(2, 12, 6), attacks: [bite("1d2")] },
    flier: { label: "Flier", size: "small", speed: 10, moves: "fly 40 ft. (average)", str: 8, dex: 16, con: 6, ...mind(2, 12, 6), attacks: [bite("1d3")] },
    coil: { label: "Coil", size: "small", speed: 20, moves: "climb 20 ft., swim 20 ft.", str: 10, dex: 16, con: 6, ...mind(2, 12, 6), attacks: [bite("1d4")] },
    runnerBiped: { label: "Runner (biped)", size: "medium", speed: 30, str: 14, dex: 12, con: 10, ...mind(2, 12, 6), attacks: [claws("1d4")] },
    runnerQuad: { label: "Runner (quadruped)", size: "medium", speed: 40, str: 14, dex: 12, con: 10, ...mind(2, 12, 6), attacks: [bite("1d6")], trip: 4 },
    bloom: { label: "Bloom", size: "medium", speed: 5, str: 12, dex: 10, con: 10, ...mind(2, 12, 6), attacks: [{ ...slam("1d6"), name: "Tendril slam" }], mounts: 1, natural: 2 }
  },
  ghost: {
    upload: { label: "Upload", str: 12, dex: 14, ...mind(14, 12, 13), bab: "threeQuarter", first: 12, per: 7, saves: ["ref", "will"], cl: r => r },
    fragment: { label: "Fragment", str: 16, dex: 14, ...mind(6, 10, 12), bab: "full", first: 14, per: 8, saves: ["fort", "ref"], cl: r => Math.max(1, r - 2) },
    stray: { label: "Stray", str: 10, dex: 16, ...mind(10, 8, 16), bab: "half", first: 10, per: 6, saves: ["ref", "will"], cl: r => r + (r >= 12 ? 2 : 1) }
  },
  crew: {
    breacher: { label: "Breacher", hd: 10, saves: ["fort", "will"], skills: 4, key: "con", note: "+½ HD on Climb, Swim and Constitution checks" },
    runner: { label: "Runner", hd: 8, saves: ["ref", "will"], skills: 4, key: "int", note: "Rogue talents in place of feats; +½ HD on Disable Device and Perception for traps" },
    scout: { label: "Scout", hd: 10, saves: ["fort", "ref"], skills: 4, key: "wis", note: "+½ HD on Survival checks" },
    tech: { label: "Tech", hd: 6, saves: ["ref", "will"], skills: 2, key: "int", note: "2 skill ranks per HD, +4 for Int skills; Chemistry as a bonus talent; +½ HD on Disable Device and Knowledge (engineering)" }
  },
  animal: {
    natural: { label: "Animal" },
    aberrant: { label: "Aberrant (has VP)", aberrant: true }
  }
};

/** Classes, strains, and the ghost's two bodies. */
export const COMPANION_CLASSES = {
  daemon: {
    host: { label: "Host-Class", skills: 2 },
    civil: { label: "Civil-Class", set: mind(12, 12, 10), skills: 6, unarmed: true },
    military: { label: "Military-Class", set: mind(10, 12, 8), skills: 4, will: true },
    virus: { label: "Virus-Class", skills: 2, wild: true, note: "Feral code: roll 1d20 at the start of its turn in combat" },
    enigma: { label: "Enigma-Class", set: mind(16, 12, 8), skills: 4, will: true, natural: 4, grow: 1, note: "+4 to two ability scores: add them under Bonus" }
  },
  progeny: {
    beast: { label: "Beast", skills: 2 },
    domestic: { label: "Domestic Strain", set: { int: 6 }, skills: 6 },
    war: { label: "War Strain", set: { int: 6 }, add: { str: 2, con: 2 }, skills: 2, will: true, note: "Ferocity: not staggered while wounded" },
    unstable: { label: "Unstable Strain", skills: 2, wild: true, note: "Flare: roll 1d20 at the start of its turn in combat" },
    apex: { label: "Apex Strain", set: { int: 10 }, add: { str: 6, con: 6 }, skills: 2, will: true, natural: 4, grow: 1, note: "Ferocity: not staggered while wounded" }
  },
  ghost: {
    hardlight: { label: "Hardlight" }, projection: { label: "Projection" }, ride: { label: "Riding" }, jumped: { label: "In a machine" }
  }
};

/** Natural armor by Hit Dice, for DAEMONs and Progeny. */
export const COMPANION_ARMOR = [0, 0, 1, 2, 3, 3, 4, 5, 6, 6, 7, 8, 9, 9, 10, 11, 12, 12, 13, 14, 15];

/** What growing one size category adds. */
export const GROWTH = { daemon: { str: 4, dex: -2, natural: 2 }, progeny: { str: 4, dex: -2, con: 2, natural: 2 } };

/** What a (frame), (body) or (class) talent or a ghost mod on the companion's own sheet does to its numbers. */
export const COMPANION_TALENTS = {
  "Armored Plating": { natural: 2, max: 2 }, "Armored Hide": { natural: 2, max: 2 },
  "Enlarged Frame": { grow: 1, max: 2 }, "Gigantism": { grow: 1, max: 2 },
  "Heavy Frame": { add: { str: 4 }, heavy: 1, max: 1 }, "Musclebound": { add: { str: 4 }, heavy: 1, max: 1 },
  "Quick Frame": { add: { dex: 4 }, speed: 10, max: 1 }, "Swift Strain": { add: { dex: 4 }, speed: 10, max: 1 },
  "Hardpoint": { mounts: 1, max: 2 }, "Spitter": { mounts: 1, max: 2 },
  "Dense Light": { natural: 2, max: 3 }, "Fleet Frame": { speed: 10, max: 2 },
  "Soldier Routine": { bigger: 1, max: 1 }, "Spare Arms": { slams: 1, max: 1 }
};

/** The ghost's table, Ranks 1 to 20. */
export const GHOST = {
  armor: [0, 0, 2, 2, 2, 4, 4, 6, 6, 6, 8, 8, 10, 10, 10, 12, 12, 14, 14, 14, 16],
  bonus: [0, 0, 1, 1, 1, 2, 2, 2, 3, 3, 4, 4, 5, 5, 5, 6, 6, 7, 7, 7, 8],
  talents: r => 2 + Math.ceil(r / 2),
  slam: r => (r >= 17 ? "2d8" : r >= 13 ? "2d6" : r >= 9 ? "1d10" : r >= 5 ? "1d8" : "1d6")
};

/** Pathfinder's animal companion, by effective druid level. */
export const ANIMAL = {
  hd: [2, 2, 3, 3, 4, 5, 6, 6, 7, 8, 9, 9, 10, 11, 12, 12, 13, 14, 15, 15, 16],
  armor: [0, 0, 0, 2, 2, 2, 4, 4, 4, 6, 6, 6, 8, 8, 8, 10, 10, 10, 12, 12, 12],
  bonus: [0, 0, 0, 1, 1, 1, 2, 2, 2, 3, 3, 3, 4, 4, 4, 5, 5, 5, 6, 6, 6]
};

/* -------------------------------------------- */
/*  Exo-frames                                  */
/* -------------------------------------------- */

export const FRAME = {
  armor: 6, maxDex: 1, acp: -5, speed: 20,
  slam: { medium: "1d6", large: "1d8", huge: "2d6" },
  fists: { medium: "1d8", large: "1d10", huge: "2d8" },
  sizes: { medium: "Medium", large: "Large", huge: "Huge (Titan)" },
  modes: { piloted: "Piloted", empty: "Empty, fighting alone", parked: "Parked" },
  /** Always-on mods worth a line under Defenses. */
  notes: {
    "Coolant Loop": "fire resistance 10", "Insulated Shell": "electricity resistance 10",
    "Heat Baffles": "half its armor bonus counts against energy touch", "Shock Plating": "shocks melee attackers",
    "Hardline Systems": "Intrusion host by touch only", "Sealed Environment": "sealed, 1 hour of air",
    "Rad Shielding": "+4 vs. Radiation, Fallout two steps lower", "Faraday Lining": "+2 vs. Weaving"
  },
  moves: {
    "Mag-Locks": "climb 20 ft. on metal", "Amphibious Kit": "swim 20 ft.", "Jump-Jets": "jets 30 ft. (1 charge)", "Thrusters": "fly 30 ft. (poor)"
  }
};
