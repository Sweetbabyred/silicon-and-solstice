import { SNS } from "../config.mjs";
import { chatCard } from "./actor.mjs";

export class SnSItem extends Item {

  /** Rules for what a Reclaimer can hold: one race, and one entry per class. */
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

  /** A class brings its magic type with it, if the character has none yet. A race brings its origin talents. */
  _onCreate(data, options, userId) {
    super._onCreate(data, options, userId);
    if (userId !== game.user.id || this.parent?.documentName !== "Actor") return;
    if (this.type === "race") this.#grantOriginTalents();
    if (this.type !== "class") return;
    const type = this.system.magicType;
    if (type !== "none" && this.parent.system.magic?.type === "none") this.parent.update({ "system.magic.type": type });
  }

  /** Ids of the origin talents a race brought with it. */
  static originTalents(actor, race) {
    return actor.items.filter(i => i.type === "talent" && i.system.kind === "origin" && i.system.sphere === race).map(i => i.id);
  }

  /** Removing or replacing a race takes its origin talents with it. */
  _onDelete(options, userId) {
    super._onDelete(options, userId);
    if (options.snsReplace || userId !== game.user.id || this.type !== "race" || this.parent?.documentName !== "Actor") return;
    const ids = SnSItem.originTalents(this.parent, this.name);
    if (ids.length) this.parent.deleteEmbeddedDocuments("Item", ids);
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
