import { SNS } from "../config.mjs";
import {
  ENEMY_BUILDS, BARRIERS, ADJUSTMENTS, COMPANION_KINDS, COMPANION_FORMS, COMPANION_CLASSES, COMPANION_ARMOR, COMPANION_TALENTS,
  GROWTH, GHOST, ANIMAL, DAEMON_WP, DAEMON_REBOOT, MOUNT_DAMAGE, FRAME, stepDie, stepSlam, shiftSize
} from "../creatures.mjs";
import { pickBudgets } from "../documents/class-sync.mjs";

const { SchemaField, NumberField, StringField, BooleanField, HTMLField, TypedObjectField } = foundry.data.fields;

const int = (initial = 0, opts = {}) => new NumberField({ required: true, nullable: false, integer: true, initial, ...opts });
const maybe = (opts = {}) => new NumberField({ required: false, nullable: true, integer: true, initial: null, ...opts });
const str = (initial = "", opts = {}) => new StringField({ required: true, blank: true, initial, ...opts });
const bool = (initial = false) => new BooleanField({ initial });
const html = () => new HTMLField({ required: true, blank: true });

const SAVES = ["fort", "ref", "will"];
const progress = (kind, n) => (kind === "full" ? n : kind === "threeQuarter" ? Math.floor(n * 3 / 4) : Math.floor(n / 2));
const typed = (value, fallback) => (Number.isFinite(value) ? value : fallback);
const pct = (v, max) => (max ? Math.clamp(v / max * 100, 0, 100) : 0);
const has = (items, name) => items.filter(i => ["feat", "talent"].includes(i.type) && i.name === name).length;

/** The actor another sheet is tied to: a companion's owner, a frame's pilot. */
export const linkedActor = id => (id && globalThis.game?.actors?.get(id)) || null;
const ready = actor => (actor?.system?.attributes?.bab?.total === undefined ? null : actor);

/* -------------------------------------------- */
/*  Shared by enemies and companions            */
/* -------------------------------------------- */

const skillField = () => new TypedObjectField(new SchemaField({
  name: str("Skill"), ability: str(""), ranks: int(0, { min: 0 }), classSkill: bool(), acp: bool(), trained: bool(), background: bool(), misc: int(0)
}));

function creatureSchema() {
  return {
    abilities: new SchemaField(Object.fromEntries(Object.keys(SNS.abilities).map(k => [k, new SchemaField({
      base: maybe({ initial: 10, min: 0 }), bonus: int(0), damage: int(0, { min: 0 })
    })]))),
    health: new SchemaField({
      wp: new SchemaField({ value: int(20), bonus: int(0), override: maybe({ min: 0 }) }),
      bp: new SchemaField({ value: int(0), temp: int(0, { min: 0 }), bonus: int(0), override: maybe({ min: 0 }) }),
      vp: new SchemaField({ value: int(0), temp: int(0, { min: 0 }), bonus: int(0), override: maybe({ min: 0 }) }),
      burn: int(0, { min: 0 }),
      regenOverride: maybe({ min: 0 }),
      disrupted: bool()
    }),
    attributes: new SchemaField({
      init: new SchemaField({ bonus: int(0) }),
      speed: new SchemaField({ base: int(30, { min: 0 }), bonus: int(0), notes: str() }),
      bab: new SchemaField({ bonus: int(0), progression: str() }),
      cmb: new SchemaField({ bonus: int(0) }),
      cmd: new SchemaField({ bonus: int(0), notes: str() }),
      ac: new SchemaField({ armorBase: int(0), shieldBase: int(0), touchArmor: bool(), touchShield: bool(), maxDex: maybe({ min: 0 }), natural: int(0), deflection: int(0), dodge: int(0), misc: int(0) }),
      saves: new SchemaField(Object.fromEntries(SAVES.map(k => [k, new SchemaField({ bonus: int(0), good: str() })]))),
      finesse: bool(),
      resistances: str(), immunities: str(), senses: str()
    }),
    customSkills: skillField(),
    magic: new SchemaField({
      tradition: str(), type: str("none", { choices: Object.keys(SNS.magicTypes) }), ability: str("int"),
      casting: str(), clBonus: int(0), dcBonus: int(0), leftover: int(0, { min: 0, max: 5 }), network: str("saturated"),
      sp: new SchemaField({ value: int(0), bonus: int(0), override: maybe({ min: 0 }) }), notes: str()
    }),
    martial: new SchemaField({ tradition: str(), ability: str("wis"), focus: bool(true), dcBonus: int(0) }),
    specials: new TypedObjectField(new SchemaField({ name: str("New ability"), kind: str(), text: str(), sort: int(0) })),
    biography: html(),
    notes: html()
  };
}

/** A natural weapon that exists only on the sheet, so its numbers always follow the creature. */
export function naturalWeapon(id, name, damage, { img, ...extra } = {}) {
  return { id, name, img: img ?? (extra.modern ? "icons/svg/clockwork.svg" : "icons/svg/pawprint.svg"), type: "weapon", natural: true, system: {
    family: "natural", proficiency: "natural", handedness: "one", rangeType: "melee", range: "", damage, damageType: "B",
    critRange: 20, critMult: 2, charges: { value: 0, max: 0 }, usage: 0, usagePer: "round", modern: false, energy: false,
    penetrating: 0, burnThrough: 0, properties: "", enhancement: 0, attackAbility: "", damageAbility: "str", damageMult: "1",
    attackBonus: 0, damageBonus: 0, proficient: true, ...extra } };
}

/** Armor and shields worn, on top of any numbers typed in. */
function wornArmor(items, ac) {
  let armor = ac.armorBase, shield = ac.shieldBase, touch = 0, maxDex = typed(ac.maxDex, Infinity), acp = 0, impervium = 0, category = null;
  for (const { system: s } of items.filter(i => i.type === "armor" && i.system.equipped)) {
    const aur = s.material === "aurumite", bonus = s.armorBonus + s.enhancement;
    if (s.category === "shield") { shield = Math.max(shield, bonus); if (s.touch) touch = Math.max(touch, bonus); }
    else {
      armor = Math.max(armor, bonus);
      category = aur ? (s.category === "heavy" ? "medium" : "light") : s.category;
      if (s.material === "impervium") impervium = Math.max(impervium, SNS.impervium[s.category] ?? 0);
    }
    if (s.maxDex !== null && s.maxDex !== undefined) maxDex = Math.min(maxDex, s.maxDex + (aur ? 2 : 0));
    acp += aur ? Math.min(0, s.acp + 3) : s.acp;
  }
  return { armor, shield, touch, maxDex, acp, impervium, category };
}

/**
 * Work out everything a stat block shows.
 * `o` is what the kind of creature supplies: rank (its Hit Dice), size, set and add (ability scores), bab, good (saves),
 * natural, deflection, speed, body ("con", "cha", "daemon" or "none"), bp, vp, regen, heavy, cl, adjust and attacks.
 */
function derive(sys, items, o) {
  const step = o.adjust ?? 0, plus = 2 * step;
  sys.rank = o.rank;
  sys.sizeKey = SNS.sizes[o.size] ? o.size : "medium";
  const size = SNS.sizes[sys.sizeKey];
  const h = sys.health;

  const burnKey = o.body === "cha" ? "cha" : "con";
  for (const [k, a] of Object.entries(sys.abilities)) {
    a.preset = o.set?.[k] ?? null;
    const base = o.set && k in o.set ? o.set[k] : a.base;
    a.add = o.add?.[k] ?? 0;
    a.none = base === null || base === undefined;
    a.score = a.total = a.none ? 0 : Math.max(0, base + a.add + a.bonus);
    a.mod = a.none ? 0 : Math.floor((a.total - 10) / 2) - Math.floor((a.damage + (k === burnKey ? h.burn : 0)) / 2);
    a.label = a.none ? "—" : a.total;
  }
  const mod = k => sys.abilities[k]?.mod ?? 0;

  /* ----- Pools ----- */
  const tough = has(items, "Toughness") * o.rank;
  const stat = sys.abilities[burnKey];
  let wp = 0, threshold = 0;
  if (o.body === "daemon") { wp = DAEMON_WP[sys.sizeKey]; threshold = Math.floor(wp / 2); }
  else if (o.body !== "none") { wp = 2 * stat.score; threshold = stat.score; }
  if (Number.isFinite(h.wp.override) && o.body !== "none") { wp = h.wp.override; threshold = Math.floor(wp / 2); }
  h.wp.max = o.body === "none" ? 0 : Math.max(0, wp + tough + h.wp.bonus - (o.body === "daemon" ? 0 : 2 * (stat.damage + h.burn)));
  h.wp.threshold = threshold;
  const pool = (p, auto) => {
    let max = typed(p.override, auto);
    if (max > 0 && step) max = Math.max(o.rank, max + plus * o.rank);
    return Math.max(0, max + p.bonus);
  };
  h.bp.max = pool(h.bp, o.bp ?? 0);
  h.vp.max = pool(h.vp, o.vp ?? 0);
  h.regen = h.bp.max > 0 ? typed(h.regenOverride, o.regen ?? Math.max(3, o.rank)) : 0;
  h.noWP = o.body === "none";
  h.showWP = !h.noWP;
  h.showBP = h.bp.max > 0 || h.bp.temp > 0;
  h.showVP = h.vp.max > 0 || h.vp.temp > 0;
  h.barrier = h.bp.max > 0;
  const sacrifice = o.body === "daemon" ? DAEMON_REBOOT[sys.sizeKey] : null;
  h.strain = !h.barrier || h.noWP ? null
    : o.body === "daemon" ? (sacrifice === null ? null : { kind: "wp", amount: sacrifice, text: `sacrifices ${sacrifice} WP` })
    : { kind: "burn", amount: o.strain ?? 2, text: `${o.strain ?? 2} ${SNS.abilityAbbr[burnKey]} burn, −${2 * (o.strain ?? 2)} WP` };
  h.rebootBurn = h.strain?.kind === "burn" ? h.strain.amount : 0;
  h.wounded = !h.noWP && h.wp.value <= h.wp.threshold && h.wp.value > 0;
  h.dead = !h.noWP && h.wp.value <= 0;
  h.body = o.body;
  h.wp.pct = pct(h.wp.value, h.wp.max);
  h.wp.thresholdPct = pct(h.wp.threshold, h.wp.max);
  h.bp.pct = pct(h.bp.value, h.bp.max);
  h.vp.pct = pct(h.vp.value, h.vp.max);

  /* ----- Defenses ----- */
  const at = sys.attributes, ac = at.ac;
  const worn = wornArmor(items, ac);
  sys.armor = { category: worn.category, acp: worn.acp, nonProfACP: 0, impervium: worn.impervium, maxDex: Number.isFinite(worn.maxDex) ? worn.maxDex : null };
  ac.dex = Math.min(mod("dex"), worn.maxDex);
  ac.armor = worn.armor; ac.shield = worn.shield; ac.size = size.ac;
  ac.naturalAuto = o.natural ?? 0; ac.naturalTotal = ac.natural + ac.naturalAuto;
  ac.deflectionAuto = o.deflection ?? 0; ac.deflectionTotal = ac.deflection + ac.deflectionAuto;
  const base = 10 + ac.dex + size.ac + ac.deflectionTotal + ac.dodge + ac.misc + plus;
  ac.total = base + ac.armor + ac.shield + ac.naturalTotal;
  // Hardlight shields, and a few kits, count against touch attacks as well.
  ac.touch = base + (ac.touchShield ? ac.shield : worn.touch) + (ac.touchArmor ? ac.armor : 0);
  ac.flat = ac.total - Math.max(0, ac.dex) - Math.max(0, ac.dodge);
  const line = [["armor", ac.armor], ["shield", ac.shield], ["Dex", ac.dex], ["natural", ac.naturalTotal], ["deflection", ac.deflectionTotal], ["dodge", ac.dodge], ["size", size.ac], ["misc", ac.misc], [step > 0 ? "Veteran" : "Green", plus]];
  ac.breakdown = line.filter(([, v]) => v).map(([n, v]) => `${v > 0 ? "+" : "−"}${Math.abs(v)} ${n}`).join(", ");

  at.bab.base = o.bab;
  at.bab.total = o.bab + at.bab.bonus;
  at.bab.iteratives = iteratives(at.bab.total);
  // Tiny and smaller creatures wrestle with Dexterity.
  const small = ["fine", "diminutive", "tiny"].includes(sys.sizeKey);
  const grip = SNS.sizes[shiftSize(sys.sizeKey, o.heavy ?? 0)].cmb;
  at.cmb.total = at.bab.total + (small || has(items, "Agile Maneuvers") ? mod("dex") : mod("str")) + grip + at.cmb.bonus + plus;
  at.cmd.total = 10 + at.bab.total + mod("str") + mod("dex") + grip + ac.deflectionTotal + ac.dodge + at.cmd.bonus + plus;
  at.init.total = mod("dex") + at.init.bonus;
  for (const k of SAVES) {
    const sv = at.saves[k];
    sv.isGood = sv.good ? sv.good === "good" : !!o.good?.includes(k);
    sv.base = sv.isGood ? 2 + Math.floor(o.rank / 2) : Math.floor(o.rank / 3);
    sv.ability = k === "fort" && o.body === "cha" ? mod("cha") : mod(SNS.saves[k].ability);
    sv.adjust = plus;
    sv.total = sv.base + sv.ability + sv.bonus + plus;
  }
  at.speed.auto = o.speed ?? null;
  at.speed.total = Math.max(0, (o.speed ?? at.speed.base) + (o.speedBonus ?? 0) + at.speed.bonus);
  at.speed.line = [`${at.speed.total} ft.`, o.moves, at.speed.notes].filter(Boolean).join(", ");

  /* ----- Casting and martial training ----- */
  const m = sys.magic;
  if (o.castingAbility) m.ability = o.castingAbility;
  m.abilityMod = mod(m.ability);
  m.cl = o.cl || m.clBonus ? Math.max(0, (o.cl ?? 0) + m.clBonus) : 0;
  m.has = m.cl > 0 || m.type !== "none";
  m.msb = m.cl;
  m.msd = 11 + m.cl;
  m.dc = 10 + Math.floor(m.cl / 2) + m.abilityMod + m.dcBonus + plus;
  m.concentration = m.cl + m.abilityMod;
  m.sp.max = typed(m.sp.override, o.sp && m.cl > 0 ? Math.max(0, Math.floor(o.rank / 2) + m.abilityMod + SNS.drawbackPoints[m.leftover](o.rank)) : 0) + m.sp.bonus;
  const mt = sys.martial;
  mt.abilityKey = mt.ability;
  mt.practitionerMod = mt.ability ? mod(mt.ability) : 0;
  mt.dc = 10 + Math.floor(at.bab.total / 2) + mt.practitionerMod + mt.dcBonus + plus;

  /* ----- Skills ----- */
  let ranks = 0;
  for (const sk of Object.values(sys.customSkills)) {
    const name = sk.name.toLowerCase();
    sk.total = (sk.ability ? mod(sk.ability) + (name === "stealth" ? size.stealth : name === "fly" ? size.fly : 0) : 0)
      + sk.ranks + (sk.classSkill && sk.ranks ? 3 : 0) + sk.misc + (sk.acp ? worn.acp : 0) + plus;
    sk.untrained = false;
    ranks += sk.ranks;
  }
  sys.skillRanksSpent = ranks;
  sys.adjust = { attack: plus, damage: plus };
  const finesse = at.finesse || has(items, "Weapon Finesse") > 0;
  sys.attacks = (o.attacks ?? []).map(a => {
    if (finesse && a.system.rangeType === "melee" && mod("dex") > mod("str")) a.system.attackAbility = "dex";
    return a;
  });
}

const iteratives = total => {
  const list = [];
  for (let b = total; b > 0 || !list.length; b -= 5) { list.push(b >= 0 ? `+${b}` : `${b}`); if (list.length >= 4) break; }
  return list.join("/");
};

const rollData = sys => {
  const data = { rank: sys.rank, init: sys.attributes.init.total, bab: sys.attributes.bab.total, cmb: sys.attributes.cmb.total, cl: sys.magic?.cl ?? 0, abilities: {} };
  for (const [k, a] of Object.entries(sys.abilities)) { data.abilities[k] = { mod: a.mod, total: a.total }; data[k] = a.mod; }
  return data;
};

/* -------------------------------------------- */
/*  Enemy                                       */
/* -------------------------------------------- */

const TL_STEPS = ["1/4", "1/3", "1/2", ...Array.from({ length: 30 }, (_, i) => String(i + 1))];

export class EnemyData extends foundry.abstract.TypeDataModel {
  static defineSchema() {
    return {
      ...creatureSchema(),
      tl: str(),
      build: str("trooper", { choices: Object.keys(ENEMY_BUILDS) }),
      hd: int(1, { min: 1, max: 40 }),
      die: int(0, { min: 0 }),
      size: str("medium", { choices: Object.keys(SNS.sizes) }),
      barrier: str("none", { choices: Object.keys(BARRIERS) }),
      adjustment: str("none", { choices: Object.keys(ADJUSTMENTS) }),
      details: new SchemaField({
        type: str(), alignment: str(), encountered: str(), where: str(), weak: str(), languages: str(), gear: str(), space: str()
      }),
      tactics: new SchemaField({ before: str(), during: str(), morale: str() })
    };
  }

  prepareDerivedData() {
    const b = ENEMY_BUILDS[this.build], hd = this.hd, die = this.die || b.hd, items = this.parent.items;
    const at = this.attributes;
    const adjust = this.adjustment === "veteran" ? 1 : this.adjustment === "green" ? -1 : 0;
    const average = Math.floor(hd * (die + 1) / 2);
    const amount = b.per === "body" ? 10 + 6 * (hd - 1) : typeof b.per === "number" ? b.per * hd : average;
    const casting = this.magic.casting || b.casting || "none";
    this.dieUsed = die;
    this.castingUsed = casting;
    derive(this, items, {
      rank: hd, size: this.size, adjust,
      set: b.construct ? { con: null } : b.undead ? { con: null } : undefined,
      bab: progress(at.bab.progression || b.bab, hd),
      good: b.saves,
      body: b.construct ? "daemon" : b.undead ? "cha" : "con",
      bp: this.barrier === "none" ? 0 : b.pool === "bp" ? amount : average,
      vp: b.pool === "vp" ? amount : 0,
      regen: this.barrier === "bootleg" ? 3 : Math.max(3, hd),
      strain: this.barrier === "bootleg" ? 3 : 2,
      cl: casting === "none" ? 0 : casting === "high" ? hd : Math.max(1, Math.floor(hd * (casting === "mid" ? 3 / 4 : 1 / 2))),
      sp: true
    });
    this.talentBudget = { combat: b.combat ? Math.ceil(hd / 2) : 0, magic: casting === "none" ? 0 : 2 + this.magic.cl };
    this.feats = Math.ceil(hd / 2);

    // Threat Level: typed in, or one less than its Hit Dice; Veteran and Green move it one step.
    const auto = hd <= 1 ? "1/2" : String(hd - 1);
    const at0 = TL_STEPS.indexOf((this.tl || auto).trim());
    this.threat = at0 < 0 ? this.tl : TL_STEPS[Math.clamp(at0 + adjust, 0, TL_STEPS.length - 1)];
    this.threatAuto = auto;
  }

  getRollData() { return { ...rollData(this), hd: this.hd }; }
}

/* -------------------------------------------- */
/*  Companion                                   */
/* -------------------------------------------- */

export class CompanionData extends foundry.abstract.TypeDataModel {
  static defineSchema() {
    return {
      ...creatureSchema(),
      kind: str("daemon", { choices: Object.keys(COMPANION_KINDS) }),
      form: str(),
      cls: str(),
      wild: str("str", { choices: ["str", "dex"] }),
      owner: str(),
      level: new SchemaField({ auto: bool(true), value: int(1, { min: 1, max: 20 }) }),
      size: str(),
      scattered: bool(),
      details: new SchemaField({ type: str(), role: str(), languages: str(), gear: str() })
    };
  }

  /** The number this companion grows by, read from its owner. */
  static ownerLevel(kind, owner) {
    const s = ready(owner)?.system;
    if (!s) return null;
    if (kind === "daemon" || kind === "progeny") return s.magic?.cl ? s.magic.cl - (s.magic.hotZone ?? 0) : null;
    if (kind === "ghost") return owner.items.find(i => i.type === "class" && i.name === "Echo")?.system.levels ?? null;
    if (kind === "animal") return Math.max(1, Math.max(s.attributes.bab.total, s.skills?.handleAnimal?.ranks ?? 0, s.skills?.ride?.ranks ?? 0) - 3);
    if (kind === "custom") return s.rank;
    return null;
  }

  prepareDerivedData() {
    const items = this.parent.items, kind = this.kind;
    const forms = COMPANION_FORMS[kind] ?? {}, classes = COMPANION_CLASSES[kind] ?? {};
    this.formKey = forms[this.form] ? this.form : Object.keys(forms)[0] ?? "";
    this.clsKey = classes[this.cls] ? this.cls : Object.keys(classes)[0] ?? "";
    const form = forms[this.formKey] ?? {}, cls = classes[this.clsKey] ?? {};
    const owner = linkedActor(this.owner);
    const fromOwner = this.level.auto ? CompanionData.ownerLevel(kind, owner) : null;
    this.level.linked = fromOwner !== null;
    const L = Math.clamp(fromOwner ?? this.level.value, 1, 20);
    this.level.used = L;

    // Talents and mods on this sheet, and the ghost mods on its Echo's.
    const extra = kind === "ghost" ? (owner?.items?.filter(i => i.type === "feat" && i.system.group === "Ghost mod") ?? []) : [];
    const known = [...items.filter(i => ["talent", "feat"].includes(i.type)), ...extra];
    const fx = { natural: 0, grow: 0, speed: 0, heavy: 0, mounts: 0, bigger: 0, slams: 0, add: { str: 0, dex: 0, con: 0 } };
    this.applied = [];
    for (const [name, t] of Object.entries(COMPANION_TALENTS)) {
      const n = Math.min(t.max, known.filter(i => i.name === name).length);
      if (!n) continue;
      this.applied.push(n > 1 ? `${name} ×${n}` : name);
      for (const k of ["natural", "grow", "speed", "heavy", "mounts", "bigger", "slams"]) fx[k] += n * (t[k] ?? 0);
      for (const [k, v] of Object.entries(t.add ?? {})) fx.add[k] += n * v;
    }
    fx.natural += cls.natural ?? 0;
    fx.grow += cls.grow ?? 0;
    for (const [k, v] of Object.entries(cls.add ?? {})) fx.add[k] += v;
    if (cls.wild) { fx.add[this.wild] += 4; fx.bigger += 1; }
    if (cls.unarmed) fx.unarmed = true;
    const growth = GROWTH[kind];
    if (growth) for (const [k, v] of Object.entries(growth)) { if (k === "natural") fx.natural += fx.grow * v; else fx.add[k] += fx.grow * v; }
    // A thin-blooded or cheap line halves the pool, whoever's sheet the drawback is on.
    const drawback = kind === "daemon" ? "Unshielded" : kind === "progeny" ? "Frail Stock" : "";
    const thin = drawback && (has(items, drawback) || (owner?.items && has(owner.items, drawback)));
    if (thin) this.applied.push(drawback);

    const o = { rank: L, add: fx.add, heavy: fx.heavy, speedBonus: fx.speed, moves: form.moves };
    const scores = {};
    for (const k of ["str", "dex", "con", "int", "wis", "cha"]) if (form[k] !== undefined) scores[k] = form[k];
    const body = 10 + 6 * (L - 1);
    let special = "", skillsPer = 0, skillBonus = 0;

    if (kind === "daemon" || kind === "progeny") {
      const size = shiftSize(form.size, fx.grow);
      Object.assign(scores, cls.set ?? {});
      if (kind === "daemon") scores.con = null;
      Object.assign(o, {
        set: scores, size, speed: form.speed, bab: L, good: ["fort", "ref", ...(cls.will ? ["will"] : [])],
        natural: COMPANION_ARMOR[L] + (form.natural ?? 0) + fx.natural, body: kind === "daemon" ? "daemon" : "con",
        [kind === "daemon" ? "bp" : "vp"]: thin ? Math.floor(body / 2) : body
      });
      const up = fx.grow + fx.bigger;
      const attacks = cls.unarmed ? [] : form.attacks.map((a, i) => naturalWeapon(`natural-${i}`, a.count > 1 ? `${a.name} (×${a.count})` : a.name, stepDie(a.die, up), { damageType: a.type, count: a.count, modern: kind === "daemon" }));
      if (!cls.unarmed) for (let i = 0; i < (form.mounts ?? 0) + fx.mounts; i++) {
        attacks.push(naturalWeapon(`mount-${i}`, kind === "daemon" ? "Hardpoint" : form.mounts && !i ? "Thorn volley" : "Spitter", MOUNT_DAMAGE[shiftSize(size, fx.bigger)],
          { rangeType: "ranged", range: "30 ft.", damageType: kind === "daemon" ? "B, P or E" : "P or acid", damageAbility: "none", modern: kind === "daemon" }));
      }
      if (attacks.length === 1 && attacks[0].system.count === 1) attacks[0].system.damageMult = "1.5";
      o.attacks = attacks;
      skillsPer = cls.skills;
      special = [
        kind === "daemon" ? "darkvision 60 ft., low-light vision" : "darkvision 60 ft.",
        L >= 14 ? "Improved Evasion" : L >= 2 ? "Evasion" : "", L >= 6 ? (kind === "daemon" ? "Encryption" : "Imprinted") : "",
        L >= 9 && !cls.unarmed ? "Multiattack" : "", form.trip ? `+${form.trip} CMD vs. trip` : "", cls.note
      ].filter(Boolean).join("; ");
      this.increases = Math.floor(L / 4);
      if (kind === "daemon") this.immune = "bleed, disease, poison, paralysis, sleep, stunning, fatigue, exhaustion, Radiation Sickness, death effects, mind-affecting (except Weaving that targets synthetic minds)";
    } else if (kind === "ghost") {
      const g = GHOST, size = this.size || "medium", solid = this.clsKey === "hardlight";
      scores.con = null;
      if (size === "large") { fx.add.str += 4; fx.add.dex -= 2; }
      fx.add.dex += g.bonus[L];
      fx.add.cha = g.bonus[L];
      const cha = Math.floor((form.cha + g.bonus[L] + this.abilities.cha.bonus - 10) / 2) - Math.floor(this.abilities.cha.damage / 2);
      Object.assign(o, {
        set: scores, size, bab: progress(form.bab, L), good: form.saves, body: "none", bp: form.first + form.per * (L - 1),
        natural: solid ? g.armor[L] + fx.natural : 0, deflection: this.clsKey === "projection" ? Math.max(0, cha) : 0,
        moves: this.clsKey === "projection" && L >= 7 ? "fly 40 ft. (good)" : "", cl: form.cl(L), castingAbility: "cha"
      });
      const shift = (size === "small" ? -1 : size === "large" ? 1 : 0) + fx.bigger, count = 2 + fx.slams;
      o.attacks = solid ? [naturalWeapon("natural-0", `Slam (×${count})`, stepSlam(g.slam(L), shift), { img: "icons/svg/aura.svg", count, properties: L >= 4 ? "Magic" : "" })] : [];
      skillsPer = 2 + (this.formKey === "upload" ? Math.floor((form.int + this.abilities.int.bonus - 10) / 2) : 0);
      special = [
        "darkvision 60 ft.", L >= 11 ? "Improved Evasion" : L >= 3 ? "Evasion" : "", L >= 5 ? "Firewall (+4 vs. mind-affecting and Intrusion)" : "",
        L >= 2 ? `delivers touch effects within ${L >= 12 ? 60 : 30} ft.` : ""
      ].filter(Boolean).join("; ");
      this.resist = solid ? `DR ${L >= 15 ? 15 : L >= 10 ? 10 : 5}/energy` : this.clsKey === "projection" ? "Physical weapons pass through it" : "";
      this.immune = "bleed, disease, poison";
      this.increases = Math.floor(L / 5);
      this.magicTalents = g.talents(L) + (this.formKey === "upload" && L >= 12 ? 2 : 0);
    } else if (kind === "crew") {
      const lvl = Math.min(L, 15);
      Object.assign(o, { rank: lvl, size: this.size || "medium", bab: progress(this.attributes.bab.progression || "full", lvl), good: form.saves, body: "con",
        bp: Math.floor(form.hd + (lvl - 1) * (form.hd + 1) / 2) });
      if (this.magic.casting) o.cl = this.magic.casting === "high" ? lvl : Math.max(1, Math.floor(lvl * (this.magic.casting === "mid" ? 3 / 4 : 1 / 2)));
      o.sp = true;
      skillsPer = form.skills;
      special = form.note;
      this.increases = Math.floor(lvl / 4);
      this.combatTalents = Math.floor(lvl / 2);
    } else if (kind === "animal") {
      const hd = ANIMAL.hd[L];
      fx.add.str += ANIMAL.bonus[L];
      fx.add.dex += ANIMAL.bonus[L];
      Object.assign(o, { rank: hd, size: this.size || "medium", bab: progress(this.attributes.bab.progression || "threeQuarter", hd), good: ["fort", "ref"], body: "con",
        natural: ANIMAL.armor[L] + fx.natural, vp: form.aberrant ? Math.floor(8 + 4.5 * (hd - 1)) : 0 });
      skillsPer = 1;
      special = [L >= 15 ? "Improved Evasion" : L >= 3 ? "Evasion" : "", L >= 6 ? "Devotion" : "", L >= 9 ? "Multiattack" : ""].filter(Boolean).join("; ");
      this.increases = [4, 9, 14, 20].filter(n => n <= L).length;
    } else {
      Object.assign(o, { size: this.size || "medium", bab: progress(this.attributes.bab.progression || "threeQuarter", L), good: [], body: "con", natural: fx.natural });
      if (this.magic.casting) { o.cl = L; o.sp = true; }
    }
    derive(this, items, o);
    this.special = special;
    this.feats = Math.ceil(this.rank / 2);
    this.skillRanks = Math.max(0, skillsPer * this.rank + skillBonus);
    this.formLabel = form.label ?? "";
    this.clsLabel = cls.label ?? "";
    if (kind === "ghost") {
      const h = this.health;
      h.regen = typed(h.regenOverride, Math.max(3, this.rank));
      h.returnAt = Math.ceil(h.bp.max / (this.rank >= 13 ? 4 : 2));
      h.barrier = true;
    }
  }

  getRollData() { return rollData(this); }
}

/* -------------------------------------------- */
/*  Exo-frame                                   */
/* -------------------------------------------- */

export class FrameData extends foundry.abstract.TypeDataModel {
  static defineSchema() {
    return {
      pilot: str(),
      rating: int(1, { min: 1, max: 20 }),
      mode: str("piloted", { choices: Object.keys(FRAME.modes) }),
      size: str("medium", { choices: Object.keys(FRAME.sizes) }),
      powered: bool(true),
      surge: bool(),
      projector: bool(),
      scores: new SchemaField({ str: maybe({ min: 0 }), dex: maybe({ min: 0 }) }),
      health: new SchemaField({
        bp: new SchemaField({ value: int(10), temp: int(0, { min: 0 }), bonus: int(0) }),
        regenBonus: int(0), disrupted: bool(), wrecked: bool()
      }),
      core: new SchemaField({ value: int(1), bonus: int(0) }),
      attributes: new SchemaField({
        ac: new SchemaField({ armorBonus: int(0), enhancement: int(0, { min: 0 }), maxDexBonus: int(0), misc: int(0) }),
        speed: new SchemaField({ bonus: int(0), notes: str() }),
        slam: new SchemaField({ enhancement: int(0, { min: 0 }) }),
        cmb: new SchemaField({ bonus: int(0) }), cmd: new SchemaField({ bonus: int(0) }),
        resistances: str()
      }),
      hardpoints: int(0, { min: 0 }),
      modPoints: int(0),
      craft: maybe(),
      details: new SchemaField({ pattern: str(), origin: str(), network: str("woven") }),
      biography: html(),
      notes: html()
    };
  }

  prepareDerivedData() {
    const items = this.parent.items;
    const actor = ready(linkedActor(this.pilot)), p = actor?.system;
    const cls = actor?.items.find(i => i.type === "class" && i.name === "Ironclad");
    const arch = cls ? actor.items.filter(i => i.type === "feat" && i.system.category === "archetype" && i.system.className === "Ironclad") : [];
    const is = name => arch.some(a => a.name === name);
    this.built = !!cls;                       // An Ironclad's own frame grows with their Rank
    const r = this.rank = cls ? Math.max(1, cls.system.levels) : this.rating;
    const own = items.filter(i => i.type === "feat" && i.system.group === "Frame mod");
    const theirs = cls ? actor.items.filter(i => i.type === "feat" && i.system.group === "Frame mod") : [];
    this.modList = [...theirs.map(i => ({ item: i, from: "pilot" })), ...own.map(i => ({ item: i, from: "frame" }))];
    const n = (name, max = 1) => Math.min(max, this.modList.filter(m => m.item.name === name).length);
    const empty = this.mode === "empty", titan = this.size === "huge", powered = this.powered;
    this.sizeKey = this.size;
    const size = SNS.sizes[this.sizeKey];

    /* ----- Scores: the pilot's, unless the frame has its own ----- */
    const grown = this.built ? { medium: [0, 0], large: [2, -2], huge: [4, 0] }[this.size] : [0, 0];
    const push = Math.max(2 * n("Hydraulics", 2), this.surge ? 4 : 0);
    const ownScore = k => (powered && Number.isFinite(this.scores[k]) ? this.scores[k] : null);
    this.abilities = {};
    for (const k of Object.keys(SNS.abilities)) {
      const from = p?.abilities[k];
      let total = ownScore(k) ?? from?.total ?? 10;
      let wear = ownScore(k) === null && from ? from.mod - Math.floor((from.total - 10) / 2) : 0; // damage and burn still count
      if (k === "str") { if (empty) { total = 16; wear = 0; } total += (powered ? push : 0) + (empty ? 0 : grown[0]); }
      if (k === "dex") total += grown[1] - (powered ? 0 : 4);
      this.abilities[k] = { total, score: total, mod: Math.floor((total - 10) / 2) + wear, label: total, typed: ownScore(k) !== null };
    }
    const mod = k => this.abilities[k].mod;

    /* ----- Barrier Matrix and core ----- */
    const h = this.health;
    h.bp.max = Math.max(0, Math.max(10, (is("Scrap Knight") ? 7 : 5) * r) + 5 * n("Matrix Capacitor", this.built ? Math.max(1, Math.floor(r / 4)) : 99) + h.bp.bonus) * (titan && this.built ? 2 : 1);
    h.regen = Math.max(0, 2 + Math.floor(r / 2) + h.regenBonus);
    h.bp.pct = pct(h.bp.value, h.bp.max);
    h.noWP = true; h.showWP = false; h.showBP = true; h.barrier = true; h.wounded = false; h.dead = false;
    const drive = p?.abilities.int?.mod ?? 0;
    this.core.max = Math.max(0, Math.max(1, Math.floor(r / 2) + (this.built ? drive : 0)) + 2 * n("Overcharged Core", 2) + this.core.bonus);
    this.core.pct = pct(this.core.value, this.core.max);
    this.fullMatrix = this.built && r >= 13 && !is("Skyjack");
    this.surgeCost = this.built && r >= 4 ? (titan ? 0 : r >= 17 ? 1 : 2) : null;

    /* ----- Mods ----- */
    const budget = cls ? pickBudgets("Ironclad", r, arch).find(b => b.group === "Frame mod")?.max ?? r + 1 : r + 1;
    const used = this.modList.filter(m => !m.item.system.free).reduce((s, m) => s + (m.item.system.points || 0), 0);
    this.points = { max: budget + this.modPoints, used, over: used > budget + this.modPoints };
    const gun = is("Gun Platform");
    const mounts = this.built ? [gun ? 1 : 2, 8, 14].filter(x => x <= r).length : 0;
    this.mounts = { max: mounts + this.hardpoints + n("Extra Hardpoint", 2) };
    const mounted = items.filter(i => i.type === "weapon" && i.flags?.["silicon-and-solstice"]?.mounted);
    this.mounts.used = mounted.length;
    this.mounts.over = this.mounts.used > this.mounts.max;
    this.mountBonus = { attack: n("Targeting Suite") + (gun && r >= 9 ? (r >= 15 ? 2 : 1) : 0), damage: gun && r >= 9 ? (r >= 15 ? 2 : 1) : 0 };

    /* ----- Defenses ----- */
    const at = this.attributes, ac = at.ac, theirsAC = p?.attributes.ac;
    ac.armor = FRAME.armor + Math.floor(r / 5) + n("Reinforced Plating", 3) - (is("Scrap Knight") || is("Skyjack") ? 2 : 0) + ac.armorBonus + ac.enhancement;
    const shields = items.filter(i => i.type === "armor" && i.system.category === "shield" && i.system.equipped);
    const best = f => Math.max(0, ...shields.filter(f).map(i => i.system.armorBonus + i.system.enhancement));
    const beam = this.projector && n("Hardlight Projector") ? 2 : 0;
    ac.shield = Math.max(beam, best(() => true));
    const shieldTouch = Math.max(beam, best(i => i.system.touch));
    ac.maxDex = Math.max(0, (is("Skyjack") ? 3 : FRAME.maxDex) + ac.maxDexBonus);
    ac.dex = empty ? Math.min(0, mod("dex")) : Math.min(mod("dex"), ac.maxDex);
    ac.size = size.ac;
    ac.natural = empty ? 0 : theirsAC?.naturalTotal ?? theirsAC?.natural ?? 0;
    ac.deflection = empty ? 0 : theirsAC?.deflectionTotal ?? theirsAC?.deflection ?? 0;
    ac.dodge = empty ? 0 : theirsAC?.dodge ?? 0;
    const base = 10 + ac.dex + size.ac + ac.deflection + ac.dodge + ac.misc;
    ac.total = base + ac.armor + ac.shield + ac.natural;
    ac.touch = base + shieldTouch;
    ac.energyTouch = n("Heat Baffles") ? ac.touch + Math.floor(ac.armor / 2) : null;
    ac.flat = ac.total - Math.max(0, ac.dex) - Math.max(0, ac.dodge);
    this.armor = { category: "heavy", acp: FRAME.acp, nonProfACP: 0, impervium: 0, maxDex: ac.maxDex };

    const bab = p?.attributes.bab.total ?? 0;
    at.bab = { base: bab, total: bab, iteratives: iteratives(bab) };
    at.cmb.total = bab + mod("str") + size.cmb + at.cmb.bonus;
    at.cmd.total = 10 + bab + mod("str") + (empty ? 0 : mod("dex")) + size.cmb + ac.deflection + ac.dodge + at.cmd.bonus;
    const shift = p ? mod("dex") - p.abilities.dex.mod : mod("dex");
    at.init = { total: (p?.attributes.init.total ?? 0) + shift };
    at.saves = {};
    for (const k of SAVES) {
      const s = p?.attributes.saves[k], ability = mod(SNS.saves[k].ability);
      const sv = at.saves[k] = { base: s?.base ?? 0, bonus: s?.bonus ?? 0, adjust: s?.adjust ?? 0, ability: k === "fort" ? s?.ability ?? ability : ability };
      sv.total = sv.base + sv.bonus + sv.ability + sv.adjust;
    }
    at.speed.total = !powered ? 5 : Math.max(0, FRAME.speed + 10 * n("Servos", 2) + (this.surge ? 10 : 0) + at.speed.bonus);
    const moves = Object.entries(FRAME.moves).filter(([name]) => n(name)).map(([name, text]) => (name === "Thrusters" && is("Skyjack") && r >= 13 ? "fly 30 ft. (average)" : text));
    at.speed.line = [`${at.speed.total} ft.`, ...(powered ? moves : []), at.speed.notes].filter(Boolean).join(", ");
    this.defenses = [...Object.entries(FRAME.notes).filter(([name]) => n(name)).map(([, t]) => t), at.resistances].filter(Boolean).join("; ");

    /* ----- Its own weapons ----- */
    const fists = n("Power Fists") > 0;
    this.adjust = { attack: powered ? 0 : -2, damage: 0 };
    this.attacks = [naturalWeapon("frame-slam", fists ? "Power Fists" : "Frame slam", (fists ? FRAME.fists : FRAME.slam)[this.size], { modern: true, enhancement: at.slam.enhancement })];
    if (n("Breaching Saw")) this.attacks.push(naturalWeapon("frame-saw", "Breaching Saw", "1d10", { modern: true, damageType: "S", critRange: 19, properties: "Ignores 10 hardness" }));

    /* ----- Reboot check ----- */
    const crafts = Object.values(p?.customSkills ?? {}).filter(s => /craft/i.test(s.name) && /mech/i.test(s.name)).map(s => s.total);
    this.reboot = { dc: 10 + r, mod: typed(this.craft, crafts.length ? Math.max(...crafts) : p?.skills?.craft?.total ?? 0), source: Number.isFinite(this.craft) ? "typed in" : crafts.length ? "pilot's Craft (mechanical)" : p?.skills ? "pilot's Craft" : "no pilot" };
    this.magic = { cl: 0 };
  }

  getRollData() { return rollData(this); }
}
