import { SNS } from "../config.mjs";

const { SchemaField, NumberField, StringField, BooleanField, HTMLField, TypedObjectField } = foundry.data.fields;

const int = (initial = 0, opts = {}) => new NumberField({ required: true, nullable: false, integer: true, initial, ...opts });
const str = (initial = "", opts = {}) => new StringField({ required: true, blank: true, initial, ...opts });
const bool = (initial = false) => new BooleanField({ initial });

/**
 * A Reclaimer. Stores what the player types; everything the rules can work out
 * is derived in prepareDerivedData.
 */
export class CharacterData extends foundry.abstract.TypeDataModel {

  static defineSchema() {
    const ability = () => new SchemaField({
      base: int(10, { min: 0 }),
      bonus: int(0),
      damage: int(0, { min: 0 }),
      drain: int(0, { min: 0 })
    });

    const skills = {};
    for (const key of Object.keys(SNS.skills)) {
      skills[key] = new SchemaField({ ranks: int(0, { min: 0 }), classSkill: bool(), misc: int(0) });
    }

    return {
      abilities: new SchemaField(Object.fromEntries(Object.keys(SNS.abilities).map(k => [k, ability()]))),

      health: new SchemaField({
        wp: new SchemaField({ value: int(20), bonus: int(0) }),
        bp: new SchemaField({
          value: int(0),
          temp: int(0, { min: 0 }),
          method: str("average", { choices: ["average", "manual"] }),
          manual: int(0, { min: 0 }),
          bonus: int(0),
          perRank: int(0)
        }),
        vp: new SchemaField({ value: int(0), max: int(0, { min: 0 }), temp: int(0, { min: 0 }) }),
        burn: int(0, { min: 0 }),
        rebootBurn: int(2, { min: 0 }),
        disrupted: bool()
      }),

      attributes: new SchemaField({
        init: new SchemaField({ bonus: int(0) }),
        speed: new SchemaField({ bonus: int(0), notes: str() }),
        bab: new SchemaField({ bonus: int(0) }),
        cmb: new SchemaField({ bonus: int(0) }),
        cmd: new SchemaField({ bonus: int(0) }),
        ac: new SchemaField({ natural: int(0), deflection: int(0), dodge: int(0), misc: int(0) }),
        saves: new SchemaField({
          fort: new SchemaField({ bonus: int(0) }),
          ref: new SchemaField({ bonus: int(0) }),
          will: new SchemaField({ bonus: int(0) })
        }),
        resistances: str(),
        senses: str()
      }),

      skills: new SchemaField(skills),
      customSkills: new TypedObjectField(new SchemaField({
        name: str("Craft (…)"),
        ability: str("int"),
        ranks: int(0, { min: 0 }),
        classSkill: bool(),
        background: bool(true),
        trained: bool(),
        acp: bool(),
        misc: int(0)
      })),
      skillRankBonus: int(0),

      magic: new SchemaField({
        tradition: str(),
        type: str("none", { choices: Object.keys(SNS.magicTypes) }),
        ability: str("int"),
        sp: new SchemaField({ value: int(0), bonus: int(0) }),
        clBonus: int(0),
        talentBonus: int(0),
        network: str("saturated"),
        fallout: int(1, { min: 1, max: 7 }),
        sickness: str("none"),
        drawbacks: str(),
        boons: str(),
        leftover: int(0, { min: 0, max: 5 })
      }),

      martial: new SchemaField({
        tradition: str(),
        ability: str(""),
        focus: bool(true),
        talentBonus: int(0)
      }),

      resources: new TypedObjectField(new SchemaField({
        name: str("Resource"),
        value: int(0),
        max: int(0)
      })),

      credits: new SchemaField({ digital: int(0), credstick: int(0) }),

      details: new SchemaField({
        player: str(),
        concept: str(),
        lodge: str(),
        layer: str(),
        age: str(),
        height: str(),
        weight: str(),
        languages: str("Nu-Seattlese")
      }),

      biography: new HTMLField({ required: true, blank: true }),
      notes: new HTMLField({ required: true, blank: true })
    };
  }

  /* -------------------------------------------- */

  prepareDerivedData() {
    const actor = this.parent;
    const items = actor.items;
    const classes = items.filter(i => i.type === "class");
    const race = items.find(i => i.type === "race");

    // Rank = total class levels (minimum 1).
    const levels = classes.reduce((s, c) => s + (c.system.levels || 0), 0);
    this.rank = Math.max(1, levels);
    this.raceName = race?.name ?? "";
    this.classSummary = classes.map(c => `${c.name} ${c.system.levels}`).join(" / ");

    // Size
    this.sizeKey = SNS.sizes[race?.system.size] ? race.system.size : "medium";
    const size = SNS.sizes[this.sizeKey];

    /* ----- Abilities ----- */
    const racial = race?.system.abilityBonus ?? {};
    for (const [k, a] of Object.entries(this.abilities)) {
      a.racial = racial[k] ?? 0;
      a.score = a.base + a.bonus + a.racial;          // before drain (WP and threshold use this)
      a.total = a.score - a.drain;
      const dmg = a.damage + (k === "con" ? this.health.burn : 0);
      a.mod = Math.floor((a.total - 10) / 2) - Math.floor(dmg / 2);
    }
    const mod = k => this.abilities[k]?.mod ?? 0;

    /* ----- Class chassis ----- */
    let bab = 0, castingLevels = 0, classCL = 0, combatTalents = 0, skillRanks = 0;
    const saveBase = { fort: 0, ref: 0, will: 0 };
    let practitionerFromClass = "";
    const classSkillSet = new Set();
    let bpHD = 0, firstDie = true, classBP = 0;
    for (const c of classes) {
      const s = c.system;
      const L = s.levels || 0;
      bab += s.bab === "full" ? L : s.bab === "threeQuarter" ? Math.floor(L * 3 / 4) : Math.floor(L / 2);
      for (const k of Object.keys(saveBase)) {
        saveBase[k] += s.saves[k] ? 2 + Math.floor(L / 2) : Math.floor(L / 3);
      }
      if (s.casting !== "none" && L > 0) {
        castingLevels += L;
        classCL += s.casting === "high" ? L
          : s.casting === "mid" ? Math.max(1, Math.floor(L * 3 / 4))
          : Math.max(1, Math.floor(L / 2));
      }
      combatTalents += s.combatTalents === "expert" ? L
        : s.combatTalents === "adept" ? L - Math.floor(L / 4)
        : s.combatTalents === "proficient" ? Math.ceil(L / 2) : 0;
      classBP += L * (s.bpPerRank || 0);
      skillRanks += L * Math.max(1, s.skillsPerRank + mod("int"));
      if (!practitionerFromClass && s.practitioner) practitionerFromClass = s.practitioner;
      for (const [key, on] of Object.entries(s.classSkills ?? {})) if (on) classSkillSet.add(key);
      for (let i = 0; i < L; i++) {
        bpHD += firstDie ? s.hd : (s.hd + 1) / 2;
        firstDie = false;
      }
    }

    /* ----- Health: WP, BP, VP ----- */
    const h = this.health;
    const con = this.abilities.con;
    h.wp.threshold = con.score;
    h.wp.max = Math.max(0, 2 * con.score - 2 * (con.damage + h.burn) - con.drain + h.wp.bonus);
    h.bp.fromHD = Math.floor(bpHD);
    h.bp.max = Math.max(0, (h.bp.method === "manual" ? h.bp.manual : h.bp.fromHD) + classBP + h.bp.bonus + h.bp.perRank * this.rank);
    h.regen = Math.max(3, this.rank);
    h.reboots = h.rebootBurn > 0 ? Math.floor(h.burn / h.rebootBurn) : 0;
    h.wounded = h.wp.value <= h.wp.threshold && h.wp.value > 0;
    h.dead = h.wp.value <= 0;
    h.wp.pct = h.wp.max ? Math.clamp(h.wp.value / h.wp.max * 100, 0, 100) : 0;
    h.wp.thresholdPct = h.wp.max ? Math.clamp(h.wp.threshold / h.wp.max * 100, 0, 100) : 0;
    h.bp.pct = h.bp.max ? Math.clamp(h.bp.value / h.bp.max * 100, 0, 100) : 0;
    h.vp.pct = h.vp.max ? Math.clamp(h.vp.value / h.vp.max * 100, 0, 100) : 0;
    h.showVP = h.vp.max > 0 || h.vp.temp > 0;

    /* ----- Armor ----- */
    const worn = items.filter(i => i.type === "armor" && i.system.equipped);
    let armorBonus = 0, shieldBonus = 0, shieldTouch = 0, maxDex = Infinity, acp = 0, nonProfACP = 0, spellFailure = 0;
    let armorCategory = null, impervium = 0;
    const weight = { light: 1, medium: 2, heavy: 3 };
    for (const a of worn) {
      const s = a.system;
      const aur = s.material === "aurumite";
      const bonus = s.armorBonus + s.enhancement;
      const itemACP = aur ? Math.min(0, s.acp + 3) : s.acp;
      if (s.category === "shield") {
        shieldBonus += bonus;
        if (s.touch) shieldTouch += bonus;
      } else {
        armorBonus = Math.max(armorBonus, bonus);
        let cat = s.category;
        if (aur) cat = cat === "heavy" ? "medium" : "light";
        if (!armorCategory || weight[cat] > weight[armorCategory]) armorCategory = cat;
        if (s.material === "impervium") impervium = Math.max(impervium, SNS.impervium[s.category] ?? 0);
      }
      if (s.maxDex !== null && s.maxDex !== undefined) maxDex = Math.min(maxDex, s.maxDex + (aur ? 2 : 0));
      acp += itemACP;
      if (!s.proficient) nonProfACP += itemACP;
      spellFailure += Math.max(0, s.spellFailure - (aur ? 10 : 0));
    }
    this.armor = {
      category: armorCategory, acp, nonProfACP, spellFailure, impervium,
      maxDex: Number.isFinite(maxDex) ? maxDex : null
    };

    /* ----- Defenses ----- */
    const at = this.attributes;
    const dexMod = mod("dex");
    const dexAC = Math.min(dexMod, maxDex);
    const ac = at.ac;
    ac.armor = armorBonus;
    ac.shield = shieldBonus;
    ac.dex = dexAC;
    ac.size = size.ac;
    ac.total = 10 + armorBonus + shieldBonus + dexAC + size.ac + ac.natural + ac.deflection + ac.dodge + ac.misc;
    ac.touch = 10 + dexAC + size.ac + ac.deflection + ac.dodge + ac.misc + shieldTouch;
    ac.flat = ac.total - Math.max(0, dexAC) - Math.max(0, ac.dodge);

    at.bab.base = bab;
    at.bab.total = bab + at.bab.bonus;
    const iter = [];
    for (let b = at.bab.total; b > 0 || iter.length === 0; b -= 5) { iter.push(b); if (iter.length >= 4) break; }
    at.bab.iteratives = iter.map(b => (b >= 0 ? `+${b}` : `${b}`)).join("/");

    at.cmb.total = at.bab.total + mod("str") + size.cmb + at.cmb.bonus;
    at.cmd.total = 10 + at.bab.total + mod("str") + dexMod + size.cmb + ac.deflection + ac.dodge + at.cmd.bonus;
    at.init.total = dexMod + at.init.bonus;

    for (const [k, cfg] of Object.entries(SNS.saves)) {
      const sv = at.saves[k];
      sv.base = saveBase[k];
      sv.ability = mod(cfg.ability);
      sv.total = sv.base + sv.ability + sv.bonus;
    }

    // Speed: medium and heavy armor cost a third, rounded to 5 ft. (30 → 20, 20 → 15)
    const baseSpeed = race?.system.speed ?? (this.sizeKey === "small" ? 20 : 30);
    let speed = baseSpeed;
    if (armorCategory === "medium" || armorCategory === "heavy") speed -= Math.floor(baseSpeed / 15) * 5;
    at.speed.base = baseSpeed;
    at.speed.total = Math.max(0, speed + at.speed.bonus);

    /* ----- Magic (Spheres of Power) ----- */
    const m = this.magic;
    m.hasCasting = castingLevels > 0 || m.type !== "none";
    m.abilityMod = mod(m.ability);
    m.hotZone = m.type === "radiation" ? (m.fallout >= 6 ? 2 : m.fallout >= 3 ? 1 : 0) : 0;
    m.classCL = classCL;
    m.cl = classCL + m.clBonus + m.hotZone;
    m.msb = m.cl;
    m.msd = 11 + m.cl;
    m.dc = 10 + Math.floor(m.cl / 2) + m.abilityMod;
    m.concentration = m.cl + m.abilityMod;
    m.sp.tradition = castingLevels > 0 ? SNS.drawbackPoints[m.leftover](castingLevels) : 0;
    m.sp.max = Math.max(0, (castingLevels > 0 ? castingLevels + m.abilityMod : 0) + m.sp.tradition + m.sp.bonus);
    // A sphere costs a talent and brings its base abilities; each drawback grants one back.
    const talents = kind => items.filter(i => i.type === "talent" && i.system.kind === kind);
    const paid = kind => talents(kind).filter(i => !i.system.free && ["sphere", "talent"].includes(i.system.role)).length;
    const drawbacks = kind => talents(kind).filter(i => i.system.role === "drawback").length;
    m.talentsAvailable = (castingLevels > 0 ? 2 + classCL : 0) + m.talentBonus + drawbacks("magic");
    m.talentsUsed = paid("magic");

    /* ----- Martial (Spheres of Might) ----- */
    const mt = this.martial;
    mt.abilityKey = mt.ability || practitionerFromClass;
    mt.practitionerMod = mt.abilityKey ? mod(mt.abilityKey) : 0;
    mt.dc = 10 + Math.floor(at.bab.total / 2) + mt.practitionerMod;
    mt.talentsAvailable = combatTalents + mt.talentBonus + drawbacks("combat");
    mt.talentsUsed = paid("combat");

    /* ----- Skills ----- */
    const isClass = key => classSkillSet.has(key) || this.skills[key]?.classSkill;
    let advSpent = 0, bgSpent = 0;
    const skillTotal = (abilityKey, ranks, cs, misc, hasACP, key) => {
      let t = mod(abilityKey) + ranks + (cs && ranks > 0 ? 3 : 0) + misc;
      if (hasACP) t += acp;
      if (key === "stealth") t += size.stealth;
      if (key === "fly") t += size.fly;
      return t;
    };
    for (const [key, cfg] of Object.entries(SNS.skills)) {
      const sk = this.skills[key];
      let cs = isClass(key);
      if (key === "lore") cs = true;
      if (key === "artistry" && (isClass("craft") || isClass("perform"))) cs = true;
      sk.isClass = !!cs;
      sk.total = skillTotal(cfg.ability, sk.ranks, cs, sk.misc, cfg.acp, key);
      sk.untrained = !!cfg.trained && sk.ranks === 0;
      if (cfg.bg) bgSpent += sk.ranks; else advSpent += sk.ranks;
    }
    for (const sk of Object.values(this.customSkills)) {
      sk.total = skillTotal(sk.ability, sk.ranks, sk.classSkill, sk.misc, sk.acp, null);
      sk.untrained = sk.trained && sk.ranks === 0;
      if (sk.background) bgSpent += sk.ranks; else advSpent += sk.ranks;
    }
    const bgAvailable = 2 * levels;
    const normalAvailable = skillRanks + this.skillRankBonus;
    const bgOverflow = Math.max(0, bgSpent - bgAvailable);
    this.skillPoints = {
      normal: { available: normalAvailable, spent: advSpent + bgOverflow },
      background: { available: bgAvailable, spent: Math.min(bgSpent, bgAvailable) },
      overflow: bgOverflow,
      perRankNote: classes.length ? "" : "Add a class to count skill ranks."
    };
    this.skillPoints.normal.over = this.skillPoints.normal.spent > normalAvailable;

    /* ----- Class pools: Heat, Flux, Read... ----- */
    for (const [key, r] of Object.entries(this.resources)) {
      const pool = SNS.classPools[key];
      const cls = pool && classes.find(c => c.name === pool.class);
      r.auto = !!cls;
      if (cls) r.max = SNS.poolMax(pool, { system: this, items }, cls.system.levels);
    }

    /* ----- Cybernetics: the Augmented Threshold ----- */
    const majors = items.filter(i => i.type === "cybernetic" && i.system.grade === "major" && i.system.installed).length;
    const threshold = Math.max(0, mod("cha"));
    this.cyber = { majors, threshold };
    this.augmented = !race?.system.construct && (!!race?.system.augmented || majors > threshold);

    /* ----- Carrying ----- */
    let load = 0;
    for (const i of items) {
      if (!["weapon", "armor", "gear", "hypertech"].includes(i.type)) continue;
      load += (i.system.quantity ?? 1) * (i.system.weight ?? 0);
    }
    const s = this.abilities.str.total;
    let heavy;
    if (s <= 0) heavy = 0;
    else if (s < 30) heavy = SNS.heavyLoad[s];
    else heavy = SNS.heavyLoad[20 + (s % 10)] * Math.pow(4, Math.floor((s - 20) / 10));
    heavy = Math.floor(heavy * size.carry);
    this.encumbrance = {
      load: Math.round(load * 10) / 10,
      light: Math.floor(heavy / 3),
      medium: Math.floor(heavy * 2 / 3),
      heavy
    };
    const e = this.encumbrance;
    e.state = load > e.heavy ? "Overloaded" : load > e.medium ? "Heavy load" : load > e.light ? "Medium load" : "Light load";

    this.credits.total = this.credits.digital + this.credits.credstick;
  }

  /** Short-cut values for roll formulas, e.g. "1d20 + @init" or "@abilities.str.mod". */
  getRollData() {
    const data = {
      rank: this.rank,
      init: this.attributes.init.total,
      bab: this.attributes.bab.total,
      cmb: this.attributes.cmb.total,
      cl: this.magic.cl,
      abilities: {}
    };
    for (const [k, a] of Object.entries(this.abilities)) {
      data.abilities[k] = { mod: a.mod, total: a.total };
      data[k] = a.mod;
    }
    return data;
  }
}
