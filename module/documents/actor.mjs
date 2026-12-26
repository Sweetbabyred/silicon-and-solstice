import { SNS } from "../config.mjs";

const { DialogV2 } = foundry.applications.api;

/** Build "1d20 + 5[BAB] - 1[Size]" from labeled parts, skipping zeros. */
export function buildFormula(base, parts) {
  let f = base;
  for (const p of parts) {
    if (!p.value) continue;
    const label = p.label ? `[${p.label}]` : "";
    f += p.value < 0 ? ` - ${Math.abs(p.value)}${label}` : ` + ${p.value}${label}`;
  }
  return f;
}

export function signed(n) {
  n = Number(n) || 0;
  return n >= 0 ? `+${n}` : `${n}`;
}

/** Small HTML card used as chat flavor. */
export function chatCard(title, { label = "RIN // Log", tone = "", subtitle = "", tags = [], notes = [] } = {}) {
  const t = tags.filter(Boolean).map(x => `<span class="sns-tag">${x}</span>`).join("");
  const n = notes.filter(Boolean).map(x => `<div class="sns-note">${x}</div>`).join("");
  return `<div class="sns-chat ${tone}"><div class="sns-chat-label">${label}</div><div class="sns-chat-title">${title}</div>${subtitle ? `<div class="sns-chat-sub">${subtitle}</div>` : ""}${t ? `<div class="sns-tags">${t}</div>` : ""}${n}</div>`;
}

export class SnSActor extends Actor {

  getRollData() {
    return this.system.getRollData?.() ?? super.getRollData();
  }

  _magicTone() {
    return this.system.magic.type === "radiation" ? "rad" : "weave";
  }

  /** Enemies, companions and exo-frames; a Reclaimer is not one. */
  get isCreature() { return ["enemy", "companion"].includes(this.type); }

  /** Companions and frames tied to this actor. */
  get linkedUnits() {
    return globalThis.game?.actors?.filter?.(a => (a.type === "companion" && a.system.owner === this.id) || (a.type === "frame" && a.system.pilot === this.id)) ?? [];
  }

  /** A weapon the actor carries, or a natural weapon that only its sheet knows about. */
  getAttack(id) {
    return this.items.get(id) ?? this.system.attacks?.find(a => a.id === id);
  }

  /** New actors start full, with sensible token settings. */
  async _preCreate(data, options, user) {
    if (await super._preCreate?.(data, options, user) === false) return false;
    if (this.type === "companion" || this.type === "frame") this.updateSource({ prototypeToken: { actorLink: true, disposition: 1 } });
    if (this.type === "enemy") this.updateSource({ prototypeToken: { disposition: -1 } });
    // Something new starts full. A copy or an import keeps the numbers it came with.
    options.snsFill = this.type !== "character" && !data.system?.health;
  }

  _onCreate(data, options, userId) {
    super._onCreate?.(data, options, userId);
    if (userId !== game.user.id || this.pack || !options.snsFill) return;
    if (this.type === "frame") this.serviceFrame({ quiet: true });
    else if (this.isCreature) this.restoreAll({ quiet: true });
  }

  /** While its pools are full, a creature being built stays full as its Hit Dice change. */
  async _preUpdate(changed, options, user) {
    if (await super._preUpdate?.(changed, options, user) === false) return false;
    if (this.type !== "character") options.snsFull = this.fullPools(changed.system);
  }

  _onUpdate(changed, options, userId) {
    super._onUpdate?.(changed, options, userId);
    if (userId !== game.user.id) return;
    if (options.snsFull) this.keepFull(options.snsFull);
    this.#syncPilotPools(changed);
  }

  /** Which pools are full right now, leaving out any the change sets itself. */
  fullPools(changed = {}) {
    const { health: h, core, magic } = this.system;
    const full = (pool, own) => !!pool && pool.value >= pool.max && own?.value === undefined;
    return { wp: full(h.wp, changed.health?.wp), bp: full(h.bp, changed.health?.bp), vp: full(h.vp, changed.health?.vp), core: full(core, changed.core), sp: full(magic?.sp, changed.magic?.sp) };
  }

  keepFull(full) {
    const h = this.system.health, up = {};
    for (const k of ["wp", "bp", "vp"]) if (full[k] && h[k].value !== h[k].max) up[`system.health.${k}.value`] = h[k].max;
    if (full.core && this.system.core.value !== this.system.core.max) up["system.core.value"] = this.system.core.max;
    if (full.sp && this.system.magic.sp.value !== this.system.magic.sp.max) up["system.magic.sp.value"] = this.system.magic.sp.max;
    if (Object.keys(up).length) this.update(up, { snsSync: true });
  }

  /** An Ironclad's sheet also tracks Frame BP and Core charges. Whichever changes, the other follows. */
  #syncPilotPools(changed) {
    const PAIRS = [["frameBP", "health.bp.value"], ["frameCore", "core.value"]];
    const read = (o, path) => path.split(".").reduce((x, k) => x?.[k], o);
    if (this.type === "frame" && this.system.built) {
      const pilot = game.actors?.get(this.system.pilot);
      if (!pilot?.isOwner) return;
      const up = {};
      for (const [key, path] of PAIRS) {
        const v = read(this.system, path), r = pilot.system.resources?.[key];
        if (r?.auto && r.value !== v) up[`system.resources.${key}.value`] = v;
      }
      if (Object.keys(up).length) pilot.update(up);
    }
    if (this.type === "character" && changed.system?.resources) {
      const frame = this.linkedUnits.find(u => u.type === "frame" && u.isOwner && u.system.built);
      if (!frame) return;
      const up = {};
      for (const [key, path] of PAIRS) {
        const v = changed.system.resources[key]?.value;
        if (v !== undefined && v !== read(frame.system, path)) up[`system.${path}`] = v;
      }
      if (Object.keys(up).length) frame.update(up);
    }
  }

  /** An enemy's pools are the GM's business: its damage, healing and Reboot cards go to the GM alone. Its rolls follow the roll mode. */
  get logTo() {
    return this.type === "enemy" ? { whisper: ChatMessage.implementation.getWhisperRecipients("GM") } : {};
  }

  get speaker() {
    return ChatMessage.implementation.getSpeaker({ actor: this });
  }

  async _roll(formula, flavor, data = {}) {
    const roll = await new Roll(formula, data).evaluate();
    await roll.toMessage({ speaker: this.speaker, flavor });
    return roll;
  }

  /* -------------------------------------------- */
  /*  Checks                                      */
  /* -------------------------------------------- */

  async rollAbility(key) {
    const a = this.system.abilities[key];
    return this._roll(buildFormula("1d20", [{ value: a.mod, label: SNS.abilityAbbr[key] }]),
      chatCard(`${SNS.abilities[key]} check`, { label: "RIN // Check" }));
  }

  async rollSave(key, { title } = {}) {
    const s = this.system.attributes.saves[key];
    const cfg = SNS.saves[key];
    const formula = buildFormula("1d20", [
      { value: s.base, label: "Base" },
      { value: s.ability, label: SNS.abilityAbbr[cfg.ability] },
      { value: s.bonus, label: "Misc" },
      { value: s.adjust, label: "Adjust" }
    ]);
    return this._roll(formula, chatCard(title ?? `${cfg.label} save`, { label: "RIN // Saving throw" }));
  }

  async rollSkill(key) {
    const cfg = SNS.skills[key];
    const sk = this.system.skills?.[key];
    if (!cfg || !sk) return;
    const notes = [];
    if (sk.untrained) notes.push("Trained only, and you have no ranks.");
    return this._roll(`1d20 + ${sk.total}`, chatCard(`${cfg.label}`, { label: "RIN // Skill check",
      subtitle: `Skill check · ${SNS.abilityAbbr[cfg.ability]}${sk.isClass ? " · class skill" : ""}`, notes
    }));
  }

  async rollCustomSkill(id) {
    const sk = this.system.customSkills[id];
    if (!sk) return;
    const notes = sk.untrained ? ["Trained only, and you have no ranks."] : [];
    return this._roll(`1d20 + ${sk.total}`, chatCard(sk.name, { label: "RIN // Skill check",
      subtitle: `Skill check · ${SNS.abilityAbbr[sk.ability] ?? ""}`, notes
    }));
  }

  async rollInitiativeCheck() {
    // If this actor is in the active combat, use the tracker; otherwise just roll to chat.
    const combatant = game.combat?.combatants.find(c => c.actor?.id === this.id);
    if (combatant) return this.rollInitiative({ createCombatants: false });
    return this._roll(`1d20 + ${this.system.attributes.init.total}`, chatCard("Initiative", { label: "RIN // Combat log", tone: "sun" }));
  }

  async rollCMB() {
    return this._roll(`1d20 + ${this.system.attributes.cmb.total}`,
      chatCard("Combat maneuver", { label: "RIN // Combat log", tone: "sun", subtitle: `CMB ${signed(this.system.attributes.cmb.total)}` }));
  }

  async rollMagic(kind) {
    const m = this.system.magic;
    if (kind === "concentration") {
      return this._roll(buildFormula("1d20", [{ value: m.cl, label: "CL" }, { value: m.abilityMod, label: "CAM" }]),
        chatCard("Concentration", { label: "RIN // Casting", tone: this._magicTone() }));
    }
    return this._roll(buildFormula("1d20", [{ value: m.msb, label: "MSB" }]),
      chatCard("Magic skill check", { label: "RIN // Casting", tone: this._magicTone(), subtitle: "Counter, dispel or overcome (vs MSD)" }));
  }

  /* -------------------------------------------- */
  /*  Weapons                                     */
  /* -------------------------------------------- */

  /** Attack and damage numbers for a weapon, worked out from the actor. */
  getWeaponStats(item) {
    const sys = this.system;
    const w = item.system;
    const ranged = w.rangeType === "ranged";
    const atkKey = w.attackAbility || (ranged ? "dex" : "str");
    const atkMod = sys.abilities[atkKey]?.mod ?? 0;
    const onMount = this.type === "frame" && item.flags?.["silicon-and-solstice"]?.mounted ? sys.mountBonus : null;
    const size = SNS.sizes[sys.sizeKey]?.ac ?? 0;
    const nonProf = w.proficient ? 0 : -4;
    const armorPen = sys.armor?.nonProfACP ?? 0;
    const parts = [
      { value: sys.attributes.bab.total, label: "BAB" },
      { value: atkMod, label: SNS.abilityAbbr[atkKey] },
      { value: size, label: "Size" },
      { value: w.enhancement, label: "Enh" },
      { value: w.attackBonus, label: "Misc" },
      { value: nonProf, label: "Nonproficient" },
      { value: armorPen, label: "Armor" },
      { value: onMount?.attack, label: "Mount" },
      { value: sys.adjust?.attack, label: this.type === "frame" ? "Unpowered" : "Adjust" }
    ];
    const attack = parts.reduce((s, p) => s + (p.value || 0), 0);

    // Damage ability: energy weapons never add Strength.
    let dmgMod = 0;
    const dKey = w.damageAbility;
    if (dKey && dKey !== "none" && !(w.energy && dKey === "str")) {
      const m = sys.abilities[dKey]?.mod ?? 0;
      const mult = Number(w.damageMult);
      dmgMod = m < 0 ? (mult === 0 ? 0 : m) : Math.floor(m * mult);
    }
    const dmgParts = [
      { value: dmgMod, label: dKey && dKey !== "none" ? SNS.abilityAbbr[dKey] : "" },
      { value: w.enhancement, label: "Enh" },
      { value: w.damageBonus, label: "Misc" },
      { value: onMount?.damage, label: "Mount" },
      { value: sys.adjust?.damage, label: "Adjust" }
    ];
    const dmgStatic = dmgParts.reduce((s, p) => s + (p.value || 0), 0);
    const threat = w.critMult < 2 ? "—" : w.critRange < 20 ? `${w.critRange}–20/×${w.critMult}` : `×${w.critMult}`;
    return {
      parts, attack, attackLabel: signed(attack), dmgParts, dmgStatic,
      damageLabel: `${w.damage}${dmgStatic ? ` ${dmgStatic > 0 ? "+" : "−"} ${Math.abs(dmgStatic)}` : ""}`,
      threat, vsTouch: w.energy
    };
  }

  _weaponTags(item) {
    const w = item.system;
    return [
      w.energy ? "vs Touch AC" : "vs AC",
      w.penetrating ? `Penetrating ${w.penetrating}` : "",
      w.burnThrough ? `Burn-through ${w.burnThrough}` : "",
      w.modern ? "Modern" : w.family === "natural" ? "Natural" : "Crude",
      w.properties
    ];
  }

  async rollAttack(item) {
    const w = item.system;
    const stats = this.getWeaponStats(item);
    const notes = [];

    // Spend charges or rounds when the weapon uses them per attack or per burst.
    if (w.charges.max > 0 && w.usage > 0 && w.usagePer !== "round") {
      if (w.charges.value < w.usage) {
        const powered = ["chain", "power", "kinetic"].includes(w.family);
        notes.push(powered ? "<b>Out of charge.</b> It works as an ordinary weapon of its shape and loses its technology properties." : "<b>Empty.</b> Reload or swap the cell.");
      } else {
        await item.update({ "system.charges.value": w.charges.value - w.usage });
        notes.push(`Spent ${w.usage} (${w.charges.value - w.usage}/${w.charges.max} left).`);
      }
    }

    const formula = buildFormula("1d20", stats.parts);
    const roll = await new Roll(formula).evaluate();
    const nat = roll.dice[0]?.total ?? 0;
    const threat = w.critMult > 1 && nat >= w.critRange;
    if (nat === 20) notes.push("Natural 20: automatic hit.");
    if (nat === 1) notes.push("Natural 1: automatic miss.");
    if (threat) notes.push(`<b>Critical threat!</b> Confirmation rolled below. A confirmed crit deals ×${w.critMult} damage <b>plus ${w.critMult} WP</b>, and Disrupts the target.`);
    if (this.system.health.wounded) notes.push(this.type === "character" ? "You are wounded and staggered." : `${this.name} is wounded and staggered.`);
    if (w.count > 1) notes.push(`One of ${w.count} attacks in a full attack.`);

    await roll.toMessage({
      speaker: this.speaker,
      flavor: chatCard(`${item.name}: attack`, { label: "RIN // Combat log", tone: "sun", subtitle: `${stats.threat} · ${w.damage} ${w.damageType}`, tags: this._weaponTags(item), notes })
    });

    if (threat) {
      const confirm = await new Roll(formula).evaluate();
      await confirm.toMessage({
        speaker: this.speaker,
        flavor: chatCard(`${item.name}: confirm critical`, { label: "RIN // Combat log · Critical threat", tags: [w.energy ? "vs Touch AC" : "vs AC"] })
      });
    }
    return roll;
  }

  async rollDamage(item, { critical = false } = {}) {
    const w = item.system;
    const stats = this.getWeaponStats(item);
    const one = buildFormula(w.damage || "0", stats.dmgParts);
    const mult = critical ? Math.max(1, w.critMult) : 1;
    const formula = mult > 1 ? Array(mult).fill(`(${one})`).join(" + ") : one;
    const notes = [];
    if (critical) notes.push(`<b>+${w.critMult} WP</b> to the target, even if its Barrier holds. The target is <b>Disrupted</b>. Armor does not reduce this (Impervium does).`);
    if (w.energy) notes.push("Energy: energy resistance applies; DR does not.");
    return this._roll(formula, chatCard(`${item.name}: ${critical ? "critical damage" : "damage"}`, { label: "RIN // Combat log", tone: critical ? "" : "sun",
      subtitle: w.damageType, tags: [w.burnThrough ? `Burn-through ${w.burnThrough}` : "", w.energy ? "Energy" : ""], notes
    }));
  }

  /* -------------------------------------------- */
  /*  Wounds & Barrier                            */
  /* -------------------------------------------- */

  /**
   * Apply damage in the setting's order: temp BP → BP → temp VP → VP → WP.
   * @param {object} o
   * @param {number} o.amount        Damage rolled (already multiplied on a crit)
   * @param {number} [o.critMult]    On a confirmed crit, the weapon's multiplier: that much extra WP
   * @param {boolean} [o.nonlethal]  Nonlethal: BP/VP only
   * @param {boolean} [o.direct]     Damage that goes straight to WP
   */
  async applyDamage({ amount = 0, critMult = 0, nonlethal = false, direct = false, brace = false } = {}) {
    if (this.type === "frame") return this._damageFrame({ amount, critMult, nonlethal, direct, brace });
    const h = this.system.health;
    if (h.noWP) return this._damageGhost({ amount, critMult });
    const wpBefore = h.wp.value, threshold = h.wp.threshold, wasDisrupted = h.disrupted, bpMax = h.bp.max;
    let left = Math.max(0, Math.floor(amount));
    const pools = { tempBP: h.bp.temp, bp: h.bp.value, tempVP: h.vp.temp, vp: h.vp.value };
    const before = { ...pools };
    const hadPools = (h.bp.value + h.bp.temp + h.vp.value + h.vp.temp) > 0;

    if (!direct) {
      for (const k of ["tempBP", "bp", "tempVP", "vp"]) {
        const take = Math.min(Math.max(0, pools[k]), left);
        pools[k] -= take;
        left -= take;
      }
    }

    let wpDamage;
    if (nonlethal) wpDamage = hadPools ? 0 : (critMult > 0 ? critMult : 1);
    else wpDamage = left + (critMult > 0 ? critMult : 0);

    const impervium = this.system.armor?.impervium ?? 0;
    let blocked = 0;
    if (wpDamage > 0 && impervium) {
      blocked = Math.min(impervium, wpDamage);
      wpDamage -= blocked;
    }

    const wp = wpBefore - wpDamage;
    const bpBroke = before.bp > 0 && pools.bp <= 0 && bpMax > 0;
    // Only something with a Barrier can be Disrupted.
    const hasBarrier = this.type === "character" || h.barrier;
    const disrupted = wasDisrupted || (hasBarrier && (wpDamage > 0 || bpBroke));

    await this.update({
      "system.health.bp.temp": pools.tempBP,
      "system.health.bp.value": pools.bp,
      "system.health.vp.temp": pools.tempVP,
      "system.health.vp.value": pools.vp,
      "system.health.wp.value": wp,
      "system.health.disrupted": disrupted
    });

    // Report
    const lines = [];
    const lost = (k, label) => before[k] - pools[k] ? `−${before[k] - pools[k]} ${label}` : "";
    const parts = [lost("tempBP", "temp BP"), lost("bp", "BP"), lost("tempVP", "temp VP"), lost("vp", "VP"), wpDamage ? `−${wpDamage} WP` : ""].filter(Boolean);
    lines.push(parts.length ? parts.join(", ") : "No effect.");
    if (blocked) lines.push(`Impervium stopped ${blocked} WP.`);
    if (disrupted && !wasDisrupted) lines.push("<b>Disrupted:</b> the Barrier stops regenerating.");
    const machine = h.body === "daemon";
    const person = this.type === "character" || this.system.kind === "crew";
    if (wp <= 0) lines.push(machine ? "<b>Destroyed</b> (0 WP or less)." : person ? "<b>Dead</b> (0 WP or less). Cloning, or a Defibrillator in time." : "<b>Dead</b> (0 WP or less).");
    else if (wp <= threshold && wpBefore > threshold) lines.push(`<b>Wounded</b> (at or below ${threshold} WP): staggered, and each standard or move action costs 1 WP${machine || h.body === "cha" ? "" : " and a DC 10 Con check"}.`);
    await ChatMessage.implementation.create({
      ...this.logTo, speaker: this.speaker,
      content: chatCard(`${this.name} takes ${Math.floor(amount)}${critMult ? ` + ${critMult} crit WP` : ""}`, { label: wpDamage > 0 ? "RIN // Barrier event · Body breach" : "RIN // Barrier event", tone: wpDamage > 0 ? "" : "weave",
        tags: [nonlethal ? "Nonlethal" : "", direct ? "Straight to WP" : ""], notes: lines
      })
    });
  }

  /** A ghost is a Barrier with nothing under it: crit WP strikes its BP, and at 0 BP it falls back to Ride. */
  async _damageGhost({ amount, critMult }) {
    const h = this.system.health;
    let left = Math.max(0, Math.floor(amount)) + critMult;
    const temp = Math.min(h.bp.temp, left);
    left -= temp;
    const bp = Math.min(Math.max(0, h.bp.value), left);
    left -= bp;
    const now = Math.max(0, h.bp.value) - bp, down = now <= 0, cha = this.system.abilities.cha.score;
    const scattered = down && left >= cha;
    const notes = [[temp ? `−${temp} temp BP` : "", bp ? `−${bp} BP` : ""].filter(Boolean).join(", ") || "No effect."];
    if (critMult) notes.push(`The crit's ${critMult} WP strikes its BP instead.`);
    if (scattered) notes.push(`<b>Scattered</b> (${left} past 0, Charisma ${cha}): dormant for ${this.system.rank >= 13 ? "1 round" : "1 minute"}, then it can Ride. It cannot Manifest or Jump for 24 hours.`);
    else if (down) notes.push(`<b>Collapsed:</b> it falls back into its Echo's implants to Ride. It can Manifest or Jump again at ${h.returnAt} BP.`);
    await this.update({ "system.health.bp.temp": h.bp.temp - temp, "system.health.bp.value": now, ...(down ? { "system.cls": "ride", "system.scattered": scattered || this.system.scattered } : {}) });
    await ChatMessage.implementation.create({ ...this.logTo, speaker: this.speaker, content: chatCard(`${this.name} takes ${Math.floor(amount)}`, { label: "RIN // Resident process", tone: down ? "" : "weave", notes }) });
  }

  /**
   * A frame's Barrier takes the hit first: temp BP, then BP, and only then its pilot.
   * While it has BP, a crit's extra WP strikes the frame instead. Brace stops anything carrying past it.
   */
  async _damageFrame({ amount, critMult, nonlethal, direct, brace }) {
    const sys = this.system, h = sys.health;
    const pilot = sys.mode === "piloted" ? globalThis.game?.actors?.get(sys.pilot) : null;
    const shielded = !direct && h.bp.value + h.bp.temp > 0;
    const braced = brace && shielded && sys.core.value > 0;
    let left = Math.max(0, Math.floor(amount)) + (shielded ? critMult : 0);
    const notes = [];
    let temp = 0, bp = 0;
    if (shielded) {
      temp = Math.min(h.bp.temp, left); left -= temp;
      bp = Math.min(Math.max(0, h.bp.value), left); left -= bp;
    }
    const now = h.bp.value - bp, broke = bp > 0 && now <= 0;
    notes.push([temp ? `−${temp} temp BP` : "", bp ? `−${bp} BP (${now}/${h.bp.max})` : ""].filter(Boolean).join(", ") || (direct ? "Straight past the frame." : "The frame has no BP left."));
    if (shielded && critMult) notes.push(`The crit's ${critMult} WP strikes the frame's BP, not its pilot.`);
    if (broke) notes.push(sys.fullMatrix ? "<b>Frame Disrupted.</b> Full Matrix: its BP keep regenerating." : "<b>Frame Disrupted:</b> its BP stop regenerating, and damage carries on to the pilot.");
    if (braced) notes.push(`<b>Brace</b> (1 charge, ${sys.core.value - 1} left): ${left ? `${left} damage stopped.` : "nothing carried past the frame."}`);
    const carry = braced ? 0 : left;
    const passes = carry > 0 || (!shielded && critMult > 0);
    const wrecked = passes && sys.mode === "empty";
    if (wrecked) notes.push("<b>Wrecked.</b> Damage past an empty frame's BP wrecks it.");
    else if (passes && !(pilot?.isOwner)) notes.push(`<b>${carry} damage${!shielded && critMult ? ` and ${critMult} crit WP` : ""} carries to ${pilot ? pilot.name : "the pilot"}.</b> ${pilot ? "Apply it on their sheet." : "No pilot is linked."}`);
    await this.update({
      "system.health.bp.temp": h.bp.temp - temp, "system.health.bp.value": now,
      "system.health.disrupted": h.disrupted || broke, ...(wrecked ? { "system.health.wrecked": true } : {}),
      ...(braced ? { "system.core.value": sys.core.value - 1 } : {})
    });
    await ChatMessage.implementation.create({ ...this.logTo, speaker: this.speaker, content: chatCard(`${this.name} takes ${Math.floor(amount)}${critMult ? ` + ${critMult} crit WP` : ""}`, {
      label: "RIN // Frame telemetry", tone: broke || wrecked ? "" : "weave", tags: [nonlethal ? "Nonlethal" : "", direct ? "Straight to WP" : ""], notes }) });
    if (passes && !wrecked && pilot?.isOwner) await pilot.applyDamage({ amount: carry, critMult: shielded ? 0 : critMult, nonlethal, direct });
  }

  async heal({ pool, amount }) {
    const h = this.system.health;
    amount = Math.max(0, Math.floor(amount));
    const map = {
      bp: ["system.health.bp.value", h.bp.value, h.bp.max, "BP"],
      wp: ["system.health.wp.value", h.wp.value, h.wp.max, "WP"],
      vp: ["system.health.vp.value", h.vp.value, h.vp.max, "VP"],
      tempBP: ["system.health.bp.temp", h.bp.temp, Infinity, "temporary BP"],
      tempVP: ["system.health.vp.temp", h.vp.temp, Infinity, "temporary VP"]
    };
    const [path, value, max, label] = map[pool];
    // Temporary points don't stack: keep the higher.
    const next = pool.startsWith("temp") ? Math.max(value, amount) : Math.min(max, value + amount);
    await this.update({ [path]: next });
    await ChatMessage.implementation.create({
      ...this.logTo, speaker: this.speaker,
      content: chatCard(`${this.name} ${pool.startsWith("temp") ? "gains" : "recovers"} ${label}`, { label: pool === "wp" || pool === "vp" || pool === "tempVP" ? "RIN // Medical" : "RIN // Barrier event", tone: "weave", notes: [`${label}: ${value} → ${next}`] })
    });
  }

  async regenerate() {
    const h = this.system.health;
    if (this.type !== "character" && !h.barrier) return ui.notifications.info(`${this.name} has no Barrier to regenerate.`);
    if (h.disrupted && !this.system.fullMatrix) return ui.notifications.warn(`${this.name} is Disrupted: the Barrier doesn't regenerate until it Reboots, is restarted, or a minute passes without damage.`);
    const prev = h.bp.value, max = h.bp.max;
    const next = Math.min(max, prev + h.regen);
    if (next <= prev) return ui.notifications.info("Barrier is already full.");
    const notes = [`+${next - prev} BP (${next}/${max})`];
    const back = h.disrupted && next >= max / 2; // Full Matrix
    if (back) notes.push("<b>Disrupted ends:</b> the frame is back to half its BP.");
    if (this.system.kind === "ghost" && prev < h.returnAt && next >= h.returnAt && !this.system.scattered) notes.push("It can Manifest or Jump again.");
    await this.update({ "system.health.bp.value": next, ...(back ? { "system.health.disrupted": false } : {}) });
    await ChatMessage.implementation.create({
      ...this.logTo, speaker: this.speaker,
      content: chatCard(this.type === "character" ? "Barrier Regeneration" : `${this.name}: Barrier Regeneration`, { label: "RIN // Barrier event", tone: "weave", notes })
    });
  }

  async reboot() {
    const h = this.system.health;
    if (this.type === "frame") return this._rebootFrame();
    if (!h.disrupted) return ui.notifications.warn(this.type === "character" ? "You can only Reboot while Disrupted." : `${this.name} can only Reboot while Disrupted.`);
    if (this.isCreature && !h.strain) return ui.notifications.warn(`${this.name} cannot Reboot.`);
    if (h.strain?.kind === "wp") return this._rebootDaemon();
    const burn = h.rebootBurn, max = h.bp.max, threshold = h.wp.threshold;
    const wp = h.wp.value - 2 * burn;
    await this.update({
      "system.health.bp.value": max,
      "system.health.disrupted": false,
      "system.health.burn": h.burn + burn,
      "system.health.wp.value": wp,
      ...(this.system.resources?.flux?.auto ? { "system.resources.flux.value": this.system.resources.flux.max } : {})
    });
    const notes = [
      `Full-round action; provokes attacks of opportunity.`,
      `BP refilled to ${max}. Disrupted ends.`,
      burn ? `<b>Barrier Strain:</b> ${burn} Con burn (−${2 * burn} WP, ${wp} left). Only rest removes it.` : "No Barrier Strain."
    ];
    if (wp <= threshold && wp > 0) notes.push("<b>Wounded.</b>");
    if (wp <= 0) notes.push("<b>Dead.</b>");
    await ChatMessage.implementation.create({ ...this.logTo, speaker: this.speaker, content: chatCard(`${this.name} Reboots`, { label: "RIN // Barrier event · Emergency failsafe", notes }) });
  }

  /** A DAEMON pays for a Reboot in WP. It is a sacrifice, not damage, so it does not Disrupt. */
  async _rebootDaemon() {
    const h = this.system.health, cost = h.strain.amount, max = h.bp.max, threshold = h.wp.threshold;
    const wp = h.wp.value - cost;
    await this.update({ "system.health.bp.value": max, "system.health.disrupted": false, "system.health.wp.value": wp });
    const notes = ["Full-round action; provokes attacks of opportunity.", `BP refilled to ${max}. Disrupted ends.`, `<b>Sacrificed ${cost} WP</b> (${wp} left). Only Weaving healing or an engineer restores it.`];
    if (wp <= 0) notes.push("<b>Destroyed.</b>"); else if (wp <= threshold) notes.push("<b>Wounded.</b>");
    await ChatMessage.implementation.create({ ...this.logTo, speaker: this.speaker, content: chatCard(`${this.name} Reboots`, { label: "RIN // Barrier event · Emergency failsafe", notes }) });
  }

  /** Rebooting a frame from inside is a Craft (mechanical) check, and costs no Barrier Strain. */
  async _rebootFrame() {
    const sys = this.system, h = sys.health;
    if (!h.disrupted) return ui.notifications.warn(`${this.name} is not Disrupted.`);
    const roll = await new Roll(buildFormula("1d20", [{ value: sys.reboot.mod, label: "Craft" }])).evaluate();
    const ok = roll.total >= sys.reboot.dc, max = h.bp.max;
    if (ok) await this.update({ "system.health.bp.value": max, "system.health.disrupted": false });
    await roll.toMessage({ speaker: this.speaker, flavor: chatCard(`${this.name}: frame reboot`, {
      label: "RIN // Frame telemetry", tone: ok ? "weave" : "", subtitle: `Craft (mechanical) vs. DC ${sys.reboot.dc} · full-round action`,
      notes: [ok ? `<b>Online.</b> BP refilled to ${max}. Disrupted ends, with no Barrier Strain.` : "<b>No start.</b> The action is spent; you can try again."] }) });
  }

  /** Spend charges from a frame's power core. */
  async spendCore(amount, title = "Core draw", { notes = [], update = {} } = {}) {
    const core = this.system.core, max = core.max;
    if (amount > core.value) return ui.notifications.warn(`${this.name}'s core has ${core.value} charge${core.value === 1 ? "" : "s"} left.`);
    const left = core.value - amount;
    await this.update({ "system.core.value": left, ...update });
    await ChatMessage.implementation.create({ ...this.logTo, speaker: this.speaker, content: chatCard(title, { label: "RIN // Frame telemetry", tone: "sun", notes: [...notes, `${amount ? `−${amount} charge${amount > 1 ? "s" : ""}. ` : ""}${left}/${max} left.`] }) });
  }

  async toggleSurge() {
    const sys = this.system, r = sys.rank;
    if (sys.surge) return this.update({ "system.surge": false });
    if (sys.surgeCost === null) return ui.notifications.warn("Servo Surge needs an Ironclad pilot of Rank 4.");
    return this.spendCore(sys.surgeCost, "Servo Surge", { update: { "system.surge": true }, notes: [
      `Swift action: +4 enhancement to Strength, +10 ft., and one extra attack on a full attack, until the ${r >= 15 ? "end" : "start"} of the next turn.`] });
  }

  /** A Capsule Battery puts back half the core, once per fight. */
  async refuelCore() {
    const { value, max } = this.system.core, next = Math.min(max, value + Math.floor(max / 2));
    if (next <= value) return ui.notifications.info("The core is full.");
    await this.update({ "system.core.value": next });
    await ChatMessage.implementation.create({ ...this.logTo, speaker: this.speaker, content: chatCard(`${this.name}: Capsule Battery`, { label: "RIN // Frame telemetry", tone: "sun", notes: [`Full-round action, once per fight. Core ${value} → ${next}/${max}.`] }) });
  }

  /** Eight hours with the tools out: everything on the frame is back. */
  async serviceFrame({ quiet = false } = {}) {
    const sys = this.system, was = sys.health.wrecked;
    await this.update({ "system.health.bp.value": sys.health.bp.max, "system.health.bp.temp": 0, "system.health.disrupted": false, "system.health.wrecked": false, "system.core.value": sys.core.max, "system.surge": false });
    if (!quiet) await ChatMessage.implementation.create({ ...this.logTo, speaker: this.speaker, content: chatCard(`${this.name}: full service`, { label: "RIN // Frame telemetry", tone: "sun", notes: [`BP ${sys.health.bp.max}, core ${sys.core.max}.${was ? " Rebuilt from a wreck." : ""}`] }) });
  }

  /** Put every pool back to full: a DAEMON rebuilt overnight, a creature regrown, an enemy ready for the next fight. */
  async restoreAll({ quiet = false } = {}) {
    const h = this.system.health, m = this.system.magic;
    await this.update({
      "system.health.bp.temp": 0, "system.health.vp.temp": 0, "system.health.vp.value": h.vp.max, "system.health.bp.value": h.bp.max,
      "system.health.wp.value": h.wp.max + 2 * (h.body === "daemon" || h.noWP ? 0 : h.burn), "system.health.burn": 0, "system.health.disrupted": false,
      "system.magic.sp.value": m.sp.max, "system.martial.focus": true, ...(this.type === "companion" ? { "system.scattered": false } : {})
    });
    if (!quiet) await ChatMessage.implementation.create({ ...this.logTo, speaker: this.speaker, content: chatCard(`${this.name}: back to full`, { label: "RIN // Rest cycle", tone: "sun", notes: ["Every pool is full."] }) });
  }

  /** What a companion gets back when its owner rests. */
  async restCompanion(kind, options) {
    return ["daemon", "progeny", "ghost"].includes(this.system.kind) ? this.restoreAll(options) : this.rest(kind, options);
  }

  async rest(kind, { quiet = false } = {}) {
    const h = this.system.health;
    const sys = this.system;
    const restored = 2 * h.burn;
    const extra = kind === "day" ? Math.floor(sys.rank / 2) : 1;
    const wpBefore = h.wp.value;
    const wp = Math.min(h.wp.max + restored, wpBefore + restored + extra);
    await this.update({
      "system.health.bp.value": h.bp.max,
      "system.health.bp.temp": 0,
      "system.health.vp.value": h.vp.max,
      "system.health.vp.temp": 0,
      "system.health.burn": 0,
      "system.health.disrupted": false,
      "system.health.wp.value": wp,
      "system.magic.sp.value": sys.magic.sp.max,
      "system.martial.focus": true
    });
    const pools = {};
    for (const [key, r] of Object.entries(sys.resources ?? {})) {
      const rule = r.auto ? SNS.classPools[key].rest : null;
      if (rule && r.value !== (rule === "full" ? r.max : 0)) pools[`system.resources.${key}.value`] = rule === "full" ? r.max : 0;
    }
    if (Object.keys(pools).length) await this.update(pools);
    const uses = i => (i.type === "feat" ? i.system.uses : i.system.charges);
    const daily = this.items.filter(i => ["hypertech", "feat"].includes(i.type) && i.system.daily && uses(i).value < uses(i).max);
    if (daily.length) await this.updateEmbeddedDocuments("Item", daily.map(i => ({ _id: i.id, [`system.${i.type === "feat" ? "uses" : "charges"}.value`]: uses(i).max })));
    // Companions and frames recover alongside their owner.
    const units = this.type === "character" ? this.linkedUnits.filter(u => u.isOwner) : [];
    for (const u of units) await (u.type === "frame" ? u.serviceFrame({ quiet: true }) : u.restCompanion(kind, { quiet: true }));
    if (quiet) return;
    await ChatMessage.implementation.create({
      ...this.logTo, speaker: this.speaker,
      content: chatCard(`${this.name} ${kind === "day" ? "takes a full day of bed rest" : "rests for the night"}`, { label: "RIN // Rest cycle", tone: "sun",
        notes: [
          `BP and VP full. All burn removed${restored ? ` (+${restored} WP back)` : ""}.`,
          `+${extra} WP from rest. WP ${wpBefore} → ${wp}.`,
          "Spell points refilled; martial focus regained.",
          ...(units.length ? [`Also recovered: ${units.map(u => u.name).join(", ")}.`] : []),
          ...(daily.length ? [`Daily uses back: ${daily.map(i => i.name).join(", ")}.`] : [])
        ]
      })
    });
  }

  async spendSpellPoints(amount, { bank = false } = {}) {
    const m = this.system.magic;
    amount = Math.max(0, Math.floor(amount));
    if (!amount) return;
    const have = m.sp.value, max = m.sp.max, type = m.type;
    if (amount > have) return ui.notifications.warn(`Only ${have} spell points left.`);
    await this.update({ "system.magic.sp.value": have - amount });
    const notes = [`${have - amount}/${max} spell points left.`];
    if (type === "radiation") notes.push(bank ? "Banked as Heat: no Radiation Sickness save." : "Radiation Sickness: Fortitude save rolled below. Fail and you are sickened (nauseated if already sickened).");
    await ChatMessage.implementation.create({ ...this.logTo, speaker: this.speaker, content: chatCard(`${this.name} spends ${amount} spell point${amount > 1 ? "s" : ""}`, { label: "RIN // Casting", tone: type === "radiation" ? "rad" : "weave", notes }) });
    if (type === "radiation" && !bank) await this.rollSave("fort", { title: "Radiation Sickness (Fortitude)" });
  }

  /* -------------------------------------------- */
  /*  Dialogs                                     */
  /* -------------------------------------------- */

  async damageDialog() {
    const sys = this.system, frame = this.type === "frame", imp = !frame && sys.armor?.impervium;
    const guard = frame ? sys.defenses : this.isCreature ? [sys.resist, sys.attributes.resistances, sys.immune || sys.attributes.immunities ? `immune to ${[sys.immune, sys.attributes.immunities].filter(Boolean).join(", ")}` : ""].filter(Boolean).join("; ") : "";
    const content = `
      <div class="sns-dialog">
        <p class="proc">RIN // Barrier event · incoming damage</p>
        <div class="form-group"><label>Damage</label><input type="number" name="amount" value="0" min="0" autofocus></div>
        <div class="form-group"><label>Critical multiplier</label><input type="number" name="crit" value="0" min="0">
          <p class="hint">On a confirmed crit, the weapon's multiplier (2, 3, 4): that much extra WP. Leave 0 otherwise.</p></div>
        <div class="form-group"><label>Nonlethal</label><input type="checkbox" name="nonlethal"></div>
        <div class="form-group"><label>Straight to WP</label><input type="checkbox" name="direct"></div>
        ${frame ? `<div class="form-group"><label>Brace (1 charge)</label><input type="checkbox" name="brace" ${sys.core.value > 0 ? "" : "disabled"}>
          <p class="hint">Nothing carries past the frame's BP. Core: ${sys.core.value}/${sys.core.max}.</p></div>` : ""}
        ${guard ? `<p class="hint">Take these off first: ${guard}.</p>` : ""}
        ${imp ? `<p class="hint">${this.isCreature ? "Its" : "Your"} Impervium armor will stop ${imp} WP from this attack.</p>` : ""}
      </div>`;
    const data = await DialogV2.prompt({
      window: { title: `Take damage: ${this.name}` },
      content,
      ok: {
        label: "Apply",
        callback: (event, button) => {
          const f = button.form.elements;
          return {
            amount: Number(f.amount.value) || 0,
            critMult: Number(f.crit.value) || 0,
            brace: !!f.brace?.checked,
            nonlethal: f.nonlethal.checked,
            direct: f.direct.checked
          };
        }
      },
      rejectClose: false
    });
    if (data) return this.applyDamage(data);
  }

  async healDialog() {
    const h = this.system.health, all = this.type === "character";
    const content = `
      <div class="sns-dialog">
        <p class="proc">RIN // Medical · restore pools</p>
        <div class="form-group"><label>Restore</label>
          <select name="pool">
            <option value="bp">BP (Weaving, Engineering)</option>
            ${all || h.showWP ? `<option value="wp">WP ${h.body === "daemon" ? "(Weaving, Engineering)" : "(Radiation, medicine)"}</option>` : ""}
            ${all || h.showVP ? `<option value="vp">VP</option>` : ""}
            <option value="tempBP">Temporary BP</option>
            ${all || h.showWP ? `<option value="tempVP">Temporary VP</option>` : ""}
          </select></div>
        <div class="form-group"><label>Amount</label><input type="number" name="amount" value="0" min="0" autofocus></div>
        <p class="hint">Converting a healing effect: BP or VP heals the full amount; WP heals one per die rolled.</p>
      </div>`;
    const data = await DialogV2.prompt({
      window: { title: `Heal: ${this.name}` },
      content,
      ok: {
        label: "Apply",
        callback: (event, button) => {
          const f = button.form.elements;
          return { pool: f.pool.value, amount: Number(f.amount.value) || 0 };
        }
      },
      rejectClose: false
    });
    if (data) return this.heal(data);
  }

  /** Ask first: a Reboot has a price. */
  async rebootDialog() {
    const h = this.system.health, frame = this.type === "frame";
    if (!h.disrupted) return ui.notifications.warn(this.type === "character" ? "You can only Reboot while Disrupted." : `${this.name} is not Disrupted.`);
    if (frame) return this.reboot();
    if (this.isCreature && !h.strain) return ui.notifications.warn(`${this.name} cannot Reboot.`);
    const price = h.strain?.kind === "wp" ? `It sacrifices ${h.strain.amount} WP.` : `The cost is ${h.rebootBurn} Con burn (−${2 * h.rebootBurn} WP).`;
    const ok = await DialogV2.confirm({
      window: { title: this.type === "character" ? "Reboot the Barrier?" : `Reboot ${this.name}?` },
      content: `<p>Full-round action, provokes attacks of opportunity. BP refills to ${h.bp.max} and Disrupted ends. ${price}</p>`,
      rejectClose: false
    });
    if (ok) return this.reboot();
  }

  async restDialog() {
    const kind = await DialogV2.wait({
      window: { title: `Rest: ${this.name}` },
      content: `<p class="proc">RIN // Rest cycle</p><p>A full night (8+ hours) restores all BP and VP, removes all burn and restores 1 WP. A full day of bed rest restores WP equal to half your Rank instead.</p>`,
      buttons: [
        { action: "night", label: "Full night", default: true },
        { action: "day", label: "Day of bed rest" }
      ],
      rejectClose: false
    });
    if (kind === "night" || kind === "day") return this.rest(kind);
  }

  async spendDialog() {
    const m = this.system.magic;
    const content = `
      <div class="sns-dialog">
        <p class="proc">RIN // Casting · spell point draw</p>
        <div class="form-group"><label>Spell points</label><input type="number" name="amount" value="1" min="1" max="${m.sp.value}" autofocus></div>
        ${m.type === "radiation" ? `<div class="form-group"><label>Bank as Heat (no save)</label><input type="checkbox" name="bank"></div>` : ""}
        <p class="hint">${m.sp.value}/${m.sp.max} available.</p>
      </div>`;
    const data = await DialogV2.prompt({
      window: { title: "Spend spell points" },
      content,
      ok: {
        label: "Spend",
        callback: (event, button) => {
          const f = button.form.elements;
          return { amount: Number(f.amount.value) || 0, bank: !!f.bank?.checked };
        }
      },
      rejectClose: false
    });
    if (data) return this.spendSpellPoints(data.amount, { bank: data.bank });
  }
}
