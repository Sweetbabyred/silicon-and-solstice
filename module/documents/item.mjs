import { SNS } from "../config.mjs";
import { chatCard } from "./actor.mjs";
import { syncClass, clearClass, archetypesOf } from "./class-sync.mjs";

/** Where the compendiums keep an entry's drop instructions. */
const SCOPE = "silicon-and-solstice";

export class SnSItem extends Item {

  /** Rules for what a Reclaimer can hold: one race, one entry per class, one tradition of each kind. */
  async _preCreate(data, options, user) {
    const allowed = await super._preCreate(data, options, user);
    if (allowed === false) return false;
    const actor = this.parent;
    if (actor?.documentName !== "Actor") return;

    // Only a Reclaimer has classes and a race, and a frame has no training of its own.
    const barred = { enemy: ["class", "race"], companion: ["class", "race"], frame: ["class", "race", "talent"] }[actor.type] ?? [];
    if (barred.includes(this.type) || (actor.type === "frame" && (this.flags?.[SCOPE]?.magic || this.flags?.[SCOPE]?.martial))) {
      ui.notifications.warn(`${actor.name} cannot take ${this.name}: that belongs on a Reclaimer's sheet.`);
      return false;
    }

    if (this.type === "class" && actor.items.some(i => i.type === "class" && i.name === this.name)) {
      ui.notifications.warn(`${actor.name} already has ${this.name}. Raise its Rank on the Features tab instead.`);
      return false;
    }
    if (this.type === "class" && this.flags?.[SCOPE]?.ask?.length && !this.system.path) {
      const ask = this.flags[SCOPE].ask;
      const pick = await this.#choose("Rank 1 choices", "Registration · choose your build", ask);
      if (!pick) return false;
      ask.forEach((a, n) => this.updateSource(a.key === "path" ? { "system.path": a.options[pick[n]] } : { [`flags.${SCOPE}.${a.key}`]: a.options[pick[n]] }));
    }
    if (this.type === "feat" && !options.snsAuto && this.#refuseFeature(actor)) return false;

    if (this.type === "talent" && this.system.role === "sphere" && actor.items.some(i => i.type === "talent" && i.system.role === "sphere" && i.name === this.name)) {
      ui.notifications.warn(`${actor.name} already has the ${this.name}.`);
      return false;
    }

    const drop = this.flags?.[SCOPE] ?? {};

    // Sold at several strengths: ask which one, then name and price it.
    if (drop.tiers?.length) {
      const pick = await this.#choose("Which version?", "Requisition · choose one", [
        { label: "Version", options: drop.tiers.map(t => `${t.label} (${t.cost.toLocaleString("en-US")} ℂ𝕣)`) }]);
      if (!pick) return false;
      const t = drop.tiers[pick[0]];
      const changes = { name: `${this.name} (${t.label})`, "system.cost": t.cost, [`flags.${SCOPE}.tiers`]: [] };
      if (t.cl) changes["system.casterLevel"] = t.cl;
      this.updateSource(changes);
    }

    // A tradition can offer choices. Closing the window leaves the character as it was.
    if (drop.grants || drop.magic) {
      let granted = [];
      if (drop.grants) {
        const open = drop.grants.filter(g => g.options.length > 1);
        const pick = open.length ? await this.#choose("Your training", "Registration · choose your training", open.map(g => ({ label: g.label, options: g.options.map(o => o.label) }))) : [];
        if (!pick) return false;
        granted = drop.grants.flatMap(g => g.options[g.options.length > 1 ? pick[open.indexOf(g)] : 0].items);
        this.updateSource({ [`flags.${SCOPE}.granted`]: [...new Set(granted)] });
      }
      const same = actor.items.filter(i => i.type === "feat" && (drop.magic ? i.flags?.[SCOPE]?.magic : i.flags?.[SCOPE]?.martial));
      const old = same.flatMap(i => [i.id, ...SnSItem.traditionTalents(actor, i.id)]);
      if (old.length) await actor.deleteEmbeddedDocuments("Item", old, { snsReplace: true });
    }

    if (this.type === "race") {
      const bonus = this.system.abilityChoice;
      if (bonus > 0) {
        const key = await this.#chooseAbility(bonus);
        if (!key) return false; // closed without choosing: leave the character as it was
        this.updateSource({ [`system.abilityBonus.${key}`]: this.system.abilityBonus[key] + bonus, "system.abilityChoice": 0 });
      }
      // Clear the old race and its origin talents in one step, before the new ones arrive.
      const races = actor.items.filter(i => i.type === "race");
      const old = races.flatMap(r => [r.id, ...SnSItem.originTalents(actor, r.name)]);
      if (old.length) await actor.deleteEmbeddedDocuments("Item", old, { snsReplace: true });
    }
  }

  /** A class brings its magic type with it, if the character has none yet. A race brings its origin talents, a tradition its training. */
  _onCreate(data, options, userId) {
    super._onCreate(data, options, userId);
    if (userId !== game.user.id || this.parent?.documentName !== "Actor") return;
    if (this.type === "race") this.#grantOriginTalents();
    if (this.type === "feat" && this.flags?.[SCOPE]?.magic) this.#applyCastingTradition();
    if (this.type === "feat" && this.flags?.[SCOPE]?.martial) this.#grantTraining();
    if (this.type === "feat" && this.flags?.[SCOPE]?.kind === "archetype") this.#applyArchetype();
    if (this.type !== "class") return;
    const type = this.system.magicType;
    if (type !== "none" && this.parent.system.magic?.type === "none") this.parent.update({ "system.magic.type": type });
    syncClass(this.parent, this, { created: true });
  }

  /** A new Rank, or a new core, season or persona, brings its features. */
  _onUpdate(changed, options, userId) {
    super._onUpdate(changed, options, userId);
    if (userId !== game.user.id || this.type !== "class" || this.parent?.documentName !== "Actor") return;
    if (changed.system?.levels !== undefined || changed.system?.path !== undefined) syncClass(this.parent, this);
  }

  /** Rules for class features dropped by hand. True means no. */
  #refuseFeature(actor) {
    const f = this.flags?.[SCOPE] ?? {};
    if (!f.class || !f.kind) return false;
    if (actor.type === "frame") {
      if (f.group !== "Frame mod") return ui.notifications.warn(`${this.name} is not a frame mod.`) || true;
      if (f.needs > actor.system.rank) ui.notifications.warn(`${this.name} needs Rank ${f.needs}. ${actor.name} is ${actor.system.rank}.`);
      return false;
    }
    if (actor.type !== "character") return false; // Enemies and companions borrow class features freely
    const cls = actor.items.find(i => i.type === "class" && i.name === f.class);
    if (f.kind === "archetype") {
      if (!cls) return ui.notifications.warn(`${this.name} is a ${f.class} archetype. Add the ${f.class} class first.`) || true;
      const root = n => n.toLowerCase().replace(/s$/, "");
      const mine = new Set((f.changes ?? []).map(root));
      for (const a of archetypesOf(actor, f.class)) {
        if (a.name === this.name) return ui.notifications.warn(`${actor.name} is already a ${this.name}.`) || true;
        const clash = (a.flags?.[SCOPE]?.changes ?? []).filter(n => mine.has(root(n)));
        if (clash.length) return ui.notifications.warn(`${this.name} and ${a.name} both change ${clash.join(", ")}. Two archetypes cannot change the same feature.`) || true;
      }
      return false;
    }
    if (f.kind === "option") {
      const rank = cls?.system.levels ?? 0;
      if (!cls) ui.notifications.warn(`${this.name} belongs to the ${f.class}, which ${actor.name} does not have.`);
      else if (f.needs > rank) ui.notifications.warn(`${this.name} needs ${f.class} Rank ${f.needs}. ${actor.name} is Rank ${rank}.`);
      return false;
    }
    if (actor.items.some(i => i.type === "feat" && i.name === this.name && i.system.className === f.class && i.system.group === this.system.group)) {
      ui.notifications.warn(`${actor.name} already has ${this.name}.`);
      return true;
    }
    return false;
  }

  /** An archetype can change the class itself, as well as its features. The old values are kept for when it leaves. */
  async #applyArchetype() {
    const actor = this.parent, f = this.flags[SCOPE];
    const cls = actor.items.find(i => i.type === "class" && i.name === f.class);
    if (!cls) return;
    if (f.classChanges) {
      const was = cls.system.toObject?.() ?? cls.system;
      const before = {};
      for (const [k, v] of Object.entries(f.classChanges)) before[k] = typeof v === "object" ? Object.fromEntries(Object.keys(v).map(x => [x, was[k][x]])) : was[k];
      await this.update({ [`flags.${SCOPE}.before`]: before });
      await cls.update({ system: f.classChanges });
      const type = f.classChanges.magicType;
      if (type && actor.system.magic.type === before.magicType) await actor.update({ "system.magic.type": type });
    }
    await syncClass(actor, cls);
  }

  async #undoArchetype(actor) {
    const f = this.flags[SCOPE];
    const cls = actor.items.find(i => i.type === "class" && i.name === f.class);
    if (!cls) return;
    if (f.before) {
      await cls.update({ system: f.before });
      if (f.classChanges.magicType && actor.system.magic.type === f.classChanges.magicType) await actor.update({ "system.magic.type": f.before.magicType });
    }
    await syncClass(actor, cls);
  }

  /** Ids of the origin talents a race brought with it. */
  static originTalents(actor, race) {
    return actor.items.filter(i => i.type === "talent" && i.system.kind === "origin" && i.system.sphere === race).map(i => i.id);
  }

  /** Ids of the talents a martial tradition brought with it. */
  static traditionTalents(actor, id) {
    return actor.items.filter(i => i.type === "talent" && i.flags?.[SCOPE]?.tradition === id).map(i => i.id);
  }

  /** Removing a race or a tradition takes what it brought with it. */
  _onDelete(options, userId) {
    super._onDelete(options, userId);
    const actor = this.parent;
    if (options.snsReplace || userId !== game.user.id || actor?.documentName !== "Actor") return;
    const own = this.flags?.[SCOPE] ?? {};
    if (this.type === "class") return void clearClass(actor, this.name);
    if (own.kind === "archetype") return void this.#undoArchetype(actor);
    const ids = this.type === "race" ? SnSItem.originTalents(actor, this.name) : own.martial ? SnSItem.traditionTalents(actor, this.id) : [];
    if (ids.length) actor.deleteEmbeddedDocuments("Item", ids);
    if (own.martial && actor.system.martial?.tradition === this.name) actor.update({ "system.martial.tradition": "" });
    if (own.magic && actor.system.magic?.tradition === this.name) {
      actor.update({ "system.magic.tradition": "", "system.magic.drawbacks": "", "system.magic.boons": "", "system.magic.leftover": 0 });
    }
  }

  /** Every race has a fixed set of origin talents. Degenerations are a choice, so those are left to the player. */
  async #grantOriginTalents() {
    const actor = this.parent;
    const pack = game.packs.get("silicon-and-solstice.origin-talents");
    if (!pack) return;
    const have = new Set(actor.items.filter(i => i.type === "talent" && i.system.kind === "origin").map(i => i.name));
    const docs = (await pack.getDocuments()).filter(d => d.system.sphere === this.name && d.system.role !== "drawback" && !have.has(d.name));
    if (docs.length) await actor.createEmbeddedDocuments("Item", docs.map(d => d.toObject()));
  }

  /** Fill in the Casting panel: magic, casting ability, drawbacks, boons and bonus spell points. */
  #applyCastingTradition() {
    const t = this.flags[SCOPE].magic;
    const abilities = this.parent.system.abilities ?? {};
    // Fortified Casting uses Constitution when it is the higher of the two.
    const ability = t.fortified && (abilities.con?.mod ?? 0) > (abilities[t.ability]?.mod ?? 0) ? "con" : t.ability;
    return this.parent.update({
      "system.magic.tradition": this.name, "system.magic.type": t.type, "system.magic.ability": ability,
      "system.magic.drawbacks": t.drawbacks, "system.magic.boons": t.boons, "system.magic.leftover": t.leftover
    });
  }

  /** Add the spheres and talents a martial tradition teaches. They are free, and marked so they can leave with it. */
  async #grantTraining() {
    const actor = this.parent;
    await actor.update({ "system.martial.tradition": this.name });
    const pack = game.packs.get("silicon-and-solstice.combat-talents");
    if (!pack) return;
    const wanted = this.flags[SCOPE].granted ?? [];
    const docs = (await pack.getDocuments()).filter(d => wanted.includes(d.id ?? d._id));
    const has = d => actor.items.some(i => i.type === "talent" && i.name === d.name && i.system.sphere === d.system.sphere);
    const known = docs.filter(has);
    const fresh = docs.filter(d => !has(d)).map(d => {
      const o = d.toObject();
      o.system.free = true;
      o.flags = { ...o.flags, [SCOPE]: { ...o.flags?.[SCOPE], tradition: this.id } };
      return o;
    });
    if (fresh.length) await actor.createEmbeddedDocuments("Item", fresh);
    const spare = known.filter(d => d.name !== "Loadout Sphere").map(d => d.name);
    if (spare.length) ui.notifications.info(`${actor.name} already knew ${spare.join(", ")}. Take another talent from the same sphere instead.`);
  }

  /** Ask for one option from each list. Returns the chosen indexes, or null if the window was closed. */
  async #choose(title, line, fields) {
    const esc = foundry.utils.escapeHTML ?? (s => s);
    const rows = fields.map((f, n) => `<div class="form-group"><label>${esc(f.label)}</label><select name="pick${n}">${
      f.options.map((o, i) => `<option value="${i}">${esc(o)}</option>`).join("")}</select></div>`).join("");
    return foundry.applications.api.DialogV2.prompt({
      window: { title: `${this.name}: ${title}` },
      content: `<div class="sns-dialog"><p class="proc">RIN // ${line}</p>${rows}</div>`,
      ok: { label: "Confirm", callback: (event, button) => fields.map((f, n) => Number(button.form.elements[`pick${n}`].value)) },
      rejectClose: false
    });
  }

  async #chooseAbility(bonus) {
    const options = Object.entries(SNS.abilities).map(([k, label]) => `<option value="${k}">${label}</option>`).join("");
    return foundry.applications.api.DialogV2.prompt({
      window: { title: `${this.name}: ability score` },
      content: `<div class="sns-dialog"><p class="proc">RIN // Registration · choose one</p>
        <div class="form-group"><label>+${bonus} to</label><select name="ability">${options}</select></div></div>`,
      ok: { label: "Confirm", callback: (event, button) => button.form.elements.ability.value },
      rejectClose: false
    });
  }

  /** Post the item's description to chat. */
  async toChat() {
    const enriched = await foundry.applications.ux.TextEditor.implementation.enrichHTML(this.system.description ?? "", {
      relativeTo: this, secrets: false
    });
    const s = this.system;
    const tags = [];
    if (this.type === "talent") tags.push(s.sphere, s.role === "talent" ? "" : SNS.talentRoles[s.role], s.tags, s.legendary ? "Legendary" : "", s.action, s.cost);
    if (this.type === "feat") tags.push(s.className ? `${s.className}${s.rank ? ` ${s.rank}` : ""}` : "", s.group, s.tags, s.action, s.cost);
    if (this.type === "hypertech") tags.push(s.effect);
    if (this.type === "cybernetic") tags.push(s.effect);
    return ChatMessage.implementation.create({
      speaker: ChatMessage.implementation.getSpeaker({ actor: this.actor }),
      content: chatCard(this.name, { label: `RIN // Data entry · ${game.i18n.localize(`TYPES.Item.${this.type}`)}`, tone: "sun", tags }) + `<div class="sns-chat-desc">${enriched}</div>`
    });
  }
}
