import { SNS } from "../config.mjs";
import { chatCard } from "./actor.mjs";

/** Where the compendiums keep an entry's drop instructions. */
const SCOPE = "silicon-and-solstice";

export class SnSItem extends Item {

  /** Rules for what a Reclaimer can hold: one race, one entry per class, one tradition of each kind. */
  async _preCreate(data, options, user) {
    const allowed = await super._preCreate(data, options, user);
    if (allowed === false) return false;
    const actor = this.parent;
    if (actor?.documentName !== "Actor") return;

    if (this.type === "class" && actor.items.some(i => i.type === "class" && i.name === this.name)) {
      ui.notifications.warn(`${actor.name} already has ${this.name}. Raise its Rank on the Features tab instead.`);
      return false;
    }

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
    if (this.type !== "class") return;
    const type = this.system.magicType;
    if (type !== "none" && this.parent.system.magic?.type === "none") this.parent.update({ "system.magic.type": type });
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
    if (this.type === "feat") tags.push(s.tags);
    if (this.type === "hypertech") tags.push(s.effect);
    if (this.type === "cybernetic") tags.push(s.effect);
    return ChatMessage.implementation.create({
      speaker: ChatMessage.implementation.getSpeaker({ actor: this.actor }),
      content: chatCard(this.name, { label: `RIN // Data entry · ${game.i18n.localize(`TYPES.Item.${this.type}`)}`, tone: "sun", tags }) + `<div class="sns-chat-desc">${enriched}</div>`
    });
  }
}
