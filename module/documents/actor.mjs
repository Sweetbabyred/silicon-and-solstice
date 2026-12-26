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
      { value: s.bonus, label: "Misc" }
    ]);
    return this._roll(formula, chatCard(title ?? `${cfg.label} save`, { label: "RIN // Saving throw" }));
  }

  async rollSkill(key) {
    const cfg = SNS.skills[key];
    const sk = this.system.skills[key];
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
      { value: armorPen, label: "Armor" }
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
      { value: w.damageBonus, label: "Misc" }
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
      w.modern ? "Modern" : "Crude",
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
    if (this.system.health.wounded) notes.push("You are wounded and staggered.");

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
  async applyDamage({ amount = 0, critMult = 0, nonlethal = false, direct = false } = {}) {
    const h = this.system.health;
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
    const disrupted = wasDisrupted || wpDamage > 0 || bpBroke;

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
    if (wp <= 0) lines.push("<b>Dead</b> (0 WP or less). Cloning, or a Defibrillator in time.");
    else if (wp <= threshold && wpBefore > threshold) lines.push(`<b>Wounded</b> (at or below ${threshold} WP): staggered, and each standard or move action costs 1 WP and a DC 10 Con check.`);
    await ChatMessage.implementation.create({
      speaker: this.speaker,
      content: chatCard(`${this.name} takes ${Math.floor(amount)}${critMult ? ` + ${critMult} crit WP` : ""}`, { label: wpDamage > 0 ? "RIN // Barrier event · Body breach" : "RIN // Barrier event", tone: wpDamage > 0 ? "" : "weave",
        tags: [nonlethal ? "Nonlethal" : "", direct ? "Straight to WP" : ""], notes: lines
      })
    });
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
      speaker: this.speaker,
      content: chatCard(`${this.name} ${pool.startsWith("temp") ? "gains" : "recovers"} ${label}`, { label: pool === "wp" || pool === "vp" || pool === "tempVP" ? "RIN // Medical" : "RIN // Barrier event", tone: "weave", notes: [`${label}: ${value} → ${next}`] })
    });
  }

  async regenerate() {
    const h = this.system.health;
    if (h.disrupted) return ui.notifications.warn(`${this.name} is Disrupted: the Barrier doesn't regenerate until it Reboots, is restarted, or a minute passes without damage.`);
    const prev = h.bp.value, max = h.bp.max;
    const next = Math.min(max, prev + h.regen);
    if (next <= prev) return ui.notifications.info("Barrier is already full.");
    await this.update({ "system.health.bp.value": next });
    await ChatMessage.implementation.create({
      speaker: this.speaker,
      content: chatCard("Barrier Regeneration", { label: "RIN // Barrier event", tone: "weave", notes: [`+${next - prev} BP (${next}/${max})`] })
    });
  }

  async reboot() {
    const h = this.system.health;
    if (!h.disrupted) return ui.notifications.warn("You can only Reboot while Disrupted.");
    const burn = h.rebootBurn, max = h.bp.max, threshold = h.wp.threshold;
    const wp = h.wp.value - 2 * burn;
    await this.update({
      "system.health.bp.value": max,
      "system.health.disrupted": false,
      "system.health.burn": h.burn + burn,
      "system.health.wp.value": wp,
      ...(this.system.resources.flux?.auto ? { "system.resources.flux.value": this.system.resources.flux.max } : {})
    });
    const notes = [
      `Full-round action; provokes attacks of opportunity.`,
      `BP refilled to ${max}. Disrupted ends.`,
      burn ? `<b>Barrier Strain:</b> ${burn} Con burn (−${2 * burn} WP, ${wp} left). Only rest removes it.` : "No Barrier Strain."
    ];
    if (wp <= threshold && wp > 0) notes.push("<b>Wounded.</b>");
    if (wp <= 0) notes.push("<b>Dead.</b>");
    await ChatMessage.implementation.create({ speaker: this.speaker, content: chatCard(`${this.name} Reboots`, { label: "RIN // Barrier event · Emergency failsafe", notes }) });
  }

  async rest(kind) {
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
    for (const [key, r] of Object.entries(sys.resources)) {
      const rule = r.auto ? SNS.classPools[key].rest : null;
      if (rule && r.value !== (rule === "full" ? r.max : 0)) pools[`system.resources.${key}.value`] = rule === "full" ? r.max : 0;
    }
    if (Object.keys(pools).length) await this.update(pools);
    const uses = i => (i.type === "feat" ? i.system.uses : i.system.charges);
    const daily = this.items.filter(i => ["hypertech", "feat"].includes(i.type) && i.system.daily && uses(i).value < uses(i).max);
    if (daily.length) await this.updateEmbeddedDocuments("Item", daily.map(i => ({ _id: i.id, [`system.${i.type === "feat" ? "uses" : "charges"}.value`]: uses(i).max })));
    await ChatMessage.implementation.create({
      speaker: this.speaker,
      content: chatCard(`${this.name} ${kind === "day" ? "takes a full day of bed rest" : "rests for the night"}`, { label: "RIN // Rest cycle", tone: "sun",
        notes: [
          `BP and VP full. All burn removed${restored ? ` (+${restored} WP back)` : ""}.`,
          `+${extra} WP from rest. WP ${wpBefore} → ${wp}.`,
          "Spell points refilled; martial focus regained.",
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
    await ChatMessage.implementation.create({ speaker: this.speaker, content: chatCard(`${this.name} spends ${amount} spell point${amount > 1 ? "s" : ""}`, { label: "RIN // Casting", tone: type === "radiation" ? "rad" : "weave", notes }) });
    if (type === "radiation" && !bank) await this.rollSave("fort", { title: "Radiation Sickness (Fortitude)" });
  }

  /* -------------------------------------------- */
  /*  Dialogs                                     */
  /* -------------------------------------------- */

  async damageDialog() {
    const imp = this.system.armor?.impervium;
    const content = `
      <div class="sns-dialog">
        <p class="proc">RIN // Barrier event · incoming damage</p>
        <div class="form-group"><label>Damage</label><input type="number" name="amount" value="0" min="0" autofocus></div>
        <div class="form-group"><label>Critical multiplier</label><input type="number" name="crit" value="0" min="0">
          <p class="hint">On a confirmed crit, the weapon's multiplier (2, 3, 4): that much extra WP. Leave 0 otherwise.</p></div>
        <div class="form-group"><label>Nonlethal</label><input type="checkbox" name="nonlethal"></div>
        <div class="form-group"><label>Straight to WP</label><input type="checkbox" name="direct"></div>
        ${imp ? `<p class="hint">Your Impervium armor will stop ${imp} WP from this attack.</p>` : ""}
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
    const content = `
      <div class="sns-dialog">
        <p class="proc">RIN // Medical · restore pools</p>
        <div class="form-group"><label>Restore</label>
          <select name="pool">
            <option value="bp">BP (Weaving, Engineering)</option>
            <option value="wp">WP (Radiation, medicine)</option>
            <option value="vp">VP</option>
            <option value="tempBP">Temporary BP</option>
            <option value="tempVP">Temporary VP</option>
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
